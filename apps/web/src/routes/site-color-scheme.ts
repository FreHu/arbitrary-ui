// Switches the site's pages between light and dark, as the app's display settings do and under the
// same key, so a choice made on either holds on both. static/color-scheme.js reads it before the first paint.
// The key is written out here, not imported from the viewer's settings: that module would bring the
// viewer's themes into pages that show data only through the tag (color-scheme-script.svelte.spec.ts holds
// the two keys alike).
import { save } from '@arbitrary-ui/core/input/storage';

/** Names the storage key the app's display settings keep light, dark or system under. */
export const SITE_COLOR_SCHEME_KEY = 'arbitrary-ui:color-scheme';

/** Tells whether the page shows dark now, as color-scheme.js or the last toggle set it. */
export const shownDark = () =>
	document.documentElement.dataset.colorScheme === 'dark';

/** Shows the page in the other of light and dark, and keeps that choice. */
export function toggleSiteColorScheme() {
	const dark = !shownDark();
	document.documentElement.dataset.colorScheme = dark ? 'dark' : 'light';
	save(SITE_COLOR_SCHEME_KEY, dark ? 'dark' : 'light');
}

/**
 * Tells `tell` the page's light or dark where it differs from the system's, as the header's toggle
 * set it, and undefined where they agree: now, and on each change. Returns what stops watching.
 */
export function watchForcedScheme(
	tell: (forced: 'light' | 'dark' | undefined) => void
): () => void {
	const system = matchMedia('(prefers-color-scheme: dark)');
	const follow = () => {
		const dark = shownDark();
		if (dark === system.matches) tell(undefined);
		else tell(dark ? 'dark' : 'light');
	};
	follow();
	system.addEventListener('change', follow);
	const watch = new MutationObserver(follow);
	watch.observe(document.documentElement, {
		attributes: true,
		attributeFilter: ['data-color-scheme']
	});
	return () => {
		system.removeEventListener('change', follow);
		watch.disconnect();
	};
}
