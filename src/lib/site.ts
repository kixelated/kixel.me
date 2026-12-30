export const SITE = "https://kixel.me";
export const SITE_TITLE = "Luke Curley";
export const SITE_TAGLINE = "live video nerd";
export const SITE_DESCRIPTION = "Luke Curley (kixelated), live video nerd. MoQ, Kixel, projects, blog, and socials.";

/** Where a page's Markdown version lives, such as `/blog/post.md` for `/blog/post/` and `/index.md` for `/`. */
export function markdownPath(pathname: string): string {
	return `${pathname.replace(/\/$/, "") || "/index"}.md`;
}

/**
 * Whether the Worker runs before the assets for a path, so it can negotiate Markdown: `/` and every dotless path
 * starting with a letter. wrangler.jsonc's `run_worker_first` spells this out as patterns; worker/index.test.ts holds
 * the two together.
 */
export function workerFirst(pathname: string): boolean {
	return pathname === "/" || /^\/[a-z][^.]*$/.test(pathname);
}
