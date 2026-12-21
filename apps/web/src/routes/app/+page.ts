import type { PrerenderOption } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import { loadLanguage } from '@arbitrary-ui/core/i18n/index';
import { DisplaySettings } from '@arbitrary-ui/viewer/settings.svelte.ts';

// Written out at build time as the app's empty shell (the layout turns server rendering off), so
// /app is a file of its own beside the landing page's index.html.
export const prerender: PrerenderOption = true;

/**
 * Loads the reader's language before the first render, so the app doesn't draw in English first.
 * Offline before it was ever fetched, the app opens in English rather than not at all.
 */
export const load: PageLoad = async () => {
	await loadLanguage(new DisplaySettings().language).catch((e: unknown) =>
		console.warn("Couldn't load the reader's language:", e)
	);
};
