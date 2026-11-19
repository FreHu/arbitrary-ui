// static/theme.js sets light or dark before the first paint, outside the build, from the choice
// DisplaySettings keeps: renamed on one side only, dark readers would get a white flash.
import { afterEach, describe, expect, it } from 'vitest';
import {
	THEME_CHOICES,
	THEME_KEY
} from '@arbitrary-ui/viewer/settings.svelte.ts';
import script from '../static/theme.js?raw';

afterEach(() => {
	localStorage.removeItem(THEME_KEY);
	delete document.documentElement.dataset.theme;
});

/** Runs theme.js as the page runs it, with `choice` kept, and returns what it sets. */
function themeFor(choice: string) {
	localStorage.setItem(THEME_KEY, choice);
	new Function(script)();
	return document.documentElement.dataset.theme;
}

describe('the theme script', () => {
	it('reads every choice DisplaySettings keeps, as DisplaySettings applies it', () => {
		const system = matchMedia('(prefers-color-scheme: dark)').matches
			? 'dark'
			: 'light';
		const expected: Record<string, string> = {
			system,
			light: 'light',
			dark: 'dark'
		};
		for (const choice of THEME_CHOICES)
			expect(themeFor(choice), choice).toBe(expected[choice]);
	});
});
