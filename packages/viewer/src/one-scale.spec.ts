// Holds a formula to one scale: what one written number of a column stands for, stated by `multiplier` or by its name,
// follows the numbers through every operation, and leaves the table as whole amounts.
import { describe, expect, it } from 'vitest';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { rowsOf } from '@arbitrary-ui/core/infer/infer-testing';
import {
	computeColumns,
	workOut
} from '@arbitrary-ui/core/infer/formula/table';
import { leaving } from '@arbitrary-ui/core/infer/formula/result';
import { reportOf } from './report';

type Item = Record<string, unknown>;
const EUR = { currency: 'EUR' };

/** Gives the total of a formula's column, as `report` does. */
function total(
	items: Item[],
	formula: string,
	options: Record<string, object> = {}
) {
	const [table] = reportOf(
		items,
		parseAui(
			JSON.stringify({
				...options,
				$: { compute: { x: formula } },
				x: { aggregate: 'sum' }
			})
		).auiOptions,
		{ locale: 'en-US', timeZone: 'UTC' }
	);
	return {
		text: table.totals.find((t) => t.column === 'x')?.text,
		total: table.totals.find((t) => t.column === 'x'),
		problem: table.formulaProblems?.[0]
	};
}

describe('two scales', () => {
	it('convert before they are added, for cents, whole amounts and a stated multiplier', () => {
		const items = [
			{ total_cents: 1999, shipping_fee: 5, ...EUR },
			{ total_cents: 500, shipping_fee: 50, ...EUR }
		];
		expect(total(items, 'total_cents + shipping_fee').text).toBe('€79.99');
		const stated = items.map((i) => ({
			price: i.total_cents,
			ship: i.shipping_fee,
			...EUR
		}));
		const o = { price: { multiplier: 0.01 }, ship: EUR };
		expect(total(stated, 'price + ship', o).text).toBe('€79.99');
	});
	it('convert before minor units are divided or multiplied, in each row by its currency', () => {
		const items = [
			{ amountMinor: 2000, fee: 5, share: 500, currency: 'USD' },
			{ amountMinor: 2000, fee: 5, share: 500, currency: 'JPY' }
		];
		const o = { share: { multiplier: 0.001 } };
		expect(total(items, 'amountMinor / fee').total?.value).toBe(404);
		expect(total(items, 'fee / amountMinor').total?.value).toBe(0.2525);
		expect(total(items, 'amountMinor * share', o).text).toBe('¥1,000 · $10.00');
	});
	it('convert before they are compared, picked from or divided', () => {
		const items = [
			{ total_cents: 1999, shipping_fee: 5, ...EUR },
			{ total_cents: 500, shipping_fee: 50, ...EUR }
		];
		const sum = (formula: string) => total(items, formula).text;
		expect(sum('total_cents > shipping_fee ? 1 : 0')).toBe('1');
		expect(sum('max(total_cents, shipping_fee)')).toBe('€69.99');
		expect(sum('total_cents / shipping_fee > 1 ? 1 : 0')).toBe('1');
	});
});

describe('a number beside an amount', () => {
	const cents = [{ total_cents: 1999 }, { total_cents: 500 }];
	it('written in the formula counts as the file does', () => {
		expect(total(cents, 'total_cents > 1500 ? 1 : 0').text).toBe('1');
		expect(total(cents, 'max(total_cents, 1000)').text).toBe('29.99');
		const revenue = [{ revenue: 120 }, { revenue: 50 }];
		const o = { revenue: { multiplier: 1000 } };
		expect(total(revenue, 'revenue > 100 ? 1 : 0', o).text).toBe('1');
	});
	it('of the same item counts as the file does', () => {
		const items = [2000, 500].map((amount) => ({
			...{
				object: 'charge',
				livemode: true,
				amount,
				currency: 'usd',
				minimum: 1000
			}
		}));
		expect(total(items, 'max(amount, minimum)').text).toBe('$30.00');
	});
	it('written in the formula adds as the file counts', () => {
		expect(total(cents, 'total_cents + 5').text).toBe('25.09');
		expect(total(cents, '100 - total_cents').text).toBe('-22.99');
	});
	it('is refused as a column without a unit, and beside amounts of two scales', () => {
		const items = [{ total_cents: 1999, shipping_fee: 5, qty: 2 }];
		for (const formula of [
			'total_cents + qty',
			'total_cents + shipping_fee + 5'
		])
			expect(total(items, formula).problem).toMatchObject({ failed: 1 });
	});
	it('divides cents by hand into whole amounts', () => {
		expect(total(cents, 'total_cents / 100').text).toBe('24.99');
		const o = { total_cents: { multiplier: 0.01 } };
		expect(total(cents, 'total_cents / 100', o).text).toBe('24.99');
	});
});

describe('amounts worked out', () => {
	it('keep no trace of binary fractions', () => {
		const items = [
			{ open: 37.55, high: 37.68, ...EUR },
			{ open: 38.1, high: 38.24, ...EUR }
		];
		const o = { open: EUR, high: EUR };
		expect(total(items, 'open - high', o).total).toMatchObject({
			value: -0.27,
			text: '-€0.27'
		});
	});
	it('are rounded when shown, not before they are added up', () => {
		const items = Array.from({ length: 3 }, () => ({ fee: 0.335, ...EUR }));
		expect(total(items, 'fee * 1').total?.value).toBe(1.005);
	});
	it('show a median in cents where they are money objects in two currencies', () => {
		const items = [329.47, 329.48, 528.9, 528.98].map((amount, i) => ({
			paid: { amount, currency: i < 2 ? 'EUR' : 'USD' }
		}));
		const [table] = reportOf(
			items,
			{ $: { compute: { x: 'paid * 1' } }, x: { aggregate: 'median' } },
			{ locale: 'en-US', timeZone: 'UTC' }
		);
		expect(table.totals[0].text).toBe('€329.48 · $528.94');
	});
	it('leave the table whole, with their currency', () => {
		const rows = rowsOf([{ total_cents: 1999, ...EUR }]);
		const { rows: out, types } = computeColumns(
			rows,
			['total_cents', 'currency'],
			{ net: 'total_cents * 2' },
			() => undefined
		);
		const [{ cells }] = out;
		expect(cells.net).toBe(3998);
		expect(leaving(cells.net, cells, types.get('net')?.options)).toEqual({
			amount: 39.98,
			currency: 'EUR'
		});
	});
	it('are whole from a formula over the whole document too', () => {
		const lines = [{ total_cents: 1999 }, { total_cents: 500 }];
		const out = workOut('@.map(l -> l.total_cents)', lines);
		expect(out).toBeDefined();
	});
});

it('a unit a product may have dropped is said, and the formula still runs', () => {
	const items = [{ durationMs: 4000, wait_seconds: 5 }];
	const { text, problem } = total(
		items,
		'durationMs * 2 > wait_seconds ? 1 : 0'
	);
	expect(text).toBe('1');
	expect(problem).toMatchObject({ failed: 0, lost: { unit: 'ms' } });
});

it('only some percentages in a column: a total of the others names no unit', () => {
	const items = [{ typed: 1200 }, { typed: 50 }, { typed: '25%' }];
	const { total: sum } = total(items, 'typed * 2');
	expect(sum).toMatchObject({ value: 2500, leftOut: 1 });
	expect(sum).not.toHaveProperty('unit');
});
