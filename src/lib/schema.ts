// Schema.org JSON-LD for the page head, so search and answer engines can attribute and date a page from markup alone.

import { homepage, socials } from "../socials";
import { SITE, SITE_DESCRIPTION, SITE_TITLE } from "./site";

export const DEFAULT_AUTHOR = "kixelated";

/** Post authors by their frontmatter handle, each linked to the page their byline links. */
export const AUTHORS = new Map([["kixelated", { name: SITE_TITLE, alternateName: "kixelated", url: homepage }]]);

export interface PostSchema {
	url: string;
	title: string;
	description: string;
	/** Absolute URL of the post's social card. */
	image: string;
	author?: string;
	/** Frontmatter `date:`, as a YAML date or a string. */
	date: Date | string;
	/** Frontmatter `updated:`, when the post was meaningfully revised. */
	updated?: Date | string;
}

/** A frontmatter date as a `Date`, throwing on anything unparseable. */
function parse(value: Date | string): Date {
	const date = value instanceof Date ? value : new Date(value);
	if (Number.isNaN(date.getTime())) throw new Error(`schema: invalid date ${String(value)}`);
	return date;
}

/** A frontmatter date as `YYYY-MM-DD`, throwing on anything unparseable. */
export function day(value: Date | string): string {
	return parse(value).toISOString().slice(0, 10);
}

/**
 * The JSON-LD graph for a page, ready for a `<script>` body: the person and website,
 * plus the BlogPosting when there is one. `<` is escaped so a value can never close the tag.
 */
export function jsonLd(post?: PostSchema): string {
	const sameAs = socials.map((s) => s.href).filter((href) => href.startsWith("https://"));
	const person = {
		"@type": "Person",
		"@id": `${SITE}/#person`,
		name: SITE_TITLE,
		alternateName: DEFAULT_AUTHOR,
		url: `${SITE}/`,
		image: `${SITE}/favicon.png`,
		sameAs,
	};
	const website = {
		"@type": "WebSite",
		"@id": `${SITE}/#website`,
		name: SITE_TITLE,
		url: `${SITE}/`,
		description: SITE_DESCRIPTION,
		author: { "@id": person["@id"] },
		publisher: { "@id": person["@id"] },
	};
	const graph: object[] = [website, person];

	if (post) {
		const handle = post.author ?? DEFAULT_AUTHOR;
		const author = AUTHORS.get(handle);
		if (!author) throw new Error(`schema: unknown author ${handle}, add them to AUTHORS`);
		const date = parse(post.date);
		const updated = post.updated === undefined ? date : parse(post.updated);
		// Compare full timestamps: an update hours before publishing still lands on the same day.
		if (updated < date) {
			throw new Error(`schema: ${post.url} is updated ${updated.toISOString()} before its date ${date.toISOString()}`);
		}
		const published = day(date);
		const modified = day(updated);

		graph.push({
			"@type": "BlogPosting",
			"@id": `${post.url}#post`,
			url: post.url,
			mainEntityOfPage: post.url,
			headline: post.title,
			description: post.description,
			image: post.image,
			author: handle === DEFAULT_AUTHOR ? { "@id": person["@id"] } : { "@type": "Person", ...author },
			publisher: { "@id": person["@id"] },
			isPartOf: { "@id": website["@id"] },
			datePublished: published,
			dateModified: modified,
		});
	}

	return JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
}
