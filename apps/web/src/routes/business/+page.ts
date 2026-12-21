// Marks a page to find from a search or a link: written out as HTML at build time, unlike the app.
import type { PrerenderOption } from '@sveltejs/kit';

export const ssr: boolean = true;
export const prerender: PrerenderOption = true;
