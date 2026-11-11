import { describe, expect, it } from 'vitest';
import {
	searchValues,
	ValueList,
	valueMatcher,
	ValueScan,
	type ValueHit
} from './value-search';

const doc = {
	customer: { name: 'Žofie Nováková', city: 'Brno', street: 'Hauptstraße 5' },
	orders: [
		{ id: 'ORD-1', total: 120, paid: true, tags: ['rush', 'gift'] },
		{ id: 'ORD-2', total: 1120, note: null }
	]
};

const paths = (hits: ValueHit[]) => hits.map((h) => h.path);
/** Each hit's text with its matches in brackets. */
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

	it('needs every word in the same value, in any order', () => {
		expect(paths(searchValues(doc, { text: 'novakova zofie' }).hits)).toEqual([
			['customer', 'name']
		]);
		expect(searchValues(doc, { text: 'zofie brno' }).total).toBe(0);
	});

	it('marks a match that folding made longer over the whole letter it came from', () => {
		const { hits } = searchValues(doc, { text: 'strasse' });
		expect(marked(hits)).toEqual(['Haupt[straße] 5']);
		expect(marked(searchValues(['banana'], { text: 'an na' }).hits)).toEqual([
			'b[anana]'
		]);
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

	it('refuses a pattern that is no regular expression, and has nothing to look for in an empty one', () => {
		expect(() => valueMatcher({ text: '(', regex: true })).toThrow(SyntaxError);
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
		expect(scan.take().map((h) => h.path)).toEqual([[0, 'name']]);
		while (!scan.step(() => false));
		expect(scan.total).toBe(100);
		expect(scan.take()).toHaveLength(4);
		expect(scan.take()).toEqual([]);
		// The list stays for the next search, collected once.
		const again = new ValueScan(list, valueMatcher({ text: '99999' })!);
		expect(again.step()).toBe(true);
		expect(again.hits[0].path).toEqual([99_999, 'id']);
	});
});
