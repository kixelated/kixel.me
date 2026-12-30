import type { APIRoute } from "astro";
import { renderFavicon } from "../lib/og/render";

export const GET: APIRoute = () => renderFavicon(180);
