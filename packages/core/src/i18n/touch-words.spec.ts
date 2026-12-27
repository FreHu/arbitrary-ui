import { describe, expect, it } from 'vitest';
import { IntlMessageFormat } from 'intl-messageformat';
import { withoutKeys } from './touch-words';

const catalogs = import.meta.glob<Record<string, string>>('./*.json', {
	eager: true,
	import: 'default'
});

describe('the words under a finger', () => {
	it('name no key in parentheses, after a tooltip’s sentence or as a last facet', () => {
		expect(
			[
				'Maximize this part (Shift+F11)',
				'Restore size (Esc)',
				'{name} ({key})',
				'Then sort by this column (Shift+click heading)',
				'Edit (E): click a value or a text to change it. Ctrl+Z takes a change back.',
				'Write {write} instead (Ctrl+.)',
				'Applies on close or Enter · Esc cancels'
			].map(withoutKeys)
		).toEqual([
			'Maximize this part',
			'Restore size',
			'{name}',
			'Then sort by this column',
			'Edit: click a value or a text to change it.',
			'Write {write} instead',
			'Applies on close or Enter'
		]);
	});

	it('keep what is in parentheses and is no key', () => {
		for (const message of [
			'Std dev (sample)',
			'{count} more (of {n})',
			'Name ({type})',
			'⌘ or Ctrl'
		])
			expect(withoutKeys(message)).toBe(message);
	});

	it('leave no key named in a message a finger’s screen shows', () => {
		const key =
			/(?:Ctrl|Alt|Shift)\+|\b(?:Esc|Enter|Backspace|F\d{1,2})\b|\b[Pp]ress [A-Z?/]/;
		const named = Object.entries(catalogs['./en.json'])
			.filter(([, message]) => key.test(withoutKeys(message)))
			.map(([id]) => id);
		expect(named).toEqual([
			// Hidden under a finger, where it shows.
			'app.homeTipPaste',
			// The Chrome extension's, which no phone runs.
			'extension.picking',
			// A phone's keyboard has Enter.
			'filter.appliesOnClose',
			// Hidden under a finger, where they show.
			'table.editAsWritten',
			'table.editYourWay',
			'table.selectionKeys'
		]);
	});

	it('lose the chord in every language, and every message still reads', () => {
		for (const [path, catalog] of Object.entries(catalogs))
			for (const [key, message] of Object.entries(catalog)) {
				const said = withoutKeys(message);
				expect(said, `${path} ${key}`).not.toMatch(
					/\((?:Ctrl|Alt|Shift|Esc|F\d)/
				);
				if (said !== message)
					expect(
						() => new IntlMessageFormat(said, 'en'),
						`${path} ${key}`
					).not.toThrow();
			}
	});
});
