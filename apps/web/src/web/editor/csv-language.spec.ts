import { describe, expect, it } from 'vitest';
import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { highlightTree, tagHighlighter, tags } from '@lezer/highlight';
import { COLUMN_TAGS, csvLanguage } from './csv-language';

/** Reads `text` as the editor colors it: each token's text with its column (`0`…) or `;` for a delimiter. */
function tokens(text: string): [string, string][] {
	const state = EditorState.create({ doc: text, extensions: csvLanguage });
	const tree = ensureSyntaxTree(state, text.length, 5000)!;
	const highlighter = tagHighlighter([
		{ tag: tags.separator, class: ';' },
		...COLUMN_TAGS.map((tag, i) => ({ tag, class: String(i) }))
	]);
	const out: [string, string][] = [];
	highlightTree(tree, highlighter, (from, to, cls) =>
		out.push([text.slice(from, to), cls])
	);
	return out;
}

describe('csvLanguage', () => {
	it('colors each value by its column and mutes the delimiters', () => {
		expect(tokens('name,amount\nAnn,5')).toEqual([
			['name', '0'],
			[',', ';'],
			['amount', '1'],
			['Ann', '0'],
			[',', ';'],
			['5', '1']
		]);
	});

	it('takes the delimiter the first line uses', () => {
		expect(tokens('a;b\n1,5;2')).toEqual([
			['a', '0'],
			[';', ';'],
			['b', '1'],
			['1,5', '0'],
			[';', ';'],
			['2', '1']
		]);
	});

	it('keeps a quoted delimiter, and a doubled quote, inside its field', () => {
		expect(tokens('name;amount\n"Smith; ""J""";5')).toEqual([
			['name', '0'],
			[';', ';'],
			['amount', '1'],
			['"Smith; ""J"""', '0'],
			[';', ';'],
			['5', '1']
		]);
	});

	it('carries a quoted field over a line break, in the same column', () => {
		expect(tokens('a;b\n"two\nlines";7')).toEqual([
			['a', '0'],
			[';', ';'],
			['b', '1'],
			['"two', '0'],
			['lines"', '0'],
			[';', ';'],
			['7', '1']
		]);
	});

	it('takes the colors again from the first past the last', () => {
		const n = COLUMN_TAGS.length;
		const header = Array.from({ length: n + 1 }, (_, i) => `c${i}`).join(',');
		const columns = tokens(header)
			.filter(([, cls]) => cls !== ';')
			.map(([, cls]) => cls);
		expect(columns.at(-1)).toBe('0');
		expect(columns).toHaveLength(n + 1);
	});
});
