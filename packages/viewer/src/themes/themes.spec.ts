import { describe, expect, it } from 'vitest';
import { builtInTheme, currentThemeId, swatch, themeOf } from './index';

describe('themes', () => {
	it('answer to the name they had in 0.1.0, by name and by saved id', () => {
		expect(builtInTheme('colour-blind-safe')).toBe(
			builtInTheme('color-blind-safe')
		);
		expect(builtInTheme('color-blind-safe')).toBeDefined();
		expect(currentThemeId('builtin:colour-blind-safe')).toBe(
			'builtin:color-blind-safe'
		);
		expect(currentThemeId('builtin:paper')).toBe('builtin:paper');
	});
	it('are named by their first comment, or else by their file', () => {
		expect(
			themeOf('x', 'paper.theme.css', '/* Paper: warm paper and ink. */\n& {}')
		).toMatchObject({ name: 'Paper', description: 'warm paper and ink.' });
		expect(themeOf('x', 'ocean-blue.theme.css', '& {}')).toMatchObject({
			name: 'Ocean blue',
			description: undefined
		});
	});
	it('show by their page, accent and first chart color, the default where unset', () => {
		expect(swatch('& { --color-canvas: #fbf8f1; --cat-1: #a54b22; }')).toEqual([
			'#fbf8f1',
			'oklch(50% 0.134 242.749)',
			'#a54b22'
		]);
		// The light version: the first value wins over a dark one later in the file.
		expect(
			swatch(
				'& { --color-accent: #111; } :root[data-theme=dark] & { --color-accent: #eee; }'
			)[1]
		).toBe('#111');
	});
});
