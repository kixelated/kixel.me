import { pages } from "../lib/pages";
import { day } from "../lib/schema";
import { markdownPath, SITE, SITE_DESCRIPTION } from "../lib/site";

export function GET() {
	const site: string[] = [];
	const posts: string[] = [];
	for (const page of pages()) {
		const path = new URL(page.url).pathname;
		if (page.blog && !page.date) throw new Error(`llms.txt: missing publication date for ${path}`);
		const date = page.date ? ` (${day(page.date)})` : "";
		const description = page.description ? `: ${page.description}` : "";
		const entry = `- [${page.title}](${SITE}${markdownPath(path)})${date}${description}`;
		if (page.blog) posts.push(entry);
		else site.push(entry);
	}

	const sections = [
		`# kixel.me\n\n> ${SITE_DESCRIPTION}`,
		`## Site\n\n- [Full site in one file](${SITE}/llms-full.txt): All pages combined as Markdown.\n${site.join("\n")}`,
	];

	if (posts.length > 0) {
		sections.push(`## Blog\n\n${posts.join("\n")}`);
	}

	return new Response(`${sections.join("\n\n")}\n`, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
