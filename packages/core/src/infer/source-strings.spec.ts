import { describe, expect, it } from 'vitest';
import {
	fileWarnings,
	readAlone,
	toldBy,
	unreadUnderMasks
} from '../input/file-warnings';
import { openTogether } from '../input/open-together';
import { cellReading, resolveOptions, type AuiOptions } from './aui';
import { validate } from './schema/validate';
import type { Row } from './shape';
import { aggregate, amountReader, columnReads, sortRows } from './table';
import { checkColumns, tryFormula } from './formula/table';
import { faultText } from './formula/words';
import { FormulaFault, type FaultCode } from './formula/values';
import { formatValue } from './values';
import { parseResponse } from './wire';

const DE: AuiOptions = { $: { sourceLocale: 'de-DE' } };
const read = (text: string, name: string, options = DE) =>
	parseResponse(text, name, cellReading(options));

/** Holds the same rows as each format writes them, one amount written the English way. */
const FILES: [string, string][] = [
	[
		'a.csv',
		'day;amount;ok\n01.02.2024;1.420,50;ja\n15.03.2024;9.50;nein\n2024-04-01;3;ja\n'
	],
	[
		'a.json',
		'[{"day":"01.02.2024","amount":"1.420,50","ok":"ja"},{"day":"15.03.2024","amount":"9.50","ok":"nein"},{"day":"2024-04-01","amount":"3","ok":"ja"}]'
	],
	[
		'a.yaml',
		'- { day: "01.02.2024", amount: "1.420,50", ok: ja }\n- { day: "15.03.2024", amount: "9.50", ok: nein }\n- { day: "2024-04-01", amount: "3", ok: ja }\n'
	],
	[
		'a.jsonl',
		'{"day":"01.02.2024","amount":"1.420,50","ok":"ja"}\n{"day":"15.03.2024","amount":"9.50","ok":"nein"}\n{"day":"2024-04-01","amount":"3","ok":"ja"}\n'
	]
];
const ROWS = [
	{ day: '2024-02-01', amount: 1420.5, ok: true },
	{ day: '2024-03-15', amount: '9.50', ok: false },
	{ day: '2024-04-01', amount: 3, ok: true }
];

describe.each(FILES)('the file’s locale in %s', (name, text) => {
	const parsed = read(text, name);
	const rows: Row[] = (parsed.value as Record<string, unknown>[]).map(
		(cells, key) => ({ key, cells })
	);
	const options = resolveOptions(parsed.comments, [0, 'amount']);
	const reads = columnReads(rows, 'amount', options);

	it('reads its numbers, dates and words, and leaves what doesn’t fit', () => {
		expect(parsed.value).toEqual(ROWS);
	});

	it('names the column once, with its first cell that doesn’t fit', () => {
		expect(parsed.unread).toEqual([
			{
				path: [1, 'amount'],
				text: '9.50',
				count: 1,
				writing: { locale: 'de-DE' }
			}
		]);
		expect(fileWarnings(name, toldBy(parsed, DE))).toEqual([
			`${name}: Some values don't match the file's regional format: German (Germany). They show as written and aren't counted in totals. Choose another regional format for the file, or set the column's decimal separator: amount: 9.50`
		]);
	});

	it('counts what doesn’t fit nowhere, though it is digits', () => {
		expect(aggregate(rows, 'amount', 'sum', reads)).toBe(1423.5);
		expect(aggregate(rows, 'amount', 'avg', reads)).toBe(711.75);
		expect(aggregate(rows, 'amount', 'max', reads)).toBe(1420.5);
		expect(aggregate(rows, 'amount', 'median', reads)).toBe(711.75);
		expect(rows.map((r) => amountReader(reads)(r.cells.amount))).toEqual([
			1420.5,
			undefined,
			3
		]);
		expect(
			formatValue('amount', '9.50', rows[1].cells, { locale: 'cs' }, options)
		).toMatchObject({ kind: 'plain', text: '9.50' });
		expect(
			sortRows(rows, 'amount', 'asc', reads).map((r) => r.cells.amount)
		).toHaveLength(3);
	});

	it('refuses it in a formula, and says why', () => {
		const told = (formula: string) => {
			const trial = tryFormula(rows, ['day', 'amount'], formula, (c) =>
				resolveOptions(parsed.comments, [0, c])
			);
			return [
				trial.values.map((v) => v.value),
				trial.failures.map((f) =>
					faultText(new FormulaFault(f.code as FaultCode, f.detail))
				)
			];
		};
		const why = ["9.50 isn't written the way this file writes numbers"];
		expect(told('amount * 2')).toEqual([[2841, 6], why]);
		expect(told('amount + 1')).toEqual([[1421.5, 4], why]);
		expect(told('amount > 5')).toEqual([[true, false], why]);
		expect(told('amount + amount')).toEqual([[2841, 6], why]);
	});
});

describe('texts and numbers of a JSON file', () => {
	it('leaves numbers written as numbers, IDs, and text of plain digits', () => {
		const text =
			'[{"id":"1.420","n":1.420,"qty":"12","zip":"1.234","lang":"ja"},{"id":"2.305","n":2.5,"qty":"7","zip":"5.678","lang":"no"}]';
		const { value, unread } = read(text, 'a.json');
		expect(value).toEqual(JSON.parse(text));
		expect(unread).toBeUndefined();
	});

	it('checks a schema on what the file writes', () => {
		const { value } = read('[{"amount":"1.420,50"}]', 'a.json');
		expect(value).toEqual([{ amount: 1420.5 }]);
		const schema = {
			items: { properties: { amount: { type: 'string' } } }
		};
		expect(validate(value, schema).errors).toEqual([]);
	});

	it('keeps the value it was read from as it was', () => {
		const value = [{ a: '1,5' }, { b: 1 }];
		const text = JSON.stringify(value);
		expect(read(text, 'a.json').value).toEqual([{ a: 1.5 }, { b: 1 }]);
		expect(JSON.parse(text)).toEqual(value);
	});
});

it('reads all an XML file’s text by it, as XML types nothing', () => {
	const xml = '<r><o><p>1.420</p><v>1</v></o><o><p>2.305</p><v>2</v></o></r>';
	expect(read(xml, 'a.xml').value).toEqual({
		r: {
			o: [
				{ p: 1420, v: 1 },
				{ p: 2305, v: 2 }
			]
		}
	});
	expect(read(xml, 'a.xml', {}).value).toMatchObject({
		r: { o: [{ p: 1.42 }, { p: 2.305 }] }
	});
});

it('reads a markdown file’s tables and blocks of data by it, and leaves no cell beside them', () => {
	const text =
		'| n |\n| --- |\n| 1.420 |\n| 9.50 |\n| 3 |\n\n```json\n[{"n":"2,5"}]\n```\n';
	const parsed = read(text, 'a.md');
	const { blocks } = parsed.value as { blocks: Record<string, unknown>[] };
	expect(blocks[0].rows).toEqual([{ n: 1420 }, { n: '9.50' }, { n: 3 }]);
	expect(blocks[1].value).toEqual([{ n: 2.5 }]);
	expect(parsed.unread?.map((u) => u.path)).toEqual([
		['blocks', 0, 'rows', 1, 'n']
	]);
	expect(blocks[0]).not.toHaveProperty('unread');
});

it('reads each table of a CSV by it, and names a cell by its place in the file', () => {
	const text = 'Trades\nid;v;w\n1;1.420,5;a\n2;9.50;b\n3;2;c\n';
	const { value, unread } = read(text, 'a.csv');
	expect(value).toEqual({
		title: 'Trades',
		rows: [
			{ id: 1, v: 1420.5, w: 'a' },
			{ id: 2, v: '9.50', w: 'b' },
			{ id: 3, v: 2, w: 'c' }
		]
	});
	expect(unread?.[0].path).toEqual(['rows', 1, 'v']);
});

describe('a column’s own decimal separator', () => {
	const text = 'w;v\n1.420;1.420\n2.305;2.305\n';
	it('goes over the file’s locale, and works without one', () => {
		const dot = { ...DE, w: { sourceDecimalSeparator: '.' as const } };
		expect(read(text, 'a.csv', dot).value).toEqual([
			{ w: 1.42, v: 1420 },
			{ w: 2.305, v: 2305 }
		]);
		const comma = { v: { sourceDecimalSeparator: ',' as const } };
		expect(read(text, 'a.csv', comma).value).toEqual([
			{ w: '1.420', v: 1420 },
			{ w: '2.305', v: 2305 }
		]);
	});

	it('leaves dates to be worked out where no locale is stated', () => {
		const options = { day: { sourceDecimalSeparator: ',' as const } };
		expect(read('a;day\n1;15.03.2024\n', 'a.csv', options).value).toEqual([
			{ a: 1, day: '2024-03-15' }
		]);
	});
});

describe('thousands with a dot alone, with no locale stated', () => {
	const file = (...cells: string[]) =>
		`d;w\n${cells.map((c) => `x;${c}\n`).join('')}`;
	const values = (text: string) =>
		(parseResponse(text, 'a.csv').value as { w: unknown }[]).map((r) => r.w);

	it('stay text in a file of semicolons, which says so', () => {
		const text = file('1.420', '2.420');
		expect(values(text)).toEqual(['1.420', '2.420']);
		expect(fileWarnings('a.csv', readAlone('a.csv', text, {}))).toEqual([
			"a.csv: Some numbers could be thousands or decimals, and nothing in the file says which. They show as written and aren't counted in totals. Choose the file's regional format, or set the column's decimal separator: w: 1.420 (2 values)"
		]);
	});

	it('stay so beside whole numbers, and no total is given', () => {
		expect(values(file('1.420', '950', '12'))).toEqual(['1.420', '950', '12']);
		const { comments, value } = parseResponse(file('1.420', '950'), 'a.csv');
		const rows = (value as Record<string, unknown>[]).map((cells, key) => ({
			key,
			cells
		}));
		const reads = columnReads(rows, 'w', resolveOptions(comments, [0, 'w']));
		// A figure over the others would mislead.
		expect(aggregate(rows, 'w', 'sum', reads)).toBeUndefined();
	});

	it('have the same note with a comma, in any table of text', () => {
		const note = (text: string, name: string) =>
			parseResponse(text, name).unread?.map((u) => [u.text, u.count]);
		expect(note(file('6,420', '950'), 'a.csv')).toEqual([['6,420', 1]]);
		expect(note('d,w\nx,"6,420"\ny,"5,180"\n', 'a.csv')).toEqual([
			['6,420', 2]
		]);
		expect(note('| w |\n| --- |\n| 6,420 |\n| 5,180 |\n', 'a.md')).toEqual([
			['6,420', 2]
		]);
		// Settled by itself, or by a column beside it.
		expect(note(file('28,893', '10,435', '188'), 'a.csv')).toBeUndefined();
	});

	it('read as decimals where a number has other decimals, or commas separate the columns', () => {
		expect(values(file('1.420', '2.42'))).toEqual([1.42, 2.42]);
		expect(values(file('0.420', '2.420'))).toEqual([0.42, 2.42]);
		expect(values(file('1.420', '2.420').replaceAll(';', ','))).toEqual([
			1.42, 2.42
		]);
	});
});

it('reads files compared each by its own locale', () => {
	const { text } = openTogether([
		{ name: 'a.csv', text: 'id;v\n1;1.420,50\n2;3,5\n' },
		{ name: 'b.csv', text: 'id,v\n1,"1,420.50"\n2,3.75\n' },
		{ name: 'c.aui.json', text: '{}' },
		{ name: 'a.aui.json', text: '{"$":{"sourceLocale":"de-DE"}}' },
		{ name: 'b.aui.json', text: '{"$":{"sourceLocale":"en-US"}}' }
	]);
	const [a, b] = Object.values(
		parseResponse(text).value as Record<string, { v: number }[]>
	);
	expect(a.map((r) => r.v)).toEqual([1420.5, 3.5]);
	expect(b.map((r) => r.v)).toEqual([1420.5, 3.75]);
});

it('checks a column against a formula by what is read', () => {
	const { value } = read('[{"a":"1.420,50","b":"1420,5"}]', 'a.json');
	const rows = (value as Record<string, unknown>[]).map((cells, key) => ({
		key,
		cells
	}));
	const checked = checkColumns(rows, ['a', 'b'], { a: 'b' }, () => undefined);
	expect(JSON.stringify(checked.problems)).toBe('[]');
});

it('names no value a mask hides', () => {
	const { unread } = read(FILES[1][1], 'a.json');
	const shown = (options: AuiOptions) => unreadUnderMasks(unread, options);
	expect(shown({ amount: { mask: 'redact' } })).toMatchObject([
		{ text: undefined }
	]);
	expect(shown({ $: { mask: 'redact' } })).toEqual([]);
});

describe('a decimal separator set by a path', () => {
	const dot = { sourceDecimalSeparator: '.' as const };
	const under = (key: string): AuiOptions => ({ ...DE, [key]: dot });

	it('is of the column there, not of every column so named', () => {
		const text = '{"de":[{"price":"1.420"}],"us":[{"price":"1.420"}]}';
		expect(read(text, 'a.json', under('$.us[].price')).value).toEqual({
			de: [{ price: 1420 }],
			us: [{ price: '1.420' }]
		});
		expect(read(text, 'a.json', under('price')).value).toEqual(
			JSON.parse(text)
		);
	});

	it('reaches a table of several in a CSV, by title and by section', () => {
		const two =
			'Home\nk;price;a\nx;1.420;q\ny;2.305;w\n\nAway\nk;price\nx;1.420\ny;2.305\n';
		expect(
			read(two, 'a.csv', under('$.tables.Away.rows[].price')).value
		).toMatchObject({
			tables: {
				Home: { rows: [{ price: 1420 }, {}] },
				Away: { rows: [{ price: 1.42 }, {}] }
			}
		});
		const sections = '[A]\nk;price;a\nx;1.420;q\n[B]\nprice;1.420\nn;2.305\n';
		expect(read(sections, 'a.csv', under('$.B.price')).value).toEqual({
			A: [{ k: 'x', price: 1420, a: 'q' }],
			B: { price: 1.42, n: 2305 }
		});
		const statement = 'T;Header;p\nT;Data;1.420\nU;Header;p\nU;Data;1.420\n';
		expect(
			read(statement, 'a.csv', under('$.tables.U.rows[].p')).value
		).toEqual({
			tables: { T: { rows: [{ p: 1420 }] }, U: { rows: [{ p: 1.42 }] } }
		});
	});

	it('reaches a markdown file’s block, by its place and by its name', () => {
		const text =
			'Text\n\n| p |\n| --- |\n| 1.420 |\n\nMore\n\n```csv #sales\nk;p\nx;1.420\ny;2.305\n```\n';
		const values = (key: string) => {
			const { blocks } = read(text, 'a.md', under(key)).value as {
				blocks: { rows?: { p: number }[]; value?: { p: number }[] }[];
			};
			return [blocks[1].rows![0].p, blocks[3].value![0].p];
		};
		expect(values('$.blocks[1].rows[].p')).toEqual([1.42, 1420]);
		expect(values('$.blocks[3].value[].p')).toEqual([1420, 1.42]);
		expect(values('$.blocks.sales[].p')).toEqual([1420, 1.42]);
	});
});

it('a separator on one column of an XML file leaves the others as they read without it', () => {
	const xml =
		'<r><i><p>1.420,50</p><n>12</n><s>1.5</s><b>true</b></i><i><p>9,5</p><n>9</n><s>12.5</s><b>false</b></i></r>';
	const comma = { p: { sourceDecimalSeparator: ',' as const } };
	expect(read(xml, 'a.xml', comma).value).toEqual({
		r: {
			i: [
				{ p: 1420.5, n: 12, s: 1.5, b: true },
				{ p: 9.5, n: 9, s: 12.5, b: false }
			]
		}
	});
});

describe('IPv4 addresses', () => {
	const text = 'host;ip;n\nweb1;192.168.100.101;1\nweb2;192.168.1.5;2\n';
	it.each([
		['the file’s locale', DE],
		['no locale', {}]
	])('are no numbers with %s', (_, options) => {
		const { value } = read(text.replaceAll(';ip', ';server'), 'a.csv', options);
		expect(value).toEqual([
			{ host: 'web1', server: '192.168.100.101', n: 1 },
			{ host: 'web2', server: '192.168.1.5', n: 2 }
		]);
	});

	it('show as written in JSON too', () => {
		for (const ip of ['255.255.255.128', '192.168.100.101'])
			expect(formatValue('mask', ip, {}, { locale: 'en' }).text).toBe(ip);
	});
});

it('a CSV column named for an ID, a ZIP code or a phone keeps its text, plain digits stay numbers', () => {
	const text =
		'id;zip;phone;v\n1;1.234;030 123 456;1.420\n2;5.678;030 123 457;2.305\n';
	expect(read(text, 'a.csv').value).toEqual([
		{ id: 1, zip: '1.234', phone: '030 123 456', v: 1420 },
		{ id: 2, zip: '5.678', phone: '030 123 457', v: 2305 }
	]);
});
