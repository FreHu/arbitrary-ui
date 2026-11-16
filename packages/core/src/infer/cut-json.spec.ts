import { describe, expect, it } from 'vitest';
import { repairCutJson } from './cut-json';

const facts = [
	{
		at: '2026-10-20T15:54:21Z',
		by: 'customer',
		fact: 'The customer requests printed instructions.',
		quote: '2 db jade stone',
		n: 12.5,
		ok: true
	},
	{
		at: '2026-10-21',
		by: 'operator',
		tags: ['a', 'b']
	}
];
const full = JSON.stringify(facts);
const cutAfter = (piece: string) =>
	full.slice(0, full.indexOf(piece) + piece.length);

describe('JSON cut short', () => {
	it('keeps a string cut partway, and says it was cut there', () => {
		expect(repairCutJson(cutAfter('"quote":"2 db ja'))).toEqual({
			value: [
				{
					at: facts[0].at,
					by: facts[0].by,
					fact: facts[0].fact,
					quote: '2 db ja'
				}
			],
			cutAt: [0, 'quote']
		});
	});

	it('marks a number at the end as cut: 12.5 may have stopped at 1', () => {
		expect(repairCutJson(cutAfter('"n":1'))?.cutAt).toEqual([0, 'n']);
	});

	it('drops a key whose value never came, and marks nothing', () => {
		const r = repairCutJson(cutAfter('"tags"'));
		expect(r?.value).toEqual([facts[0], { at: '2026-10-21', by: 'operator' }]);
		expect(r?.cutAt).toBeUndefined();
	});

	it('closes after a comma or a finished value without marking any', () => {
		expect(repairCutJson(cutAfter('"ok":true},'))).toEqual({
			value: [facts[0]]
		});
		expect(repairCutJson(cutAfter('"by":"customer"'))?.cutAt).toBeUndefined();
	});

	it('marks a string inside a list by its index', () => {
		expect(repairCutJson(cutAfter('"tags":["a","'))?.cutAt).toEqual([
			1,
			'tags',
			1
		]);
	});

	it('drops the ellipsis a tool put where it cut', () => {
		expect(repairCutJson(`${cutAfter('"quote":"2 db ja')}…`)?.cutAt).toEqual([
			0,
			'quote'
		]);
		expect(
			repairCutJson(`${cutAfter('"quote":"2 db ja')}...`)?.value
		).toBeDefined();
	});

	it('leaves whole JSON, JSON broken before its end, and text that only starts like JSON', () => {
		expect(repairCutJson(full)).toBeUndefined();
		expect(
			repairCutJson(full.replace('"by":', '"by" ').slice(0, 120))
		).toBeUndefined();
		expect(
			repairCutJson('[note] the meeting moved to Thursday, see the calendar')
		).toBeUndefined();
		expect(repairCutJson('{"short":"x')).toBeUndefined();
	});
});
