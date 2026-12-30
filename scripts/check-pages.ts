#!/usr/bin/env bun
// Verify built HTML, Markdown alternates, internal links, anchors, RSS, sitemap, and llms.txt.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { decodeHTML, decodeHTMLAttribute } from "entities";
import { markdown } from "../src/lib/markdown";
import { markdownPath, SITE } from "../src/lib/site";

const DIST = process.argv[2] ?? "dist";

type Ref = { from: string; value: string; asset?: boolean };

function walk(dir: string, prefix = ""): string[] {
	const out: string[] = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const rel = `${prefix}/${entry.name}`;
		if (entry.isDirectory()) out.push(...walk(join(dir, entry.name), rel));
		else out.push(rel);
	}
	return out;
}

function route(file: string): string {
	return file.endsWith("/index.html") ? file.slice(0, -"index.html".length) : file.replace(/\.html$/, "");
}

function inspectHtml(html: string, from: string, refs: Ref[]) {
	const ids = new Set<string>();
	const canonicals: string[] = [];
	const code: string[] = [];
	const tables: number[] = [];
	let controls = false;

	const stripped = new HTMLRewriter()
		.on("main button, main fieldset, main input, main select, main textarea", {
			element(el) {
				controls = true;
				el.replace(" ");
			},
		})
		.on("[id]", {
			element(el) {
				ids.add(decodeHTMLAttribute(el.getAttribute("id") ?? ""));
			},
		})
		.on("a[href], link, img[src], use[href], video[src], video[poster], source[src], script[src]", {
			element(el) {
				const rel = el.getAttribute("rel")?.toLowerCase().split(/\s+/) ?? [];
				if (el.tagName === "link" && rel.includes("canonical")) canonicals.push(el.getAttribute("href") ?? "");
				for (const attr of ["href", "src", "poster"]) {
					const raw = el.getAttribute(attr);
					if (raw === null) continue;
					const value = decodeHTMLAttribute(raw);
					const asset =
						el.tagName === "link" ? !rel.some((r) => r === "canonical" || r === "alternate") : el.tagName !== "a";
					refs.push({ from, value, asset });
				}
			},
		})
		.on("main pre", {
			element() {
				code.push("");
			},
			text({ text }) {
				code[code.length - 1] += text;
			},
		})
		.on("main table", {
			element() {
				tables.push(0);
			},
		})
		.on("main tr", {
			element() {
				tables[tables.length - 1]++;
			},
		})
		.transform(html);

	return {
		ids,
		canonicals,
		withoutControls: controls ? markdown(stripped, new URL(from, SITE)) : undefined,
		tables,
		code: code.map((s) => decodeHTML(s).trim().replaceAll("\t", "    ")),
	};
}

function checkMarkdown(
	file: string,
	text: string,
	refs: Ref[],
	expected?: { code: string[]; tables: number[]; withoutControls?: string },
): string[] {
	const errors: string[] = [];
	const code: string[] = [];
	const tables: number[] = [];
	let rows = 0;
	let titled = false;

	const prose = Bun.markdown.render(
		text,
		{
			heading(label, { level }) {
				if (level === 1 && label.trim()) titled = true;
				return label;
			},
			link(label, { href }) {
				if (!label.trim()) errors.push(`${file}: empty link to ${href}`);
				refs.push({ from: file, value: href });
				return label;
			},
			image(label, { src }) {
				refs.push({ from: file, value: src, asset: true });
				return label || "image";
			},
			code(body) {
				code.push(body.trim());
			},
			codespan() {
				return "code";
			},
			tr(content) {
				rows++;
				return content;
			},
			table(content) {
				tables.push(rows);
				rows = 0;
				return content;
			},
		},
		{ noIndentedCodeBlocks: true },
	);

	if (!titled) errors.push(`${file}: missing nonempty top-level heading`);
	if (/<(?:button|input|select|textarea|fieldset|template)\b/i.test(prose)) errors.push(`${file}: leaked UI control`);
	if (expected?.withoutControls !== undefined && text !== expected.withoutControls) {
		errors.push(`${file}: Markdown differs with interactive controls removed`);
	}
	if (expected && !Bun.deepEquals(code, expected.code)) errors.push(`${file}: fenced code differs from rendered page`);
	if (expected && !Bun.deepEquals(tables, expected.tables))
		errors.push(`${file}: GFM tables differ from rendered page`);
	return errors;
}

function main(): number {
	if (!existsSync(DIST)) {
		console.error(`no ${DIST}/ -- run \`astro build\` first`);
		return 1;
	}

	const files = new Set(walk(DIST));
	const paths = new Map<string, string>();
	for (const file of files) {
		if (file === "/_headers") continue;
		paths.set(file, file);
		if (file.endsWith(".html")) {
			const pageRoute = route(file);
			paths.set(pageRoute, file);
			if (pageRoute !== "/" && pageRoute.endsWith("/")) paths.set(pageRoute.slice(0, -1), file);
		}
	}

	const errors: string[] = [];
	const ids = new Map<string, Set<string>>();
	const refs: Ref[] = [];
	const htmlFiles = Array.from(files)
		.filter((file) => file.endsWith(".html"))
		.sort();

	for (const file of htmlFiles) {
		const pageRoute = route(file);
		const html = readFileSync(join(DIST, file), "utf8");
		const info = inspectHtml(html, pageRoute, refs);
		ids.set(file, info.ids);

		if (pageRoute === "/404" || pageRoute === "/404/") {
			if (info.canonicals.length > 0) errors.push(`${file}: 404 page should not declare a canonical URL`);
			continue;
		}

		const expectedCanonical = `${SITE}${pageRoute}`;
		if (info.canonicals.length !== 1 || info.canonicals[0] !== expectedCanonical) {
			errors.push(`${file}: expected canonical ${expectedCanonical}, got ${JSON.stringify(info.canonicals)}`);
		}

		const md = markdownPath(pageRoute);
		if (!files.has(md)) {
			errors.push(`${file}: missing Markdown alternate ${md}`);
		} else {
			errors.push(...checkMarkdown(md, readFileSync(join(DIST, md), "utf8"), refs, info));
		}
	}

	for (const required of ["/rss.xml", "/sitemap.xml", "/robots.txt", "/llms.txt", "/llms-full.txt", "/favicon.png"]) {
		if (!files.has(required)) errors.push(`missing required output ${required}`);
	}

	if (files.has("/llms.txt")) {
		errors.push(...checkMarkdown("/llms.txt", readFileSync(join(DIST, "/llms.txt"), "utf8"), refs));
	}

	// Verify internal links & asset references resolve to built files (and fragments exist on HTML pages).
	for (const { from, value, asset } of refs) {
		if (!value.trim()) {
			errors.push(`${from}: empty link/src`);
			continue;
		}
		if (value.startsWith("mailto:") || value.startsWith("tel:")) continue;
		const url = URL.parse(value, new URL(from, SITE));
		if (!url) {
			errors.push(`${from}: invalid URL ${JSON.stringify(value)}`);
			continue;
		}
		if (url.origin !== SITE) continue;

		const target = paths.get(url.pathname);
		if (!target) {
			errors.push(`${from}: broken local ${asset ? "asset" : "link"} ${JSON.stringify(value)}`);
			continue;
		}
		if (url.hash && target.endsWith(".html")) {
			const anchor = decodeURIComponent(url.hash.slice(1));
			if (!ids.get(target)?.has(anchor)) {
				errors.push(`${from}: missing anchor #${anchor} in ${target}`);
			}
		}
	}

	if (errors.length) {
		console.error(`Built page check failed:\n${errors.map((e) => `  - ${e}`).join("\n")}`);
		return 1;
	}
	console.log(`Built pages OK (${htmlFiles.length} HTML pages, ${refs.length} references checked).`);
	return 0;
}

if (import.meta.main) process.exit(main());
