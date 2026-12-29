import { describe, expect, it } from 'vitest';
import { themeOf } from './index';

describe('themes', () => {
	it('are named by their first comment, or else by their file', () => {
		expect(
			themeOf('x', 'paper.theme.css', '/* Paper: warm paper and ink. */\n& {}')
		).toMatchObject({ name: 'Paper', description: 'warm paper and ink.' });
		expect(themeOf('x', 'ocean-blue.theme.css', '& {}')).toMatchObject({
			name: 'Ocean blue',
			description: undefined
		});
	});
});
