import { describe, expect, test } from "bun:test";
import { day, jsonLd } from "./schema";

describe("schema", () => {
	test("emits WebSite and Person for non-post pages", () => {
		const data = JSON.parse(jsonLd());
		expect(data["@context"]).toBe("https://schema.org");
		expect(data["@graph"].map((node: { "@type": string }) => node["@type"])).toEqual(["WebSite", "Person"]);
	});

	test("emits BlogPosting with dates and escapes angle brackets", () => {
		const raw = jsonLd({
			url: "https://kixel.me/blog/hello/",
			title: "Hello <script>",
			description: "First post.",
			image: "https://kixel.me/og/blog/hello.png",
			date: "2026-12-30",
			updated: "2027-01-02",
		});
		expect(raw).not.toContain("<script>");
		const data = JSON.parse(raw);
		const post = data["@graph"].find((node: { "@type": string }) => node["@type"] === "BlogPosting");
		expect(post.headline).toBe("Hello <script>");
		expect(post.datePublished).toBe("2026-12-30");
		expect(post.dateModified).toBe("2027-01-02");
		expect(post.author).toEqual({ "@id": "https://kixel.me/#person" });
	});

	test("rejects unknown author, invalid dates, and updated before date", () => {
		expect(() => day("not-a-date")).toThrow();
		expect(() =>
			jsonLd({
				url: "https://kixel.me/blog/bad/",
				title: "Bad",
				description: "Bad",
				image: "https://kixel.me/og/blog/bad.png",
				author: "nobody",
				date: "2026-12-30",
			}),
		).toThrow(/unknown author/);
		expect(() =>
			jsonLd({
				url: "https://kixel.me/blog/bad/",
				title: "Bad",
				description: "Bad",
				image: "https://kixel.me/og/blog/bad.png",
				date: "2026-12-30",
				updated: "2026-12-29",
			}),
		).toThrow(/before its date/);
	});
});
