#!/usr/bin/env bun
// Verify social-card metadata across every built HTML page and check that every generated OG card is 1200x675.

import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { decodeHTMLAttribute } from "entities";

const DIST = process.argv[2] ?? "dist";
const REQUIRED = ["og:title", "og:description", "og:image", "og:url", "twitter:card"];
const RASTER = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const MIN_WIDTH = 600;
const MIN_HEIGHT = 315;

function metas(html: string): Map<string, string> {
	const found = new Map<string, string>();
	new HTMLRewriter()
		.on("meta[property], meta[name]", {
			element(el) {
				const key = el.getAttribute("property") ?? el.getAttribute("name");
				const value = el.getAttribute("content");
				if (key && value !== null) found.set(key, decodeHTMLAttribute(value));
			},
		})
		.transform(html);
	return found;
}

export function dimensions(path: string, ext: string): { width: number; height: number } | undefined {
	const buf = readFileSync(path);
	if (ext === ".png") {
		if (buf.length < 24 || !buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
			return undefined;
		}
		return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
	}
	if (ext === ".jpg" || ext === ".jpeg") {
		if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return undefined;
		let i = 2;
		while (i + 9 <= buf.length) {
			if (buf[i] !== 0xff) return undefined;
			const marker = buf[i + 1];
			if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
				i += 2;
				continue;
			}
			const len = buf.readUInt16BE(i + 2);
			if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
				return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
			}
			i += 2 + len;
		}
		return undefined;
	}
	if (
		ext === ".webp" &&
		buf.length >= 30 &&
		buf.toString("ascii", 0, 4) === "RIFF" &&
		buf.toString("ascii", 8, 12) === "WEBP"
	) {
		const chunk = buf.toString("ascii", 12, 16);
		if (chunk === "VP8 " && buf.subarray(23, 26).equals(Buffer.from([0x9d, 0x01, 0x2a]))) {
			return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
		}
		if (chunk === "VP8L" && buf[20] === 0x2f) {
			return {
				width: 1 + buf[21] + ((buf[22] & 0x3f) << 8),
				height: 1 + ((buf[22] & 0xc0) >> 6) + (buf[23] << 2) + ((buf[24] & 0x0f) << 10),
			};
		}
		if (chunk === "VP8X") {
			return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
		}
	}
	return undefined;
}

function checkImage(key: string, value: string): { errors: string[]; warnings: string[] } {
	const none = { errors: [], warnings: [] };
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		return { ...none, errors: [`${key} is not an absolute URL: ${value}`] };
	}
	if (url.protocol !== "https:") return { ...none, errors: [`${key} is not https: ${value}`] };
	const ext = (url.pathname.match(/\.[^./]+$/)?.[0] ?? "").toLowerCase();
	if (!RASTER.has(ext)) {
		return { ...none, errors: [`${key} is ${ext || "extensionless"}, which scrapers won't render: ${value}`] };
	}
	const path = join(DIST, url.pathname);
	if (!existsSync(path) || !statSync(path).isFile()) {
		return { ...none, errors: [`${key} has no file at ${path}: ${value}`] };
	}
	const size = dimensions(path, ext);
	if (!size || size.width === 0 || size.height === 0) {
		return { ...none, errors: [`${key} is not a valid ${ext.slice(1).toUpperCase()} file: ${value}`] };
	}
	if (size.width < MIN_WIDTH || size.height < MIN_HEIGHT) {
		return {
			...none,
			warnings: [`${key} is ${size.width}x${size.height}, under ${MIN_WIDTH}x${MIN_HEIGHT}: ${value}`],
		};
	}
	return none;
}

function generatedCardErrors(dir: string): string[] {
	const cards = Array.from(new Bun.Glob("og/**/*").scanSync({ cwd: dir, dot: true }), (path) => join(dir, path));
	if (cards.length === 0) return [`no generated OG cards found under ${join(dir, "og")}`];
	return cards.flatMap((file) => {
		const size = file.endsWith(".png") && dimensions(file, ".png");
		return size && size.width === 1200 && size.height === 675 ? [] : [`${file} is not exactly 1200x675`];
	});
}

function main(): number {
	if (!existsSync(DIST)) {
		console.error(`no ${DIST}/ -- run \`astro build\` first`);
		return 1;
	}
	const broken = generatedCardErrors(DIST);
	const degraded: string[] = [];
	const files = Array.from(new Bun.Glob("**/*.html").scanSync({ cwd: DIST, dot: true }), (path) => join(DIST, path));

	for (const file of files) {
		const found = metas(readFileSync(file, "utf8"));
		const errors: string[] = [];
		const warnings: string[] = [];
		for (const key of REQUIRED) {
			if (!found.get(key)) errors.push(`missing ${key}`);
		}
		for (const key of ["og:image", "twitter:image"]) {
			const value = found.get(key);
			if (!value) continue;
			const result = checkImage(key, value);
			errors.push(...result.errors);
			warnings.push(...result.warnings);
		}
		if (errors.length) broken.push(`${file}\n${errors.map((p) => `  ${p}`).join("\n")}`);
		if (warnings.length) degraded.push(`${file}\n${warnings.map((p) => `  ${p}`).join("\n")}`);
	}

	if (degraded.length) console.warn(`Small social cards:\n${degraded.join("\n\n")}\n`);
	if (broken.length) {
		console.error(`Broken social cards:\n${broken.join("\n\n")}\n`);
		return 1;
	}
	console.log(`Social cards OK across ${files.length} pages.`);
	return 0;
}

if (import.meta.main) process.exit(main());
