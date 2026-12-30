import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Renderer } from "@takumi-rs/core";

export type Card = { title: string; subtitle?: string } & (
	| { art?: string }
	| { cover: string; coverFit?: "cover" | "contain" }
);

const width = 1200;
const height = 675;
const renderer = new Renderer();
const avatar = readFileSync("public/avatar.svg");
const avatarTransparent = Buffer.from(avatar.toString("utf8").replace(/<rect[^>]*\/>/, ""));
await Promise.all([
	renderer.registerFont({
		name: "Public Sans",
		data: readFileSync("src/assets/fonts/public-sans-latin.woff2"),
	}),
	renderer.registerFont({ name: "DM Sans", data: readFileSync("src/assets/fonts/dm-sans-latin.woff2") }),
	renderer.registerFont({
		name: "DM Mono",
		data: readFileSync("src/assets/fonts/dm-mono-500-latin.woff2"),
	}),
]);

// Center the title between the bottom of the mark (48 + 96), plus its 24px gap, and the bottom padding.
const top = 48 + 96 + 24;
const space = height - top - 76;

function escapeHtml(text: string): string {
	return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

interface MeasuredBox {
	height: number;
	runs: Array<{ x: number; width: number }>;
	children: MeasuredBox[];
}

function allRuns(box: MeasuredBox): Array<{ x: number; width: number }> {
	return [...box.runs, ...box.children.flatMap(allRuns)];
}

async function headline(title: string, maxWidth: number, subtitle?: string) {
	const text = escapeHtml(title).replace(
		/\*\*([^*]+)\*\*/g,
		'<span style="text-decoration: underline #ed9934 0.085em; text-underline-offset: 0.14em">$1</span>',
	);
	const subHtml = subtitle
		? `<div style="margin-top: 22px; font: 500 30px/1.35 'DM Sans', sans-serif; color: #9caac0; max-width: ${maxWidth}px">${escapeHtml(subtitle)}</div>`
		: "";
	// Step down the display scale if the actual glyphs overflow the layout box.
	const length = title.replaceAll("**", "").length;
	for (const [limit, size] of [
		[14, 114],
		[22, 98],
		[30, 86],
		[40, 76],
		[Number.POSITIVE_INFINITY, 58],
	]) {
		if (length > limit) continue;
		const html = `<div style="width: ${maxWidth}px">
			<div style="font: 800 ${size}px/1.06 'Public Sans', 'DM Sans'; letter-spacing: -0.03em; text-wrap: balance; color: #f8fafc; text-shadow: 0 4px 24px rgba(2,6,23,0.55)">${text}</div>
			${subHtml}
		</div>`;
		const box = (await renderer.measure(html, { width: maxWidth })) as MeasuredBox;
		const runs = allRuns(box);
		if (box.height <= space && runs.length && runs.every((run) => run.x + run.width <= maxWidth)) {
			return `<div style="position:absolute; left:56px; top:${top + (space - box.height) / 2}px; width:${maxWidth}px">${html}</div>`;
		}
	}
	throw new Error(`OG title overflows the ${width}x${height} card: ${title}`);
}

// The root needs explicit dimensions so its absolutely positioned, full-bleed children fill the canvas.
const css = `
.card {
	position: relative; width: ${width}px; height: ${height}px; overflow: hidden;
	background: radial-gradient(rgba(148,163,184,0.14) 1.3px, transparent 1.3px) 0 0 / 34px 34px,
		radial-gradient(46% 68% at 76% 52%, rgba(237,153,52,0.18), rgba(189,110,5,0.06) 55%, transparent 80%), #0f172a;
}
.brand {
	position: absolute; left: 56px; top: 48px; display: flex; align-items: center; gap: 18px;
}
.mark {
	width: 96px; height: 96px; border-radius: 22px; border: 2px solid rgba(148,163,184,0.28);
	background: #0f172a; box-shadow: 0 12px 32px rgba(2,6,23,0.65); overflow: hidden;
}
.domain {
	font: 500 24px/1 'DM Mono', monospace; letter-spacing: 0.04em; color: #ed9934;
}
.page, .contain { position: absolute; object-fit: contain }
.page { top: 104px; right: 64px; width: 440px; height: 467px; filter: drop-shadow(0 0 36px rgba(237,153,52,0.18)) }
.contain { top: 32px; right: 28px; width: 540px; height: 611px }
.cover, .scrim { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover }
.cover.svg { transform: translateX(130px) scale(1.06) }
.cover + .scrim {
	background: linear-gradient(90deg, rgba(15,23,42,0.97), rgba(15,23,42,0.9) 38%, rgba(15,23,42,0.36) 66%, rgba(15,23,42,0.08));
}
`;

export async function renderCard(card: Card): Promise<Response> {
	if ("cover" in card && card.coverFit !== undefined && card.coverFit !== "cover" && card.coverFit !== "contain") {
		throw new Error(`${card.title}: coverFit must be cover or contain`);
	}
	const hasCover = "cover" in card && Boolean(card.cover);
	const layout = hasCover ? (card.coverFit ?? "cover") : "page";
	const path = hasCover ? (card as { cover: string }).cover : ("art" in card && card.art) || "avatar.svg";
	if (!/\.(svg|png|jpe?g)$/i.test(path)) throw new Error(`Unsupported OG art: ${path}`);
	const art = path === "avatar.svg" ? avatarTransparent : await readFile(join("public", path.replace(/^\//, "")));
	const title = await headline(card.title, layout === "cover" ? 680 : 570, card.subtitle);
	const html = `<div class="card">
		<img class="${layout}${/\.svg$/i.test(path) ? " svg" : ""}" src="art">
		<div class="scrim"></div>
		<div class="brand">
			<img class="mark" src="mark">
			<span class="domain">kixel.me</span>
		</div>
		${title}
	</div>`;
	const png = await renderer.render(html, {
		width,
		height,
		css: [css],
		format: "png",
		images: [
			{ src: "art", data: art },
			{ src: "mark", data: avatar },
		],
	});
	return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
}

/** Rasterize public/avatar.svg for Safari/iOS apple-touch-icon and favicon fallbacks. */
export async function renderFavicon(size = 180): Promise<Response> {
	const html = `<div style="width:${size}px;height:${size}px;background:#0f172a;display:flex;align-items:center;justify-content:center">
		<img src="avatar" style="width:${size}px;height:${size}px">
	</div>`;
	const png = await renderer.render(html, {
		width: size,
		height: size,
		format: "png",
		images: [{ src: "avatar", data: avatar }],
	});
	return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
}
