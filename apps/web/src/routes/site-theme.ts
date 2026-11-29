// Switches the site's pages between light and dark, as the app's display settings do and under the
// same key, so a choice made on either holds on both. static/theme.js reads it before the first paint.
// The key is written out here, not imported from the viewer's settings: that module would bring the
// viewer's themes into pages that show data only through the tag (theme-script.svelte.spec.ts holds
// the two keys alike).
import { save } from '@arbitrary-ui/core/input/storage';

/** Names the storage key the app's display settings keep light, dark or system under. */
export const SITE_THEME_KEY = 'arbitrary-ui:theme';

/** Tells whether the page shows dark now, as theme.js or the last toggle set it. */
export const shownDark = () =>
	document.documentElement.dataset.theme === 'dark';

/** Shows the page in the other of light and dark, and keeps that choice. */
export function toggleSiteTheme() {
	const dark = !shownDark();
	document.documentElement.dataset.theme = dark ? 'dark' : 'light';
	save(SITE_THEME_KEY, dark ? 'dark' : 'light');
}
