import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import { describe, expect, it } from 'vitest';
import { flaggedCount, pivotDiffs, signedChange } from './comparison';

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
