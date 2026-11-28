import { describe, expect, it } from 'vitest';
import {
	alwaysDiffering,
	compareSuggestions,
	roundUp,
	rulesIn
} from './compare-suggest';

describe('compareSuggestions', () => {
	it('offers letter case for texts that differ in case, with how many it lets pass', () => {
		expect(
			compareSuggestions([
				['Shipped', 'SHIPPED'],
				['Paid', 'Refunded']
			])
		).toEqual([
			{ rule: { ignoreCase: true }, passes: 1 },
			{ rule: false, passes: 2 }
		]);
	});

	it('offers nothing a rule in force already does, and no rule that lets nothing pass', () => {
		expect(
			compareSuggestions([[' Shipped', 'shipped']], { ignoreCase: true })
		).toEqual([
			{ rule: { trim: true }, passes: 1 },
			{ rule: false, passes: 1 }
		]);
	});

	it('sizes a tolerance to the pair pointed at, as a round step and as a share', () => {
		expect(compareSuggestions([[10, 10.004]], {}, [10, 10.004])).toEqual([
			{ rule: { tolerance: 0.005 }, passes: 1 },
			{ rule: { tolerance: '0.05%' }, passes: 1 },
			{ rule: false, passes: 1 }
		]);
	});

	it('sizes it to the middle difference of a column, so one outlier stays a difference', () => {
		const pairs = [
			[100, 101],
			[200, 201],
			[300, 900]
		] as const;
		expect(compareSuggestions(pairs)[0]).toEqual({
			rule: { tolerance: 1 },
			passes: 2
		});
	});

	it('offers the order for lists that hold the same items', () => {
		expect(
			compareSuggestions([
				[
					['a', 'b'],
					['b', 'a']
				]
			])[0]
		).toEqual({
			rule: { unordered: true },
			passes: 1
		});
	});
});

describe('roundUp', () => {
	it('rounds up to 1, 2 or 5 times a power of ten', () => {
		expect([0.004, 0.005, 0.03, 0.11, 7, 10].map(roundUp)).toEqual([
			0.005, 0.005, 0.05, 0.2, 10, 10
		]);
	});
});

describe('rulesIn', () => {
	it('lists each rule of a compare option as its own choice', () => {
		expect(rulesIn({ ignoreCase: true, tolerance: '1%' })).toEqual([
			{ ignoreCase: true },
			{ tolerance: '1%' }
		]);
		expect(rulesIn(false)).toEqual([false]);
		expect(rulesIn(undefined)).toEqual([]);
	});
});

describe('alwaysDiffering', () => {
	const at = (
		field: string,
		differs: boolean,
		values: readonly [unknown, unknown] = ['x', 'y']
	) => ({ field, differs, values });

	it('finds a field holding a different moment or token in every item, three items or more', () => {
		const moment = (h: number) => `2026-11-10T0${h}:00:00Z`;
		expect(
			alwaysDiffering([
				at('syncedAt', true, [moment(1), moment(2)]),
				at('etag', true, ['a1b2c3d4', 'e5f6a7b8']),
				at('syncedAt', true, [moment(3), moment(4)]),
				at('etag', true, ['c9d0e1f2', 'a3b4c5d6']),
				at('syncedAt', true, [moment(5), moment(6)]),
				at('etag', true, ['f7a8b9c0', 'd1e2f3a4'])
			])
		).toEqual([
			{ field: 'syncedAt', why: 'times' },
			{ field: 'etag', why: 'ids' }
		]);
		expect(
			alwaysDiffering([
				at('syncedAt', true, [moment(1), moment(2)]),
				at('syncedAt', true, [moment(3), moment(4)])
			])
		).toEqual([]);
	});

	it('a price that changed in every item is the change to see, and so is a date alone', () => {
		expect(
			alwaysDiffering([
				at('price', true, [10, 11]),
				at('price', true, [20, 21]),
				at('price', true, [30, 31]),
				at('delivery', true, ['2026-11-12', '2026-11-14']),
				at('delivery', true, ['2026-11-13', '2026-11-15']),
				at('delivery', true, ['2026-11-14', '2026-11-16']),
				at('status', true, ['paid', 'sent']),
				at('status', true, ['paid', 'sent']),
				at('status', true, ['paid', 'sent'])
			])
		).toEqual([]);
	});

	it('finds one that differs once where its name says it changes with every call', () => {
		expect(
			alwaysDiffering([
				at('requestId', true),
				at('timestamp', true),
				at('status', true),
				at('trace_id', false)
			])
		).toEqual([
			{ field: 'requestId', why: 'everyCall' },
			{ field: 'timestamp', why: 'everyCall' }
		]);
	});

	it('names the tokens where both hold: a request id in each of three items', () => {
		expect(
			alwaysDiffering([
				at('requestId', true, ['req_1a', 'req_2b']),
				at('requestId', true, ['req_3c', 'req_4d']),
				at('requestId', true, ['req_5e', 'req_6f'])
			])
		).toEqual([{ field: 'requestId', why: 'ids' }]);
	});

	it('takes no field named for a transaction as changing with every call: it may be another record', () => {
		expect(alwaysDiffering([at('transactionId', true)])).toEqual([]);
	});
});
