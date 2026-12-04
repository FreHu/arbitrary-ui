// static/color-scheme.js sets light or dark before the first paint, outside the build, from the choice
// DisplaySettings keeps: renamed on one side only, dark readers would get a white flash.
import { afterEach, describe, expect, it } from 'vitest';
import {
	COLOR_SCHEME_CHOICES,
	COLOR_SCHEME_KEY
} from '@arbitrary-ui/viewer/settings.svelte.ts';
import script from '../static/color-scheme.js?raw';
import { SITE_COLOR_SCHEME_KEY } from './routes/site-color-scheme';

afterEach(() => {
	localStorage.removeItem(COLOR_SCHEME_KEY);
	delete document.documentElement.dataset.colorScheme;
});

/** Runs color-scheme.js as the page runs it, with `choice` kept, and returns what it sets. */
function colorSchemeFor(choice: string) {
	localStorage.setItem(COLOR_SCHEME_KEY, choice);
	new Function(script)();
	return document.documentElement.dataset.colorScheme;
}

describe('the color scheme script', () => {
	it("keeps the choice the site's toggle writes under the app's key", () => {
		expect(SITE_COLOR_SCHEME_KEY).toBe(COLOR_SCHEME_KEY);
	});

	it('reads every choice DisplaySettings keeps, as DisplaySettings applies it', () => {
		const system = matchMedia('(prefers-color-scheme: dark)').matches
			? 'dark'
			: 'light';
		const expected: Record<string, string> = {
			system,
			light: 'light',
			dark: 'dark'
		};
		for (const choice of COLOR_SCHEME_CHOICES)
			expect(colorSchemeFor(choice), choice).toBe(expected[choice]);
	});
});
