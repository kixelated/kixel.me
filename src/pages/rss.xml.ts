import rss from "@astrojs/rss";
import { posts } from "../lib/posts";
import { DEFAULT_AUTHOR } from "../lib/schema";
import { SITE } from "../lib/site";

export function GET() {
	return rss({
		title: "kixel.me | Blog",
		description: "Notes, experiments, and hot takes from Luke Curley.",
		site: `${SITE}/`,
		items: posts.map(({ frontmatter, url }) => ({
			title: frontmatter.title,
			description: frontmatter.description,
			author: frontmatter.author ?? DEFAULT_AUTHOR,
			pubDate: new Date(frontmatter.date),
			link: url,
		})),
		customData: "<language>en-us</language>",
	});
}
