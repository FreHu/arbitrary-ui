// Holds amounts written with their currency (`$9.50`, `10.00 €`) to what a person expects of money wherever a column
// is counted: hand-worked totals, filters, groups, conversions and comparisons, the same in every kind of file.
import { describe, expect, it } from 'vitest';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import {
	formatValue,
	type FormatOptions
} from '@arbitrary-ui/core/infer/values';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { withComments } from '@arbitrary-ui/core/input/sidecar-options';
import { reportOf } from './report';

const FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };

/** Reports the first table of a file under `options`, as the page shows it. */
function report(text: string, options: object, name = 'a.csv') {
	const { value, comments } = parseResponse(text, name);
	const { auiOptions, errors } = parseAui(JSON.stringify(options));
	expect(errors).toEqual([]);
	return reportOf(
		value,
		auiOptions,
		FORMAT,
		withComments(comments, undefined)
	)[0];
}
const totalOf = (text: string, options: object, name?: string) =>
	report(text, options, name).totals.map((t) => t.text);

/** Holds what a bank or a shop writes: signs, a refund, one amount of a thousand and up. */
const SPENDING = `Date,Description,Amount
2026-01-03,Rent,"$1,250.00"
2026-01-05,Coffee,$9.50
2026-01-09,Laptop,"$1,999.00"
2026-01-15,Refund,-$20.00
2026-01-22,Train,$110.00
`;

describe('a column of dollars', () => {
	it('adds up, and says how it is money', () => {
		const table = report(SPENDING, { Amount: { aggregate: 'sum' } });
		expect(table.columns.at(-1)).toMatchObject({
			name: 'Amount',
			kind: 'money'
		});
		expect(table.totals).toMatchObject([{ value: 3348.5, text: '$3,348.50' }]);
	});

	it('is filtered by its amounts: from 100 up, three of five', () => {
		const from = (min: number) =>
			report(SPENDING, { Amount: { filter: { min } } }).shown;
		expect([from(100), from(110.01), from(-20)]).toEqual([3, 2, 5]);
	});

	it.each([
		['min', '-$20.00'],
		['max', '$1,999.00'],
		['median', '$110.00'],
		['avg', '$669.70']
	])('has its %s', (aggregate, text) => {
		expect(totalOf(SPENDING, { Amount: { aggregate } })).toEqual([text]);
	});

	it('shows as its file writes it, in the reader’s language only where an option asks', () => {
		const text = (v: string, options = {}) =>
			formatValue('Amount', v, {}, { locale: 'cs' }, options).text.replace(
				/\s/g,
				' '
			);
		for (const v of ['$1,250.00', '10.00 €', '$59', '+$4.24', '($500.00)'])
			expect(text(v)).toBe(v);
		expect(text('$1,250.00', { decimals: 1 })).toBe('1 250,0 $');
	});
});

describe('which currency it is', () => {
	const dollars = (more: string, head = '') =>
		`id,Amount${head}\n1,$9.50${more}\n2,$1.00${more}\n`;
	it.each([
		['nothing says which dollar', dollars(''), {}, '$10.50'],
		['a column beside it says', dollars(',CAD', ',currency'), {}, 'CA$10.50'],
		['the option says', dollars(''), { currency: 'AUD' }, 'A$10.50'],
		// No dollar is a euro: the cell is right.
		[
			'a column beside it can’t mean it',
			dollars(',EUR', ',currency'),
			{},
			'$10.50'
		]
	])('%s', (_, text, options, total) => {
		expect(totalOf(text, { Amount: { aggregate: 'sum', ...options } })).toEqual(
			[total]
		);
	});

	it('adds nothing up across currencies, in totals and in groups', () => {
		const mixed = `team,Amount\na,$9.50\na,€3.00\nb,$1.00\nb,$2.00\nb,free\n`;
		const table = report(mixed, {
			$: { groupBy: 'team', chart: 'bar', measure: 'Amount' },
			Amount: { aggregate: 'sum' }
		});
		expect(table.totals).toMatchObject([
			{ value: { $: 12.5, EUR: 3 }, text: '$12.50 · €3.00', leftOut: 1 }
		]);
		expect(
			Object.fromEntries(
				table.groups!.list.map((g) => [g.label, g.measure.text])
			)
		).toEqual({ a: '$9.50 · €3.00', b: '$3.00' });
	});

	it('is asked for before a conversion', () => {
		const convert = { to: 'EUR', rates: { USD: 0.5 } };
		const text = dollars('');
		const asked = report(text, { Amount: { aggregate: 'sum', convert } });
		expect(asked.totals).toEqual([]);
		expect(asked.warnings?.join()).toContain(
			'$ is the sign of several currencies'
		);
		const told = report(text, {
			Amount: { aggregate: 'sum', currency: 'USD', convert }
		});
		expect(told.totals).toMatchObject([
			{ column: 'Amount_EUR', text: '€5.25' }
		]);
		expect(told.warnings).toBeUndefined();
	});
});

describe('what its marks are', () => {
	const sum = { Amount: { aggregate: 'sum' } };
	it('is told by its own cells, never by another column', () => {
		expect(totalOf('id,Amount\n1,"$1,120"\n2,$9.50\n', sum)).toEqual([
			'$1,129.50'
		]);
		expect(
			totalOf('Rate,Amount\n"2,400.50","$1,120"\n7,"$3,300"\n', sum)
		).toEqual(['—']);
		const items = [{ Amount: '$1,120' }, { Amount: '$950' }].map((r, id) => ({
			id,
			...r
		}));
		expect(totalOf(JSON.stringify(items), sum, 'a.json')).toEqual([
			'$2,070.00'
		]);
	});

	it('is told by the file’s locale, which says nothing of the sign', () => {
		const text = 'id;Amount\n1;9,50 €\n2;1.120 €\n3;1,234.50 €\n4;2,00 €\n';
		const german = { $: { sourceLocale: 'de-DE' }, ...sum };
		const { auiOptions } = parseAui(JSON.stringify(german));
		const { value, comments, unread } = parseResponse(text, 'a.csv', {
			sourceLocale: 'de-DE'
		});
		const [table] = reportOf(
			value,
			auiOptions,
			FORMAT,
			withComments(comments, undefined)
		);
		// 9.50 + 1120 + 2; the English one stays out, and is named.
		expect(table.totals).toMatchObject([{ value: 1131.5, leftOut: 1 }]);
		expect(unread).toMatchObject([{ text: '1,234.50 €', count: 1 }]);
	});
});

it('an amount beside its currency is no cents, whatever the column is called', () => {
	const total = (cells: unknown[]) =>
		totalOf(
			JSON.stringify(cells.map((c, id) => ({ id, total_cents: c }))),
			{ total_cents: { aggregate: 'sum' } },
			'a.json'
		);
	expect(total(['$9.50', '$1.00'])).toEqual(['$10.50']);
	// 1999 cents name no currency, so they aren't added to the dollars.
	expect(total([1999, '$5.00'])).toEqual(['$5.00 · 19.99']);
});
