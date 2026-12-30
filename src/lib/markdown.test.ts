import { describe, expect, test } from "bun:test";
import { markdown } from "./markdown";

describe("markdown", () => {
	test("converts <main> to GFM, resolves URLs, labels code blocks, and strips UI controls", () => {
		const html = `<!doctype html>
<html>
	<head><title>Example Post - Luke Curley</title></head>
	<body>
		<header><nav><a href="/">kixel.me</a></nav></header>
		<main>
			<article>
				<p><a href="/blog"><span aria-hidden="true">←</span> Blog</a></p>
				<h1>Example Post</h1>
				<p>Read <a href="/other">another post</a> or jump to <a href="#details">details</a>.</p>
				<button type="button">Copy</button>
				<span data-md-ignore>Dec 30, 2026</span>
				<pre data-language="ts"><code>const x = 1;</code></pre>
				<h2 id="details">Details</h2>
				<table>
					<thead><tr><th>Tool</th><th>Role</th></tr></thead>
					<tbody><tr><td>Astro</td><td>Static site</td></tr></tbody>
				</table>
			</article>
		</main>
	</body>
</html>`;

		const md = markdown(html, new URL("https://kixel.me/blog/example/"));
		expect(md).toContain("# Example Post");
		expect(md).toContain("[Blog](https://kixel.me/blog)");
		expect(md).toContain("[another post](https://kixel.me/other)");
		expect(md).toContain("[details](/blog/example/#details)");
		expect(md).toContain("```ts\nconst x = 1;\n```");
		expect(md).toContain("| Tool");
		expect(md).not.toContain("Copy");
		expect(md).not.toContain("Dec 30, 2026");
	});

	test("falls back to <title> when <main> has no h1", () => {
		const html = "<html><head><title>Untitled</title></head><body><main><p>Body text.</p></main></body></html>";
		const md = markdown(html, new URL("https://kixel.me/note/"));
		expect(md).toStartWith("# Untitled\n");
		expect(md).toContain("Body text.");
	});
});
