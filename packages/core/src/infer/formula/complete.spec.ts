import { describe, expect, it } from 'vitest';
import { completeFormula } from './complete';
import { shapeOfValues, type RecordShape } from './shapes';

const orders = [
	{
		id: 1,
		customer: { name: 'Ann', tier: 'gold' },
		placedAt: '2026-03-04T10:00:00Z',
		due: '2026-03-20',
		paid: true,
		'Unit price': 4,
		total: { amount: 12.5, currency: 'EUR' },
		tags: ['gift'],
		lines: [
			{ sku: 'A-1', qty: 2, price: 4, shipped: true },
			{ sku: 'B-2', qty: 7, price: 1.5, shipped: false }
		]
	}
];
const row = shapeOfValues(orders) as RecordShape;

/** Completes where `|` stands in the text; gives the labels offered and what's replaced. */
function at(marked: string) {
	const cursor = marked.indexOf('|');
	const text = marked.replace('|', '');
	const c = completeFormula(text, cursor, row);
	return (
		c && {
			labels: c.items.map((i) => i.label),
			replaced: text.slice(c.from, c.to),
			insert: (label: string) => c.items.find((i) => i.label === label)?.insert
		}
	);
}

describe('completeFormula', () => {
	it('guesses what each field holds, nested records and lists included', () => {
		expect(row.fields.get('placedAt')).toEqual({ kind: 'moment' });
		expect(row.fields.get('due')).toEqual({ kind: 'day' });
		expect(row.fields.get('total')).toEqual({ kind: 'money' });
		expect(row.fields.get('lines')).toMatchObject({
			kind: 'list',
			of: { kind: 'record' }
		});
	});

	it('offers the item’s fields first where a value goes, then functions and keywords', () => {
		const c = at('|')!;
		expect(c.labels.slice(0, 3)).toEqual(['id', 'customer', 'placedAt']);
		expect(c.labels).toContain('sum');
		expect(c.labels).toContain('true');
		expect(c.labels).not.toContain('row');
	});

	it('narrows to what was typed, starts before matches inside, case and accents aside', () => {
		expect(at('to|')!.labels.slice(0, 2)).toEqual(['total', 'today']);
		expect(at('to|')!.labels).toContain('customer');
		expect(at('price * PAI|')!.labels).toEqual(['paid']);
		expect(at('ÚNI|')!.labels).toEqual(['Unit price']);
	});

	it('writes a name that isn’t plain in backticks, and replaces the whole word the cursor is in', () => {
		const c = at('Uni|t * 2')!;
		expect(c.replaced).toBe('Unit');
		expect(c.insert('Unit price')).toBe('`Unit price`');
		expect(at('`Unit p|`')!.replaced).toBe('`Unit p`');
	});

	it('offers the fields a record’s values share after its brackets', () => {
		const keyed = shapeOfValues([
			{ checks: { '2.1': { score: 1 }, '2.2': { score: 0, quote: 'b' } } }
		]) as RecordShape;
		const c = completeFormula('sum(checks[].)', 13, keyed)!;
		expect(c.items.map((i) => i.label)).toEqual(
			expect.arrayContaining(['score', 'quote'])
		);
		expect(c.items.map((i) => i.label)).not.toContain('2.1');
	});

	it('offers a record’s fields after a dot', () => {
		expect(at('customer.|')!.labels).toEqual(
			expect.arrayContaining(['name', 'tier'])
		);
		expect(at('customer.ti|')!.labels).toEqual(['tier']);
	});

	it('offers the functions for the kind of value before the dot, written to be called', () => {
		const text = at('customer.name.|')!;
		expect(text.labels).toEqual(
			expect.arrayContaining(['lower', 'contains', 'length'])
		);
		expect(text.labels).not.toContain('round');
		expect(text.insert('lower')).toBe('lower()');
		expect(text.insert('contains')).toBe('contains(');
		const day = at('due.|')!.labels;
		expect(day).toEqual(expect.arrayContaining(['addMonths', 'weekday']));
		expect(day).not.toContain('lower');
		expect(at('total.|')!.labels).toEqual(
			expect.arrayContaining(['round', 'amount', 'currency'])
		);
	});

	it('after [] offers the item’s fields, the list functions, and those reading each item', () => {
		const every = at('lines[].|')!.labels;
		expect(every).toEqual(
			expect.arrayContaining(['sku', 'qty', 'sum', 'count', 'any'])
		);
		const skus = at('lines[].sku.|')!.labels;
		expect(skus).toEqual(expect.arrayContaining(['join', 'count', 'lower']));
		expect(skus).not.toContain('qty');
	});

	it('offers only the list functions after a list without [ ]', () => {
		const raw = at('lines.|')!.labels;
		expect(raw).toEqual(expect.arrayContaining(['count', 'sum', 'all']));
		expect(raw).not.toContain('sku');
		expect(raw).not.toContain('lower');
	});

	it('inside brackets offers the list item’s fields and row, and after a condition the list functions', () => {
		const inside = at('count(lines[|')!.labels;
		expect(inside.slice(0, 4)).toEqual(['sku', 'qty', 'price', 'shipped']);
		expect(inside).toContain('row');
		expect(inside).toContain('@');
		expect(at('lines[qty > row.|')!.labels).toContain('placedAt');
		expect(at('lines[].(price * q|')!.labels).toEqual(['qty']);
		expect(at('lines[shipped].|')!.labels).toContain('all');
	});

	it('offers values inside a function’s parentheses, after an operator, and in a ternary', () => {
		expect(at('sum(|')!.labels[0]).toBe('id');
		expect(at('paid ? |')!.labels[0]).toBe('id');
		expect(at('round(total, |')!.labels[0]).toBe('id');
	});

	it('takes a word written as an operator as the operator, unless a longer name starts with it', () => {
		expect(at('sum(lines[].qty) and|')).toBeUndefined();
		expect(at('paid or|')).toBeUndefined();
		const orders = shapeOfValues([{ paid: true, order: 1 }]) as RecordShape;
		const c = completeFormula('paid or', 7, orders)!;
		expect(c.items.map((i) => i.label)).toEqual(['order']);
		expect([c.from, c.to]).toEqual([5, 7]);
		expect(at('paid && |')!.labels[0]).toBe('id');
	});

	it('offers nothing inside a text, or after a finished value', () => {
		expect(at("status == 'pa|")).toBeUndefined();
		expect(at('price |')).toBeUndefined();
		expect(at('price * 2|')).toBeUndefined();
	});
});

describe('completing a value inside a text', () => {
	const valuesOf = (field: string) =>
		field === 'status'
			? new Map<unknown, number>([
					['paid', 312],
					['pending', 40],
					["won't ship", 2],
					[null, 3]
				])
			: undefined;
	const offer = (marked: string) => {
		const cursor = marked.indexOf('|');
		const text = marked.replace('|', '');
		const c = completeFormula(text, cursor, row, valuesOf);
		return (
			c && {
				labels: c.items.map((i) => i.label),
				written: (label: string) => {
					const item = c.items.find((i) => i.label === label)!;
					return text.slice(0, c.from) + item.insert + text.slice(c.to);
				}
			}
		);
	};

	it('offers the field’s values, the most frequent first, as written', () => {
		const c = offer("status == 'p|")!;
		expect(c.labels).toEqual(['paid', 'pending', "won't ship"]);
		expect(c.written('paid')).toBe("status == 'paid'");
		expect(offer("status != 'PA|")!.labels).toEqual(['paid']);
	});

	it('closes the quote, escapes one inside, and replaces a closing quote already there', () => {
		expect(offer("status == '|")!.written("won't ship")).toBe(
			"status == 'won\\'t ship'"
		);
		expect(offer("status == 'pa|'")!.written('paid')).toBe("status == 'paid'");
		expect(offer('status == "pe|')!.written('pending')).toBe(
			'status == "pending"'
		);
	});

	it('offers them in a list after in, and nothing for a text compared with no field', () => {
		expect(offer("status in ['paid', 'pe|")!.labels).toEqual(['pending']);
		expect(offer("name == 'p|")).toBeUndefined();
		expect(offer("'p|")).toBeUndefined();
	});
});
