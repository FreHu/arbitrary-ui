// What a bracket or a quote typed in a formula leaves, as texts before and after with the cursor as
// `|` (a selection `«`…`»`).
import { describe, expect, it } from 'vitest';
import { pairErased, pairTyped, type PairEdit } from './pairs';

/** Presses `key` on a marked text and writes what it leaves; a key typed as any other goes in as is. */
function press(marked: string, key: string) {
	const one = marked.indexOf('|');
	const start = one >= 0 ? one : marked.indexOf('«');
	const end = one >= 0 ? one : marked.indexOf('»') - 1;
	const text = marked.replace(/[|«»]/g, '');
	const edit: PairEdit | undefined =
		key === 'Backspace'
			? pairErased(text, start, end)
			: pairTyped(text, start, end, key);
	const { change, caret } = edit ?? {
		change:
			key === 'Backspace'
				? { start: start - 1, end, insert: '' }
				: { start, end, insert: key },
		caret: key === 'Backspace' ? start - 1 : start + 1
	};
	const out =
		text.slice(0, change.start) + change.insert + text.slice(change.end);
	return `${out.slice(0, caret)}|${out.slice(caret)}`;
}

describe('pairTyped', () => {
	it.each([
		['(', 'sum(|)', 'sum((|))'],
		["'", 'if(|, 1, 2)', "if('|', 1, 2)"],
		['[', 'round(|)', 'round([|])'],
		["'", 'name|', "name'|"],
		['(', 'sum|', 'sum(|)'],
		['(', 'lines[|]', 'lines[(|)]'],
		['"', 'a == | && b', 'a == "|" && b'],
		['[', 'lines|', 'lines[|]'],
		['(', '|price', '(|price'],
		["'", '|name', "'|name"],
		["'", 'Žofie|', "Žofie'|"],
		["'", 'col_1|', "col_1'|"],
		["'", "'a|'", "'a'|"],
		["'", "'it| is'", "'it'| is'"],
		['(', "'a|'", "'a(|'"],
		[')', 'sum(a|)', 'sum(a)|'],
		[')', 'sum(a|', 'sum(a)|']
	])('%s in %s gives %s', (key, before, after) => {
		expect(press(before, key)).toBe(after);
	});

	it('wraps a selection, the cursor after what it holds', () => {
		expect(press('«price» * 2', '(')).toBe('(price|) * 2');
	});
});

describe('pairErased', () => {
	it.each([
		['sum(|)', 'sum|'],
		["name == '|'", 'name == |'],
		['sum(a|)', 'sum(|)']
	])(
		'takes both halves of an empty pair only: %s gives %s',
		(before, after) => {
			expect(press(before, 'Backspace')).toBe(after);
		}
	);
});
