import { describe, expect, it } from 'vitest';
import {
	OutlineModel,
	pathOf,
	shownText,
	STEP,
	type Line,
	type More
} from './outline-model.svelte';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import { readShown, spellingsOf, type Spellings } from '../../document/read';
import { EXPAND_LEVELS } from '../expand-levels';

/** Makes a model over `value`, started as the outline starts it. */
function modelOf(value: unknown, spellings?: Spellings) {
	const model = new OutlineModel(
		() => value,
		() => spellings
	);
	model.reset(value);
	return model;
}
const keys = (m: OutlineModel) =>
	m.lines.map((l) => ('more' in l ? '+' : String(l.key ?? '')));
const lineAt = (m: OutlineModel, i: number) => m.lines[i] as Line;
const nested = (depth: number) => {
	let v: unknown = 'leaf';
	for (let i = 0; i < depth; i++) v = { a: v };
	return v;
};

describe('lines', () => {
	it('shows the top level and, when it is small, its children', () => {
		const m = modelOf({ a: { x: 1 }, b: [1, 2], c: 3, d: { deep: { y: 1 } } });
		expect(keys(m)).toEqual(['', 'a', 'x', 'b', '0', '1', 'c', 'd', 'deep']);
		expect(lineAt(m, 7).opened).toBe(true);
		expect(lineAt(m, 8).opened).toBe(false);
	});

	it('leaves the children of a large top level closed', () => {
		const big = Object.fromEntries(
			Array.from({ length: 21 }, (_, i) => [`k${i}`, { x: i }])
		);
		const m = modelOf(big);
		expect(m.lines).toHaveLength(22);
		expect(m.lines.every((l, i) => i === 0 || !(l as Line).opened)).toBe(true);
	});

	it('shows a scalar document as one line, and an empty list as one with nothing to open', () => {
		expect(modelOf(5).lines).toHaveLength(1);
		const empty = modelOf([]);
		expect(empty.lines).toHaveLength(1);
		expect(lineAt(empty, 0).size).toBe(0);
		expect(lineAt(empty, 0).opened).toBe(false);
	});

	it('names lines by the parent number and the key, and gives each its depth', () => {
		const m = modelOf({ a: { x: 1 } });
		expect(m.lines.map((l) => l.id)).toEqual(['0:', '1:a', '2:x']);
		expect(m.lines.map((l) => l.depth)).toEqual([0, 1, 2]);
	});

	it('follows the document when it changes', () => {
		let value: unknown = { a: 1 };
		const m = new OutlineModel(() => value);
		m.reset(value);
		expect(m.lines).toHaveLength(2);
		value = { a: 1, b: 2, c: 3 };
		m.reset(value);
		expect(m.lines).toHaveLength(4);
	});

	it('reads the spelling of numbers among the shown entries, once per limit', () => {
		const asked: unknown[][] = [];
		const m = modelOf({ n: 1, s: 'x' }, (path: Path, limit: number) => {
			asked.push([path, limit]);
			return new Map([['n', '1.0']]);
		});
		expect(lineAt(m, 1).spelled).toBe('1.0');
		expect(lineAt(m, 2).spelled).toBeUndefined();
		void m.lines;
		expect(asked).toEqual([[[], STEP]]);
	});

	it.each([
		[
			'a.csv',
			'id;day;price\n007;3.2.2026;1,50\n008;14.2.2026;2,75\n',
			undefined,
			['007', '3.2.2026', '1,50']
		],
		[
			'a.csv',
			'day;price\n3.2.2026;1.420,50\n14.2.2026;2,75\n',
			'cs-CZ',
			['3.2.2026', '1.420,50']
		],
		[
			'a.json',
			'[{"day": "3.2.2026", "price": "1 420,50"}]',
			'cs-CZ',
			['3.2.2026', '1 420,50']
		],
		[
			'a.csv',
			'id,when,note\n1,"3/14/2026","say ""hi"""\n2,3/15/2026,N/A\n',
			undefined,
			['1', '3/14/2026', 'say "hi"']
		],
		[
			'a.ndjson',
			'{"n": 1.0, "e": 1e3}\n{"n": 2, "e": 3}\n',
			undefined,
			['1.0', '1e3']
		]
	])(
		'shows what was read of %s as it is written',
		(name, text, locale, own) => {
			const read = readShown(text, name, { sourceLocale: locale });
			const m = modelOf(read.value, spellingsOf(read));
			const shown = m.lines
				.slice(2, 2 + own.length)
				.map((l) => (l as Line).spelled ?? String((l as Line).value));
			expect(shown).toEqual(own);
		}
	);

	it('leaves a text that reads as itself alone, whatever quotes, spaces or notes stand around it', () => {
		const text =
			'id;day;note\r\n1;3.2.2026;"Asked for ""gift wrap"""\r\n2;14.2.2026;"Two\r\nlines" \r\n3;15.2.2026; John\r\n';
		const read = readShown(text, 'a.csv', undefined);
		const rows = read.value as Record<string, unknown>[];
		const spellings = spellingsOf(read)!;
		expect(rows.map((_, i) => [...spellings([i], 9)!])).toEqual([
			[['day', '3.2.2026']],
			[['day', '14.2.2026']],
			[['day', '15.2.2026']]
		]);
	});

	it('does not ask for spellings of an object that holds no value of its own', () => {
		let asked = 0;
		const m = modelOf({ s: {} }, () => {
			asked++;
			return undefined;
		});
		void m.lines;
		expect(asked).toBe(0);
	});
});

describe('open state', () => {
	it('opens and closes a line, and shows more of a long list in steps', () => {
		const m = modelOf({ list: Array.from({ length: 250 }, (_, i) => i) });
		expect(m.lines).toHaveLength(2 + STEP + 1);
		const more = m.lines.at(-1) as More;
		expect(more.left).toBe(150);
		m.activate(more);
		expect(m.lines).toHaveLength(2 + 2 * STEP + 1);
		m.activate(m.lines.at(-1)!);
		expect(m.lines).toHaveLength(2 + 250);
		expect(keys(m).includes('+')).toBe(false);
		m.toggle(lineAt(m, 1));
		expect(m.lines).toHaveLength(2);
	});

	it('toggles a long value in full on activate', () => {
		const m = modelOf({ s: 'x' });
		m.activate(lineAt(m, 1));
		expect(m.full.has('1:s')).toBe(true);
		m.activate(lineAt(m, 1));
		expect(m.full.has('1:s')).toBe(false);
	});

	it('expands all the way down, but no further than EXPAND_LEVELS', () => {
		const depth = EXPAND_LEVELS * 3;
		const m = modelOf(nested(depth));
		m.collapseAll(lineAt(m, 0).value);
		expect(m.lines).toHaveLength(1);
		m.expandAll(lineAt(m, 0).value);
		expect(m.lines).toHaveLength(EXPAND_LEVELS + 1);
		m.collapseAll(lineAt(m, 0).value);
		expect(m.lines).toHaveLength(1);
	});

	it('collapses everything below a line, however deep, but leaves its siblings', () => {
		const m = modelOf({ a: nested(100), b: { x: 1 } });
		m.expandAll(lineAt(m, 1).value);
		m.collapseAll(lineAt(m, 1).value);
		expect(keys(m)).toEqual(['', 'a', 'b', 'x']);
	});

	it('finds the parent as the nearest earlier line of a lower depth', () => {
		const m = modelOf({ a: { x: 1, y: 2 }, b: 1 });
		expect(keys(m)).toEqual(['', 'a', 'x', 'y', 'b']);
		expect(m.parentIndex(3)).toBe(1);
		expect(m.parentIndex(4)).toBe(0);
		expect(m.parentIndex(0)).toBe(-1);
	});

	it('looks a line up by id, and finds none for a "Show more" line', () => {
		const m = modelOf({ list: Array.from({ length: 150 }, (_, i) => i) });
		expect(m.lineById('1:list')?.key).toBe('list');
		expect(m.lineById(m.lines.at(-1)!.id)).toBeUndefined();
	});
});

describe('guide range', () => {
	const doc = { a: { x: 1, y: 2 }, b: 1 };
	it('lights an opened line’s own children', () => {
		const m = modelOf(doc);
		m.hover = 1;
		expect(m.lit).toEqual({ from: 2, to: 4, column: 1 });
	});
	it('lights the parent’s block for a line with nothing open', () => {
		const m = modelOf(doc);
		m.hover = 2;
		expect(m.lit).toEqual({ from: 2, to: 4, column: 1 });
		m.hover = 4;
		expect(m.lit).toEqual({ from: 1, to: 5, column: 0 });
	});
	it('lights nothing with no hover, past the line list, or past the drawn indent', () => {
		const m = modelOf(doc);
		expect(m.lit).toBeUndefined();
		m.hover = 99;
		expect(m.lit).toBeUndefined();
		const deep = modelOf(nested(60));
		deep.expandAll(lineAt(deep, 0).value);
		deep.hover = 59;
		expect(deep.lit).toBeUndefined();
	});
});

describe('paths', () => {
	it('walks a path to the id of its line, as far as the document goes', () => {
		const m = modelOf({ a: { x: 1 }, list: [10, 20] });
		expect(m.walk([])).toBe('0:');
		expect(m.walk(['a', 'x'])).toBe(m.lineById('2:x')?.id);
		expect(m.walk(['list', 1])).toBe('3:1');
		// Stops where the document does.
		expect(m.walk(['a', 'nope', 'deeper'])).toBe('1:a');
		expect(m.walk(['a', 'x', 'beyond'])).toBe('2:x');
	});

	it('does not read inherited keys as entries', () => {
		const m = modelOf({ a: 1 });
		expect(m.walk(['toString'])).toBe('0:');
	});

	it('gives each line its path from the root', () => {
		const m = modelOf({ a: { x: 1 }, list: [10] });
		const x = m.lineById('2:x')!;
		expect(pathOf(x)).toEqual(['a', 'x']);
		expect(pathOf(lineAt(m, 0))).toEqual([]);
	});

	it('opens the way to a path and pages past the items shown', () => {
		const long = Array.from({ length: 450 }, (_, i) => ({ n: i }));
		const m = modelOf({ deep: { long } });
		m.collapseAll(lineAt(m, 0).value);
		const id = m.reveal(['deep', 'long', 320, 'n']);
		expect(m.lineById(id)?.value).toBe(320);
		expect(m.shown.get(long)).toBe(400);
		expect(m.lines.some((l) => l.id === id)).toBe(true);
	});

	it('leaves the pages alone when the path is within them', () => {
		const m = modelOf({ list: [1, 2, 3] });
		m.reveal(['list', 2]);
		expect(m.shown.size).toBe(0);
	});
});

describe('shownText', () => {
	it('quotes strings and writes other values as they are', () => {
		expect(shownText('a')).toBe('"a"');
		expect(shownText(null)).toBe('null');
		expect(shownText(true)).toBe('true');
		expect(shownText([])).toBe('[]');
		expect(shownText({})).toBe('{}');
		expect(shownText(-0)).toBe('-0');
		expect(shownText(Number.NaN)).toBe('NaN');
		expect(shownText(Infinity)).toBe('Infinity');
		expect(shownText(() => 1)).toBe('function');
	});
});
