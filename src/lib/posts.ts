export interface Post {
	frontmatter: {
		title: string;
		description: string;
		author?: string;
		date: Date | string;
		updated?: Date | string;
		cover?: string;
		coverFit?: "cover" | "contain";
	};
	url: string;
}

const modules = import.meta.glob<Post>("../pages/blog/*.mdx", { eager: true });

export const posts = Object.entries(modules)
	.filter(([file]) => !file.split("/").pop()?.startsWith("_"))
	.map(([, mod]) => mod)
	.sort(
		(a, b) =>
			Date.parse(String(b.frontmatter.date)) - Date.parse(String(a.frontmatter.date)) || a.url.localeCompare(b.url),
	);

/** A post's date as its card shows it, such as "Dec 30, 2026". */
export const shortDate = (date: Date | string) =>
	new Date(date).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });

/** A post's date as its article header shows it, such as "December 30, 2026". */
export const longDate = (date: Date | string) =>
	new Date(date).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
