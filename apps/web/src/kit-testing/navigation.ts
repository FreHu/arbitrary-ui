// Stands in for `$app/navigation` in the browser specs, which run without SvelteKit
// (vitest.config.ts aliases it): `goto` writes a history entry, or replaces the current one. As
// SvelteKit does, Back and Forward bring back the state their entry was written with.
import { page } from './state';

addEventListener('popstate', () => {
	page.state = (history.state as App.PageState | null) ?? {};
});

export function goto(
	url: string,
	opts: { state?: App.PageState; replace?: boolean; shallow?: boolean } = {}
): Promise<void> {
	page.state = opts.state ?? {};
	if (opts.replace) history.replaceState(page.state, '', url);
	else history.pushState(page.state, '', url);
	return Promise.resolve();
}
