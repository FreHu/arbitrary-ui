import { describe, expect, it } from 'vitest';
import { structureOf } from '@arbitrary-ui/core/infer/structure';
import { fill, headline, summary, valueClass } from './diagram-text';
import { firstShapes, layOut } from './structure-layout';

const format = { locale: 'en-US', timeZone: 'UTC' };
const n = (x: number) => x.toLocaleString('en-US');
const percent = new Intl.NumberFormat('en-US', { style: 'percent' });

/** Lays out `items` as the diagram does and gives the box of their fields. */
const boxOf = (items: unknown[]) => {
	const root = structureOf(items);
	return layOut(root, firstShapes(root))[0];
};
const rowOf = (items: unknown[], key: string) =>
	boxOf(items).rows.find((r) => r.key === key)!;
const said = (items: unknown[], key: string) =>
	summary(rowOf(items, key).field, key, n, format);

describe('what a box says about itself', () => {
	it('says what a box is: a list of items, a map of keys, one object or several', () => {
		const inner = (items: unknown[]) => {
			const root = structureOf(items);
			return layOut(root, firstShapes(root))[1];
		};
		expect(headline(boxOf([{ a: 1 }, { a: 2 }]), n)).toBe('2 items');
		expect(headline(inner([{ x: { a: 1 } }, { x: { a: 2 } }]), n)).toBe(
			'2 objects'
		);
		expect(headline(inner([{ x: { a: 1 } }]), n)).toBe('object');
	});
});

describe('a row summary', () => {
	it('gives a short text as it is, many as a length range', () => {
		expect(said([{ a: 'x' }, { a: 'x' }], 'a')).toBe('x');
		expect(said([{ a: 'ab' }, { a: 'abcde' }], 'a')).toBe('text, 2–5 chars');
		expect(said([{ a: 'ab' }, { a: 'cd' }], 'a')).toContain('text, 2 chars');
	});

	it('lists two or three numbers and gives more as a range', () => {
		expect(said([{ a: 5 }, { a: 1 }, { a: 5 }], 'a')).toBe('1 · 5');
		expect(said([{ a: 1 }, { a: 9 }, { a: 5 }, { a: 7 }], 'a')).toBe('1 to 9');
		expect(said([{ a: 7 }, { a: 7 }], 'a')).toBe('7');
	});

	it('writes small decimals with the places that tell them apart, not as 0', () => {
		const small = [0.0001, 0.0002, 0.0003, 0.0004].map((a) => ({ a }));
		expect(said(small, 'a')).toBe('0.0001 to 0.0004');
		expect(said([{ a: 0.00012 }, { a: 0.00013 }], 'a')).toBe(
			'0.00012 · 0.00013'
		);
		expect(said([{ a: 0 }, { a: 0.5 }, { a: 1 }, { a: 2 }], 'a')).toBe(
			'0 to 2'
		);
	});

	it('keeps integers past 2^53 apart, in a range and as a few values', () => {
		const big = [
			12345678901234567890n,
			12345678901234567891n,
			12345678901234567892n,
			12345678901234567893n
		].map((a) => ({ a }));
		expect(said(big, 'a')).toBe(
			'12,345,678,901,234,567,890 to 12,345,678,901,234,567,893'
		);
		expect(said(big.slice(0, 2), 'a')).toBe(
			'12,345,678,901,234,567,890 · 12,345,678,901,234,567,891'
		);
	});

	it('writes a number the way the preview does: an id or a year is not separated', () => {
		expect(said([{ price: 12000 }, { price: 13000 }], 'price')).toBe(
			'12,000 · 13,000'
		);
		expect(said([{ port: 8080 }, { port: 9090 }], 'port')).toBe('8080 · 9090');
	});

	it('says a lone boolean as it is, mixed ones as true or false, and a null', () => {
		expect(said([{ a: true }], 'a')).toBe('true');
		expect(said([{ a: true }, { a: false }], 'a')).toBe('true or false');
		expect(said([{ a: null }, { a: 'x' }], 'a')).toBe('x · null');
	});

	it('says how many fields a nested object has, and how many items a list', () => {
		expect(said([{ o: { x: 1, y: 2 } }], 'o')).toBe('2 fields');
		expect(said([{ l: [1, 2, 3] }], 'l')).toContain('3 items');
	});

	it('counts distinct values only where some repeat', () => {
		const names = ['a', 'b', 'c', 'd', 'e', 'f'].map((a) => ({ a }));
		expect(said(names, 'a')).not.toContain('unique');
		expect(said([...names, { a: 'a' }], 'a')).toContain('6 unique');
	});
});

describe('the class of a row', () => {
	it('colors numbers, booleans, dates and a few words, nothing else', () => {
		const cls = (items: unknown[]) => valueClass(rowOf(items, 'a').field);
		expect(cls([{ a: 1 }])).toBe('number');
		expect(cls([{ a: true }])).toBe('boolean');
		expect(cls([{ a: '2024-01-05' }, { a: '2024-02-01' }])).toBe('date');
		expect(cls([{ a: 'x' }, { a: 'y' }])).toBe('string');
		expect(cls(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((a) => ({ a })))).toBe(
			''
		);
	});
});

describe('the share of objects holding a field', () => {
	const box = boxOf([{ a: 1, b: 1 }, { a: 1 }, { a: 1 }, { a: 1 }]);
	const field = (key: string) => box.rows.find((r) => r.key === key)!.field;

	it('says nothing where every object has it', () => {
		expect(fill(field('a'), box.over, percent)).toBeUndefined();
	});

	it('gives a percentage where some lack it', () => {
		expect(fill(field('b'), box.over, percent)).toBe('25%');
	});

	it('floors a rare field at under one percent, never 0%', () => {
		const many = boxOf([
			{ a: 1, b: 1 },
			...Array.from({ length: 999 }, () => ({ a: 1 }))
		]);
		const b = many.rows.find((r) => r.key === 'b')!.field;
		expect(fill(b, many.over, percent)).toBe('<1%');
	});
});
