import { describe, expect, it } from 'vitest';
import { exampleFailed, notArrived } from './example-error';

/** Lists what each browser throws when a chunk or a fetch got no answer. */
const UNANSWERED = [
	'Failed to fetch dynamically imported module: https://example.org/_app/immutable/chunks/a.js',
	'error loading dynamically imported module: https://example.org/_app/immutable/chunks/a.js',
	'Importing a module script failed.',
	'Failed to fetch',
	'NetworkError when attempting to fetch resource.',
	'Load failed'
];

describe('why an example did not show', () => {
	it.each(UNANSWERED)('blames the network for “%s”', (m) => {
		expect(notArrived(new TypeError(m))).toBe(true);
		expect(exampleFailed(new TypeError(m))).toMatch(/you may be offline/);
	});

	it('blames the network for a stylesheet Vite could not preload', () => {
		const e = new Error('Unable to preload CSS for /_app/immutable/a.css');
		expect(exampleFailed(e)).toMatch(/you may be offline/);
	});

	it('says why a file that arrived could not be read', () => {
		const e = new Error('Workbook is encrypted.');
		expect(notArrived(e)).toBe(false);
		expect(exampleFailed(e)).toBe(
			"Couldn't read the example: Workbook is encrypted. Pick another example."
		);
	});

	it('takes a TypeError from reading as reading, not the network', () => {
		const e = new TypeError(
			"Cannot read properties of undefined (reading 'rows')"
		);
		expect(exampleFailed(e)).toMatch(/^Couldn't read the example: Cannot read/);
	});

	it('says what a thrown non-error says', () => {
		expect(exampleFailed('bad header')).toBe(
			"Couldn't read the example: bad header. Pick another example."
		);
	});
});
