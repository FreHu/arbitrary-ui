import { describe, expect, it } from 'vitest';
import type { TextEdit } from './edit';
import { editProse, proseSource } from './edit-prose';

/** Gives the text an edit leaves, or why it was refused. */
const result = (e: TextEdit) => e.text ?? e.refused;

const MD = [
	'---',
	'title: Stock',
	'---',
	'# Stock',
	'',
	'What is **left**.',
	'',
	'| Sku | Price |',
	'| --- | ---: |',
	'| A-1 | 10 |',
	'',
	'- one',
	'- two',
	'',
	'Done.',
	''
].join('\n');

describe('prose of a markdown file', () => {
	it('gives an element as written, by its block and its place in it', () => {
		expect(proseSource(MD, 0, 0)).toBe('# Stock');
		expect(proseSource(MD, 0, 1)).toBe('What is **left**.');
		expect(proseSource(MD, 2, 0)).toBe('- one\n- two');
		expect(proseSource(MD, 2, 1)).toBe('Done.');
	});

	it('has no element in a table, nor past the last', () => {
		expect(proseSource(MD, 1, 0)).toBeUndefined();
		expect(proseSource(MD, 0, 5)).toBeUndefined();
	});

	it('replaces the element’s characters only, and says what they were', () => {
		const edit = editProse(MD, 0, 1, 'What is *still* left.');
		expect(result(edit)).toBe(
			MD.replace('What is **left**.', 'What is *still* left.')
		);
		expect(edit.was).toBe('What is **left**.');
		expect(edit.text?.slice(edit.range?.start, edit.range?.end)).toBe(
			'What is *still* left.'
		);
	});

	it('keeps the blank line after it: trailing line breaks typed are dropped', () => {
		expect(result(editProse(MD, 0, 0, '# Stock today\n\n'))).toBe(
			MD.replace('# Stock\n', '# Stock today\n')
		);
	});

	it('turns one element into another, or into several', () => {
		expect(result(editProse(MD, 2, 1, '## Done'))).toBe(
			MD.replace('Done.', '## Done')
		);
		expect(result(editProse(MD, 2, 1, 'Done.\n\nReally.'))).toBe(
			MD.replace('Done.', 'Done.\n\nReally.')
		);
	});

	it('removes an element given nothing', () => {
		expect(result(editProse(MD, 2, 1, ''))).toBe(MD.replace('Done.', ''));
	});

	it('refuses a fence left open: it would swallow the table and what follows', () => {
		expect(result(editProse(MD, 0, 1, '```\ncode'))).toBe('broke');
	});

	it('refuses a line that makes the element above it something else', () => {
		const text = 'What is left.\n- one\n\nDone.\n';
		expect(result(editProse(text, 0, 1, '---'))).toBe('broke');
	});

	it('refuses where the text has no such element', () => {
		expect(result(editProse(MD, 1, 0, 'x'))).toBe('place');
		expect(result(editProse(MD, 9, 0, 'x'))).toBe('place');
	});
});
