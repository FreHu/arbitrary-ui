import { describe, expect, it } from 'vitest';
import { markdownSearchShape, parseMarkdown } from './markdown';
import { parseJson } from './json';
import { parseYaml } from './formats/yaml';
import { rememberWrittenAt, writtenPlaces } from './values/written-digits';
import {
	searchValues,
	ValueList,
	valueMatcher,
	ValueScan,
	type ValueHit
} from './value-search';

const doc = {
	customer: {
		name: 'Žofie Nováková',
		city: 'Brno',
		street: 'Hauptstraße 5'
	},
	orders: [
		{
			id: 'ORD-1',
			total: 120,
			paid: true,
			tags: ['rush', 'gift']
		},
		{
			id: 'ORD-2',
			total: 1120,
			note: null
		}
	]
};

const paths = (hits: ValueHit[]) => hits.map((h) => h.path);
/** Writes each hit's text with its matches in brackets. */
const marked = (hits: ValueHit[]) =>
	hits.map(({ text, ranges, cutStart, cutEnd }) => {
		let out = '';
		let at = 0;
		for (const [a, b] of ranges) {
			out += `${text.slice(at, a)}[${text.slice(a, b)}]`;
			at = b;
		}
		return `${cutStart ? '…' : ''}${out}${text.slice(at)}${cutEnd ? '…' : ''}`;
	});

describe('searchValues', () => {
	it('finds values in document order, case and accents aside, and marks the match in the original text', () => {
		const { hits, total } = searchValues(doc, { text: 'NOVAK' });
		expect(total).toBe(1);
		expect(paths(hits)).toEqual([['customer', 'name']]);
		expect(marked(hits)).toEqual(['Žofie [Novák]ová']);
		expect(paths(searchValues(doc, { text: 'ord-' }).hits)).toEqual([
			['orders', 0, 'id'],
			['orders', 1, 'id']
		]);
	});

	it('looks at values only, not keys; numbers, true/false and null are their text', () => {
		expect(searchValues(doc, { text: 'city' }).total).toBe(0);
		expect(paths(searchValues(doc, { text: '120' }).hits)).toEqual([
			['orders', 0, 'total'],
			['orders', 1, 'total']
		]);
		expect(paths(searchValues(doc, { text: 'true' }).hits)).toEqual([
			['orders', 0, 'paid']
		]);
		expect(paths(searchValues(doc, { text: 'null' }).hits)).toEqual([
			['orders', 1, 'note']
		]);
		expect(paths(searchValues(doc, { text: 'gift' }).hits)).toEqual([
			['orders', 0, 'tags', 1]
		]);
	});

	it('finds the text as typed, spaces included, as a find does elsewhere', () => {
		expect(
			marked(searchValues(doc, { text: ' zofie novakova ' }).hits)
		).toEqual(['[Žofie Nováková]']);
		expect(searchValues(doc, { text: 'novakova zofie' }).total).toBe(0);
	});

	describe('with words, each word anywhere', () => {
		const orders = [
			{
				id: 'ORD-1',
				city: 'Vienna',
				status: 'shipped',
				items: [{ name: 'Desk lamp' }, { name: 'Chair' }]
			},
			{ id: 'ORD-2', city: 'Vienna', status: 'cancelled', items: [] },
			{ id: 'ORD-3', city: 'Brno', status: 'shipped', note: 'not Vienna' }
		];
		const words = (value: unknown, text: string) =>
			searchValues(value, { text, words: true });

		it('matches a row of a list holding every word, in any of its columns', () => {
			const found = words(orders, 'shipped vienna');
			expect(found.total).toBe(2);
			expect(found.hits.map((h) => [h.path, h.parts])).toEqual([
				[
					[0],
					[
						[0, 'city'],
						[0, 'status']
					]
				],
				[
					[2],
					[
						[2, 'status'],
						[2, 'note']
					]
				]
			]);
			expect(marked(found.hits)).toEqual([
				'[Vienna] · [shipped]',
				'[shipped] · not [Vienna]'
			]);
			// A step per value holding a word.
			expect(found.occurrences).toBe(4);
		});

		it('looks into the nested objects and lists a row holds', () => {
			expect(paths(words(orders, 'vienna lamp').hits)).toEqual([[0]]);
			expect(words(orders, 'vienna lamp').hits[0].parts).toEqual([
				[0, 'city'],
				[0, 'items', 0, 'name']
			]);
		});

		it('matches no row with a word missing from it', () => {
			expect(words(orders, 'brno cancelled').total).toBe(0);
		});

		it('takes the whole document as one, with no list at its top', () => {
			const found = words(doc, 'zofie brno');
			expect(found.total).toBe(1);
			expect(found.hits[0].path).toEqual([]);
			expect(found.hits[0].parts).toEqual([
				['customer', 'name'],
				['customer', 'city']
			]);
			expect(words(doc, 'zofie prague').total).toBe(0);
			expect(paths(words(doc, 'novakova zofie').hits)).toEqual([[]]);
		});

		it('keeps finding the text as typed in one value with words off', () => {
			expect(searchValues(orders, { text: 'vienna shipped' }).total).toBe(0);
			expect(searchValues(orders, { text: 'desk lamp' }).hits[0]).toEqual(
				expect.objectContaining({ path: [0, 'items', 0, 'name'] })
			);
		});

		it('takes a markdown table row by row, and a paragraph as one', () => {
			const md = parseMarkdown(
				'Vienna and lamps.\n\n| City | Status |\n| --- | --- |\n| Vienna | shipped |\n| Brno | shipped |\n'
			);
			const found = words(markdownSearchShape(md), 'vienna shipped');
			expect(found.total).toBe(1);
			expect(found.hits[0].path).toEqual(['blocks', 1, 'rows', 0]);
			expect(
				paths(words(markdownSearchShape(md), 'vienna lamps').hits)
			).toEqual([['blocks', 0, 'text', 0]]);
		});
	});

	it('marks a match that folding made longer over the whole letter it came from', () => {
		const { hits } = searchValues(doc, { text: 'strasse' });
		expect(marked(hits)).toEqual(['Haupt[straße] 5']);
		expect(
			marked(searchValues(['banana'], { text: 'an na', words: true }).hits)
		).toEqual(['b[anana]']);
	});

	it('reads a regular expression as written: case matters, and every match is marked', () => {
		expect(
			marked(searchValues(doc, { text: 'ORD-\\d', regex: true }).hits)
		).toEqual(['[ORD-1]', '[ORD-2]']);
		expect(searchValues(doc, { text: 'ord-\\d', regex: true }).total).toBe(0);
		expect(
			marked(searchValues(['a1b22'], { text: '\\d+', regex: true }).hits)
		).toEqual(['a[1]b[22]']);
		// One that matches nothing in particular matches every value, with nothing to mark.
		expect(searchValues(['x', 'y'], { text: 'z*', regex: true }).total).toBe(2);
	});

	it('reads a regular expression in Unicode: \\p{…} classes, and . as a whole character', () => {
		expect(
			marked(searchValues(['Žofie 42'], { text: '\\p{Lu}', regex: true }).hits)
		).toEqual(['[Ž]ofie 42']);
		expect(searchValues(['😀x'], { text: '^.x$', regex: true }).total).toBe(1);
		// An empty match steps past an emoji whole: from its middle, `\uDE00` would match its second half.
		expect(
			marked(searchValues(['😀'], { text: 'x*|\\uDE00', regex: true }).hits)
		).toEqual(['😀']);
	});

	it('refuses a pattern that is no regular expression, and has nothing to look for in an empty one', () => {
		expect(() => valueMatcher({ text: '(', regex: true })).toThrow(SyntaxError);
		// Unicode mode is strict: escapes and braces that mean nothing are refused, not read literally.
		expect(() => valueMatcher({ text: 'a\\-b', regex: true })).toThrow(
			SyntaxError
		);
		expect(valueMatcher({ text: '', regex: true })).toBeUndefined();
		expect(valueMatcher({ text: '   ' })).toBeUndefined();
	});

	it('keeps the first hits it is asked to, and counts them all', () => {
		const many = Array.from({ length: 50 }, (_, i) => ({ name: `item ${i}` }));
		const { hits, total } = searchValues(many, { text: 'item' }, 10);
		expect(total).toBe(50);
		expect(hits).toHaveLength(10);
		expect(hits[9].path).toEqual([9, 'name']);
	});

	it('shows a long value around its first match', () => {
		const long = `${'a'.repeat(500)}needle${'b'.repeat(500)}`;
		const [hit] = searchValues({ blob: long }, { text: 'needle' }).hits;
		expect(hit.cutStart).toBe(true);
		expect(hit.cutEnd).toBe(true);
		expect(hit.text.length).toBeLessThanOrEqual(160);
		expect(hit.text.slice(...hit.ranges[0])).toBe('needle');
	});

	it('finds the document itself when it is one value', () => {
		expect(searchValues('just text', { text: 'text' }).hits[0].path).toEqual(
			[]
		);
	});
});

describe('numbers as written', () => {
	const found = (doc: unknown, text: string) =>
		searchValues(doc, { text }).hits.map((h) => h.path);

	it('finds 1.50 and 1e3 as typed, by the value they are', () => {
		const doc = parseJson('{"price": 1.50, "count": 1e3, "note": "1000"}');
		expect(found(doc, '1.50')).toEqual([['price']]);
		expect(found(doc, '1e3')).toEqual([['count']]);
		expect(searchValues(doc, { text: '1.50' }).hits[0].ranges).toEqual([
			[0, 3]
		]);
	});

	it("finds YAML's 0x1F as typed", () => {
		expect(found(parseYaml('mask: 0x1F\nname: x31\n'), '0x1F')).toEqual([
			['mask']
		]);
	});

	it('finds a long decimal by its written digits, and not its double', () => {
		const doc = parseJson(
			'{"a": 0.1234567890123456789012, "b": 0.12345678901234568}'
		);
		expect(found(doc, '0.1234567890123456789012')).toEqual([['a']]);
		const [hit] = searchValues(doc, { text: '6789012' }).hits;
		expect(hit.text).toBe('0.1234567890123456789012');
	});

	it('finds a long decimal by its written digits in a copy sent to a worker', () => {
		const doc = parseJson('[{"a": 0.1234567890123456789012}]');
		const copy = structuredClone(doc);
		rememberWrittenAt(copy, writtenPlaces(doc));
		expect(found(copy, '0.1234567890123456789012')).toEqual([[0, 'a']]);
	});
});

describe('ValueScan', () => {
	it('works a slice at a time, the first hits ready before the document is all read', () => {
		const rows = Array.from({ length: 100_000 }, (_, i) => ({
			id: i,
			name: i % 1000 === 0 ? 'Novák' : 'someone'
		}));
		const list = new ValueList(rows);
		const scan = new ValueScan(list, valueMatcher({ text: 'novak' })!, 5);
		let calls = 0;
		expect(scan.step(() => ++calls > 3)).toBe(false);
		expect(list.done).toBe(false);
		expect(scan.take().hits.map((h) => h.path)).toEqual([[0, 'name']]);
		while (!scan.step(() => false));
		expect(scan.total).toBe(100);
		expect(scan.take().hits).toHaveLength(4);
		expect(scan.take().hits).toEqual([]);
		// The list stays for the next search, collected once.
		const again = new ValueScan(list, valueMatcher({ text: '99999' })!);
		expect(again.step()).toBe(true);
		expect(again.hits[0].path).toEqual([99_999, 'id']);
	});
});

describe('searchValues in files of other kinds', () => {
	it('finds a markdown file’s text and its tables’ cells by the parts the app walks', () => {
		const md = parseMarkdown(
			'# Stations\n\n| name | docks |\n|---|---|\n| Nové sady | 11 |\n\nNové sady has no front light.\n'
		);
		const { hits } = searchValues({ ...md }, { text: 'nove sady' });
		expect(paths(hits)).toEqual([
			['blocks', 1, 'rows', 0, 'name'],
			['blocks', 2, 'text']
		]);
		expect(marked(hits)).toEqual([
			'[Nové sady]',
			'\n\n[Nové sady] has no front light.\n'
		]);
	});

	it('finds a markdown table’s cell once, as it shows, not how the file keeps it', () => {
		// The table keeps a cell with markup twice more (its markdown, keyed by the text it
		// shows), and each block its kind: the reader sees none of them, so none is found.
		const md = parseMarkdown(
			'# Stations\n\n| name | where |\n|---|---|\n| Nové sady | `readText` in **Viewer** |\n'
		);
		for (const doc of [md, { ...md }]) {
			const { hits } = searchValues(doc, { text: 'readText', keys: true });
			expect(paths(hits)).toEqual([['blocks', 1, 'rows', 0, 'where']]);
			expect(searchValues(doc, { text: 'table', keys: true }).total).toBe(0);
			expect(searchValues(doc, { text: 'markup', keys: true }).total).toBe(0);
			expect(searchValues(doc, { text: 'rows', keys: true }).total).toBe(0);
		}
		// A column's name is a field, found as any other.
		expect(paths(searchValues(md, { text: 'where', keys: true }).hits)).toEqual(
			[['blocks', 1, 'rows', 0, 'where']]
		);
	});

	it('finds the text of front matter that doesn’t read, not what is said of it', () => {
		const md = parseMarkdown('---\nstatus: decided: vendored\n---\nText\n');
		for (const doc of [md, { ...md }]) {
			const at = (text: string) => paths(searchValues(doc, { text }).hits);
			expect(at('vendored')).toEqual([['frontMatter']]);
			expect(at('column')).toEqual([]);
			expect(at('text')).toEqual([['blocks', 0, 'text']]);
		}
	});

	it('matches JSON cut short inside a value as its text, the cut part too', () => {
		const doc = {
			body: '{"orders":[{"id":1,"customer":"Jana Nováková"},{"id":2,"na'
		};
		expect(marked(searchValues(doc, { text: 'novakova' }).hits)).toEqual([
			'{"orders":[{"id":1,"customer":"Jana [Nováková]"},{"id":2,"na'
		]);
		expect(searchValues(doc, { text: '"na$', regex: true }).total).toBe(1);
	});
});

describe('field names', () => {
	const rows = {
		orders: [
			{ city: 'Brno', lines: [{ sku: 'A' }, { sku: 'B' }] },
			{ city: 'Wien', lines: [{ sku: 'C' }] },
			{ cityCode: 'PRG' }
		]
	};

	it('match once per field, with its first occurrence and how many have it', () => {
		const { hits } = searchValues(rows, { text: 'city', keys: true });
		expect(hits).toEqual([
			expect.objectContaining({
				path: ['orders', 0, 'city'],
				key: true,
				count: 2,
				text: 'city'
			}),
			expect.objectContaining({
				path: ['orders', 2, 'cityCode'],
				key: true,
				count: 1
			})
		]);
	});

	it('are listed however many values match before them, each with its place among every match', () => {
		const many = [
			...Array.from({ length: 50 }, (_, i) => ({ note: `total ${i}` })),
			{ total: 5, note: 'total' }
		];
		const scan = new ValueScan(
			new ValueList(many, true),
			valueMatcher({ text: 'total', keys: true })!,
			10
		);
		scan.step();
		const { hits, listed, before } = scan.take();
		expect(hits).toHaveLength(11);
		expect(hits[10]).toMatchObject({ path: [50, 'total'], key: true });
		// 50 values before it: the count takes in the ones not listed.
		expect([listed[9], listed[10], before[10]]).toEqual([9, 50, 50]);
		expect(scan.total).toBe(52);
		expect(scan.hitsFrom(50, 1).hits).toEqual([hits[10]]);
	});

	it('have their count made whole once every row is read', () => {
		const list = new ValueList(
			Array.from({ length: 30_000 }, (_, i) => ({ city: `c${i}` })),
			true
		);
		const scan = new ValueScan(
			list,
			valueMatcher({ text: 'city', keys: true })!
		);
		scan.step(() => true);
		expect(scan.take().hits[0].count).toBeLessThan(30_000);
		scan.step();
		expect(scan.takeCounts()).toEqual([[0, 30_000]]);
		expect(scan.hits[0].count).toBe(30_000);
	});

	it('count a field nested in lists across every row', () => {
		const { hits } = searchValues(rows, { text: 'sku', keys: true });
		expect(hits).toEqual([
			expect.objectContaining({
				path: ['orders', 0, 'lines', 0, 'sku'],
				count: 3
			})
		]);
	});

	it('match as values do: words, case and accents aside, or a regular expression', () => {
		expect(
			searchValues(rows, { text: 'CITY code', keys: true, words: true }).total
		).toBe(1);
		expect(
			searchValues(rows, {
				text: '^city$',
				regex: true,
				keys: true
			}).hits[0].count
		).toBe(2);
	});

	it('count every match per place in the shape, the ones past those kept too', () => {
		const scan = new ValueScan(
			new ValueList(rows, true),
			valueMatcher({
				text: 'sku',
				regex: false,
				keys: true
			})!,
			0
		);
		scan.step();
		expect(scan.takePlaces()).toEqual([
			{
				place: expect.any(Number),
				path: ['orders', 0, 'lines', 0, 'sku'],
				count: 1
			}
		]);
		const values = new ValueScan(
			new ValueList(rows, true),
			valueMatcher({
				text: '^[ABC]$',
				regex: true,
				keys: true
			})!,
			1
		);
		values.step();
		expect(values.hits).toHaveLength(1);
		expect(values.takePlaces()).toEqual([
			{
				place: expect.any(Number),
				path: ['orders', 0, 'lines', 0, 'sku'],
				count: 3
			}
		]);
		expect(values.takePlaces()).toEqual([]);
	});

	it('stay out of a search that doesn’t ask for them, even over a list that has them', () => {
		const list = new ValueList(rows, true);
		const named = new ValueScan(
			list,
			valueMatcher({ text: 'city', keys: true })!
		);
		named.step();
		expect(named.total).toBe(2);
		const plain = new ValueScan(list, valueMatcher({ text: 'city' })!);
		plain.step();
		expect(plain.total).toBe(0);
		expect(searchValues(rows, { text: 'brno', keys: true }).hits).toEqual([
			expect.objectContaining({ path: ['orders', 0, 'city'], text: 'Brno' })
		]);
	});
});

describe('occurrences', () => {
	it('counts each time a word occurs: the steps a find makes, past the values kept too', () => {
		const found = searchValues(
			{ a: 'brno, then Brno again', b: 'Brno', c: 'Praha' },
			{ text: 'brno' },
			1
		);
		expect(found.hits.map((h) => h.times)).toEqual([2]);
		expect(found.total).toBe(2);
		expect(found.occurrences).toBe(3);
	});

	it('builds the hits past those kept again, values and field names, with the occurrences before each', () => {
		const scan = new ValueScan(
			new ValueList(
				{ brno: 'brno, then Brno again', b: 'Brno', c: 'Praha' },
				true
			),
			valueMatcher({ text: 'brno', keys: true })!,
			1
		);
		scan.step();
		// A name before the value under it; one value kept, the next only counted.
		expect(scan.hits).toEqual([
			expect.objectContaining({ path: ['brno'], key: true, text: 'brno' }),
			expect.objectContaining({ path: ['brno'], times: 2 })
		]);
		const { hits, before } = scan.hitsFrom(1, 5);
		expect(hits).toEqual([
			scan.hits[1],
			expect.objectContaining({ path: ['b'], text: 'Brno', times: 1 })
		]);
		expect(before).toEqual([1, 3]);
		expect(scan.hitsFrom(0, 2).hits).toEqual(scan.hits);
		expect(scan.hitsFrom(3, 5)).toEqual({ hits: [], before: [] });
	});

	it('counts a value once for a query of several words, found anywhere in it', () => {
		const found = searchValues(
			{ a: 'Ana in Brno, Brno and Ana' },
			{ text: 'brno ana', words: true }
		);
		expect(found.hits[0].times).toBe(1);
		expect(found.hits[0].ranges).toHaveLength(4);
		expect(found.occurrences).toBe(1);
	});

	it('finds a markdown file element by element, at the path each renders with', () => {
		const md = parseMarkdown('# Rules\n\nNever sign.\n\n- never count\n');
		const found = searchValues(markdownSearchShape(md), { text: 'never' });
		expect(found.hits.map((h) => h.path)).toEqual([
			['blocks', 0, 'text', 1],
			['blocks', 0, 'text', 2]
		]);
	});
});

describe('a scan that waits for the texts values show as', () => {
	it.each([[[]], [{}], [[{}, []]]])(
		'is through a document with no values, %j, for which none come',
		(empty) => {
			const list = new ValueList(empty, true, true);
			const scan = new ValueScan(list, valueMatcher({ text: 'a' })!);
			expect(scan.step()).toBe(true);
			expect(scan.waiting).toBe(false);
		}
	);

	it('waits at a value whose text isn’t in yet', () => {
		const list = new ValueList(['a', 'b'], true, true);
		const scan = new ValueScan(list, valueMatcher({ text: 'b' })!);
		expect(scan.step()).toBe(false);
		expect(scan.waiting).toBe(true);
		list.addShown([null, null]);
		expect(scan.step()).toBe(true);
		expect(scan.total).toBe(1);
	});
});
