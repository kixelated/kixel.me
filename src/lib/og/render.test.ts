import { describe, expect, test } from "bun:test";
import { renderCard, renderFavicon } from "./render";

function pngSize(bytes: Uint8Array): { width: number; height: number } {
	const buf = Buffer.from(bytes);
	expect(buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(true);
	return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

describe("og/render", () => {
	test("renders 1200x675 PNG cards for pages and blog posts with or without covers", async () => {
		for (const card of [
			{ title: "**kixel.me** Blog", subtitle: "Notes, experiments, and hot takes.", art: "avatar.svg" },
			{ title: "Writing a Fast Static Blog in Astro" },
			{ title: "Cover Post", cover: "/avatar.svg", coverFit: "contain" as const },
		]) {
			const res = await renderCard(card);
			expect(res.headers.get("content-type")).toBe("image/png");
			const bytes = new Uint8Array(await res.arrayBuffer());
			expect(pngSize(bytes)).toEqual({ width: 1200, height: 675 });
		}
	});

	test("renders 180x180 PNG favicon", async () => {
		const res = await renderFavicon(180);
		expect(res.headers.get("content-type")).toBe("image/png");
		const bytes = new Uint8Array(await res.arrayBuffer());
		expect(pngSize(bytes)).toEqual({ width: 180, height: 180 });
	});
});
