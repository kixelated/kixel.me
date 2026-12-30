import { describe, expect, test } from "bun:test";
import { workerFirst } from "../src/lib/site";
import worker, { prefersMarkdown } from "./index";

function assets() {
	const files = new Map<string, { body: string; type: string }>([
		["/", { body: "<h1>home</h1>", type: "text/html; charset=utf-8" }],
		["/index.md", { body: "# home", type: "text/markdown; charset=utf-8" }],
		["/blog/", { body: "<h1>blog</h1>", type: "text/html; charset=utf-8" }],
		["/blog", { body: "<h1>blog</h1>", type: "text/html; charset=utf-8" }],
		["/blog.md", { body: "# blog", type: "text/markdown; charset=utf-8" }],
		["/plain/", { body: "<h1>no markdown</h1>", type: "text/html; charset=utf-8" }],
		["/404", { body: "missing", type: "text/html; charset=utf-8" }],
	]);
	const seen: string[] = [];
	return {
		seen,
		ASSETS: {
			async fetch(request: Request) {
				const path = new URL(request.url).pathname;
				seen.push(path);
				const entry = files.get(path);
				if (!entry) return new Response("not found", { status: 404 });
				return new Response(entry.body, { status: 200, headers: { "content-type": entry.type } });
			},
		},
	};
}

const send = (url: string, env: ReturnType<typeof assets>, init?: RequestInit) =>
	worker.fetch(new Request(url, init), env);

const mdHeaders = { headers: { Accept: "text/markdown" } };

describe("worker", () => {
	test("serves HTML by default with Vary and Link headers", async () => {
		for (const accept of [undefined, "*/*", "text/html,application/xhtml+xml,*/*;q=0.8"]) {
			const res = await send("https://kixel.me/blog/", assets(), accept ? { headers: { Accept: accept } } : undefined);
			expect(res.status).toBe(200);
			expect(await res.text()).toBe("<h1>blog</h1>");
			expect(res.headers.get("vary")).toBe("Accept");
			expect(res.headers.get("link")?.split(", ")).toEqual([
				'</blog.md>; rel="alternate"; type="text/markdown"',
				'</llms.txt>; rel="index"; type="text/plain"',
			]);
		}
	});

	test("serves Markdown to a request asking for it", async () => {
		for (const path of ["/blog/", "/blog"]) {
			const res = await send(`https://kixel.me${path}`, assets(), mdHeaders);
			expect(res.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
			expect(res.headers.get("link")).toBeNull();
			expect(res.headers.get("vary")).toBe("Accept");
			expect(await res.text()).toBe("# blog");
		}
		expect(await (await send("https://kixel.me/", assets(), mdHeaders)).text()).toBe("# home");
	});

	test("falls back to HTML when a page has no Markdown", async () => {
		const res = await send("https://kixel.me/plain/", assets(), mdHeaders);
		expect(await res.text()).toBe("<h1>no markdown</h1>");
	});

	test("answers a missing page with /404 and status 404", async () => {
		const env = assets();
		const res = await send("https://kixel.me/missing", env);
		expect(res.status).toBe(404);
		expect(res.headers.get("link")).toBeNull();
		expect(await res.text()).toBe("missing");
		expect(env.seen).toEqual(["/missing", "/404"]);
	});

	test("serves Markdown only to GET/HEAD reads", async () => {
		const env = assets();
		await send("https://kixel.me/blog/", env, { method: "POST", ...mdHeaders });
		expect(env.seen).toEqual(["/blog/"]);
	});
});

describe("prefersMarkdown", () => {
	test("requires text/markdown explicitly at least as high as text/html", () => {
		expect(prefersMarkdown("text/markdown")).toBe(true);
		expect(prefersMarkdown("text/markdown, text/html;q=0.9")).toBe(true);
		expect(prefersMarkdown("text/markdown ;q=1, text/html;q=0.5")).toBe(true);
		expect(prefersMarkdown("text/html, text/markdown")).toBe(true);
		expect(prefersMarkdown("text/markdown;q=0.5, text/html")).toBe(false);
		expect(prefersMarkdown("text/markdown;q=0, */*")).toBe(false);
		expect(prefersMarkdown("text/*")).toBe(false);
		expect(prefersMarkdown("*/*")).toBe(false);
		expect(prefersMarkdown("")).toBe(false);
	});
});

describe("run_worker_first", () => {
	test("wrangler.jsonc runs the Worker first for the paths workerFirst names", async () => {
		const config = Bun.JSONC.parse(await Bun.file(new URL("../wrangler.jsonc", import.meta.url)).text());
		const patterns = (config as { assets: { run_worker_first: string[] } }).assets.run_worker_first;

		const matches = (pattern: string, path: string) =>
			new RegExp(`^${pattern.split("*").map(RegExp.escape).join(".*")}$`).test(path);
		const first = (path: string) =>
			!patterns.some((p) => p.startsWith("!") && matches(p.slice(1), path)) &&
			patterns.some((p) => !p.startsWith("!") && matches(p, path));

		const paths = ["/", "/404.html", "/_astro/main.js", "/_astro/missing", "/1", "/Blog", "/-", "/.well-known/x"];
		for (const letter of "abcdefghijklmnopqrstuvwxyz") {
			paths.push(`/${letter}`, `/${letter}x/y/`, `/${letter}.md`, `/${letter}x/y.png`, `/${letter}x.y/z`);
		}
		for (const path of paths) expect([path, first(path)]).toEqual([path, workerFirst(path)]);
	});
});
