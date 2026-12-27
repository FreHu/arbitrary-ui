/**
 * Decimals written with more digits than a double holds: the number stays a number, its written digits
 * kept beside it, for what shows, totals and writes it out.
 */
import { describe, expect, it } from 'vitest';
import { parseDelimited } from '../formats/csv';
import { parseJson, stringify } from '../json';
import type { Row } from '../shape';
import { aggregate } from '../table';
import { formatValue } from '../values';
import { parseResponse } from '../wire';
import type { AuiOptions } from '../aui';
import { cols } from '../infer-testing';
import { readAsShown, shownTable } from '../shown-table';
import {
	copyKeepingWritten,
	keepWritten,
	losesDigits,
	writtenAt
} from './written-digits';

const LONG = '0.123456789012345678';

describe('which numbers lose digits', () => {
	it('a decimal past a double’s digits does; the same decimal spelled otherwise doesn’t', () => {
		expect(losesDigits(LONG, Number(LONG))).toBe(true);
		expect(losesDigits('1.10', 1.1)).toBe(false);
		expect(losesDigits('0.1234567890123456', 0.1234567890123456)).toBe(false);
		expect(losesDigits('12345678.123456789', 12345678.123456789)).toBe(true);
	});
});

describe('each reader keeps the digits beside the number', () => {
	it('JSON, at any depth, a list’s item too', () => {
		const doc = parseJson(
			`{"a": ${LONG}, "b": 1.10, "list": [1, ${LONG}]}`
		) as { a: number; list: number[] };
		expect(typeof doc.a).toBe('number');
		expect(writtenAt(doc, 'a')).toBe(LONG);
		expect(writtenAt(doc, 'b')).toBeUndefined();
		expect(writtenAt(doc.list, 1)).toBe(LONG);
	});

	it('YAML', () => {
		const doc = parseResponse(
			`items:\n  - price: ${LONG}\n    plain: 1.5\n`,
			'a.yaml'
		).value as { items: Record<string, number>[] };
		expect(writtenAt(doc.items[0], 'price')).toBe(LONG);
		expect(writtenAt(doc.items[0], 'plain')).toBeUndefined();
	});

	it('CSV', () => {
		const { rows } = parseDelimited(`a,b\n${LONG},1\n0.5,2\n`);
		expect(rows[0].a).toBe(Number(LONG));
		expect(writtenAt(rows[0], 'a')).toBe(LONG);
		expect(writtenAt(rows[1], 'a')).toBeUndefined();
	});
});

describe('what shows, totals and writes them uses the digits written', () => {
	const doc = parseJson(
		`[{"amount": ${LONG}}, {"amount": 0.000000000000000002}, {"amount": 1}]`
	) as Record<string, number>[];

	it('a cell’s tooltip, and its text with as many decimals as an option asks', () => {
		const plain = formatValue('amount', doc[0].amount, doc[0]);
		// An amount keeps its own decimals, up to 12.
		expect(plain.text).toBe('0.123456789012');
		expect(plain.title).toBe(LONG);
		const fromOptions = formatValue(
			'amount',
			doc[0].amount,
			doc[0],
			{},
			{
				decimals: 18
			}
		);
		expect(fromOptions.text).toBe(LONG);
	});

	it('the column’s total, digit for digit', () => {
		const rows: Row[] = doc.map((cells, key) => ({ key, cells }));
		expect(aggregate(rows, 'amount', 'sum', {})).toBe('1.12345678901234568');
	});

	it('writing the document out', () => {
		expect(stringify(doc)).toBe(
			`[{"amount":${LONG}},{"amount":2e-18},{"amount":1}]`
		);
	});
});

describe('a table whose rows are copied keeps the digits', () => {
	/** Lists the written digits of `column` in each row of the table `text` shows under `options`. */
	const shownDigits = (
		text: string,
		column: string,
		options: AuiOptions = {}
	) => {
		const { doc, optionsAt } = readAsShown(
			parseResponse(text, 'x.json').value,
			options
		);
		const table = shownTable(doc, undefined, undefined, [], optionsAt);
		return table?.rows.map((r) => writtenAt(r.cells, column));
	};
	const rows = `[{"amount":${LONG},"customer":{"debt":${LONG}},"lines":[{"q":${LONG}},{"q":2}]},{"amount":1,"customer":{"debt":2},"lines":[]}]`;

	it('with an added column, a formula, a field pulled up from nesting', () => {
		const columns = cols('...', 'customer.debt');
		expect(shownDigits(rows, 'amount', { $: { columns } })).toEqual([
			LONG,
			undefined
		]);
		expect(shownDigits(rows, 'customer.debt', { $: { columns } })).toEqual([
			LONG,
			undefined
		]);
		expect(
			shownDigits(rows, 'amount', { $: { compute: { two: 'amount * 2' } } })
		).toEqual([LONG, undefined]);
	});

	it("a list's field pulled up joins its items as written", () => {
		const { doc, optionsAt } = readAsShown(
			parseResponse(rows, 'x.json').value,
			{
				$: { columns: cols('...', 'lines[].q') }
			}
		);
		const table = shownTable(doc, undefined, undefined, [], optionsAt)!;
		expect(table.rows[0].cells['lines[].q']).toBe(`${LONG}, 2`);
	});

	it("objects keyed by name, and .NET's $id and $ref", () => {
		const keyed = `{"a":{"amount":${LONG}},"b":{"amount":1},"c":{"amount":2}}`;
		expect(shownDigits(keyed, 'amount')).toEqual([LONG, undefined, undefined]);
		const refs = `[{"$id":"1","amount":${LONG}},{"$id":"2","amount":3}]`;
		expect(shownDigits(refs, 'amount')).toEqual([LONG, undefined]);
	});
});

describe('a copy of an object', () => {
	it('keeps the digits of the numbers it keeps, not of those it changes', () => {
		const doc = parseJson(`{"a":${LONG},"b":${LONG},"list":[${LONG}]}`) as {
			list: number[];
		};
		const copy = { ...doc, b: 2 };
		keepWritten(doc, copy);
		expect(writtenAt(copy, 'a')).toBe(LONG);
		expect(writtenAt(copy, 'b')).toBeUndefined();
		expect(writtenAt(copyKeepingWritten(doc.list), 0)).toBe(LONG);
	});
});
