import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import { describe, expect, it } from 'vitest';
import {
	fieldsAlwaysDiffering,
	flaggedCount,
	pivotDiffs,
	segmentsOf,
	signedChange
} from './comparison';

const [DEV, STAGING, PROD] = ['dev', 'staging', 'prod'].map(columnKey);
const row = (key: string, cells: Record<string, unknown>): Row => ({
	key,
	cells
});

describe('pivotDiffs', () => {
	it('a translation pivot flags the languages lacking a key', () => {
		const diffs = pivotDiffs(
			[
				row('hello', { dev: 'Hi', staging: 'Ahoj' }),
				row('bye', {
					dev: 'Bye',
					staging: 'Čau',
					prod: 'x'
				})
			],
			[DEV, STAGING, PROD],
			'missing'
		);
		expect([...diffs.get('hello')!]).toEqual(['prod']);
		expect(diffs.get('bye')!.size).toBe(0);
		expect(flaggedCount(diffs)).toBe(1);
	});

	it('an environments pivot flags the value that disagrees with the rest', () => {
		const diffs = pivotDiffs(
			[
				row('timeout', {
					dev: 30,
					staging: 30,
					prod: 60
				}),
				row('retries', {
					dev: 3,
					staging: 3,
					prod: 3
				})
			],
			[DEV, STAGING, PROD],
			'differs'
		);
		expect([...diffs.get('timeout')!]).toEqual(['prod']);
		expect(flaggedCount(diffs)).toBe(1);
	});
});

describe('signedChange', () => {
	const format = (n: number) => `€${n.toFixed(2)}`;
	it('says how far a number moved, with its sign', () => {
		expect(signedChange(10, 12.5, format)).toEqual({
			text: '+€2.50',
			up: true
		});
		expect(signedChange(10, 7, format)).toEqual({ text: '−€3.00', up: false });
	});
	it('says nothing when it did not move or is not a number', () => {
		expect(signedChange(5, 5, format)).toBeUndefined();
		expect(signedChange('5', 6, format)).toBeUndefined();
	});
});

describe('fieldsAlwaysDiffering', () => {
	const stamps = ['2024-01-01T10:00:00Z', '2024-02-02T11:00:00Z'] as const;
	const places = ['a', 'b', 'c'].map(() => ({
		field: 'synced',
		differs: true,
		values: stamps
	}));

	it('lists a field that differs everywhere and looks like a moment', () => {
		const found = fieldsAlwaysDiffering(places, { fieldRule: () => undefined });
		expect(found.map((f) => f.field)).toEqual(['synced']);
	});

	it('leaves out a field that already has a rule', () => {
		expect(fieldsAlwaysDiffering(places, { fieldRule: () => false })).toEqual(
			[]
		);
	});
});

describe('segmentsOf', () => {
	it('gives the line its segments entry', () => {
		expect(segmentsOf(new Map([['a.b', ['a', 'b']]]), 'a.b')).toEqual([
			'a',
			'b'
		]);
	});

	it('falls back to the key alone, without segments or without an entry', () => {
		expect(segmentsOf(undefined, 'x')).toEqual(['x']);
		expect(segmentsOf(new Map(), 'x')).toEqual(['x']);
	});
});
