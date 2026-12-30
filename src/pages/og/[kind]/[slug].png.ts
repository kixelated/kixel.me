import { basename } from "node:path";
import type { APIRoute } from "astro";
import { type Card, renderCard } from "../../../lib/og/render";
import { posts } from "../../../lib/posts";
import { SITE_TAGLINE } from "../../../lib/site";

const PAGES: Array<{ slug: string; title: string; subtitle?: string; art?: string }> = [
	{ slug: "home", title: "**Luke Curley**", subtitle: SITE_TAGLINE, art: "avatar.svg" },
	{ slug: "blog", title: "**kixel.me** Blog", subtitle: "Notes, experiments, and hot takes.", art: "avatar.svg" },
];

export function getStaticPaths() {
	return [
		...PAGES.map(({ slug, ...card }) => ({ params: { kind: "page", slug }, props: card })),
		...posts.map(({ url, frontmatter: { title, cover, coverFit } }) => ({
			params: { kind: "blog", slug: basename(url) },
			props: cover ? { title, cover, coverFit } : { title, art: "avatar.svg" },
		})),
	];
}

export const GET: APIRoute<Card> = ({ props }) => renderCard(props);
