import { describe, expect, it } from 'vitest';
import { formatValue } from '../values';
import type { FieldOptions } from '../aui';
import { readTypedQuantity } from './typed-quantity';

const format = { locale: 'en-US', timeZone: 'UTC' };
const read = (
	typed: string,
	key: string,
	value: number,
	options?: FieldOptions,
	parent?: unknown
) => readTypedQuantity(typed, { key, value, options, parent, format });

describe('a number typed with the unit it shows with', () => {
	it.each([
		['5 s', 'timeout_ms', 3000, 5000],
		['1.5s', 'timeout_ms', 3000, 1500],
		['1 h 30 min', 'timeout_ms', 3000, 5_400_000],
		['250 ms', 'timeout_seconds', 3, 0.25],
		['90%', 'cpu_percent', 80, 90],
		['90 %', 'cpu_percent', 80, 90],
		['2 MB', 'size_bytes', 1_048_576, 2_000_000],
		['12.5 KB', 'size_bytes', 1_048_576, 12_500]
	])('%s over %s of %d is %d', (typed, key, was, now) => {
		expect(read(typed, key, was)).toBe(now);
	});

	it('is a fraction where the file holds one', () => {
		const options: FieldOptions = { format: 'percent', sourceUnit: 'fraction' };
		expect(formatValue('share', 0.2, undefined, format, options).text).toBe(
			'20%'
		);
		expect(read('35%', 'share', 0.2, options)).toBe(0.35);
	});

	it('is the amount beside its currency, on the scale it is written on', () => {
		expect(read('€1,300', 'total', 1249.5, { currency: 'EUR' })).toBe(1300);
		expect(
			read('$1,300', 'total', 1249.5, { currency: 'EUR' })
		).toBeUndefined();
	});

	it.each([
		['5 kg', 'timeout_ms', 3000],
		['soon', 'timeout_ms', 3000],
		['5 s or so', 'timeout_ms', 3000],
		['80 80', 'cpu_percent', 80],
		['90%', 'count', 80],
		['5 s', 'port', 8080]
	])('%s over %s is no such number', (typed, key, was) => {
		expect(read(typed, key, was)).toBeUndefined();
	});
});

it('keeps every digit typed with a unit', () => {
	expect(read('9007199254740993 ms', 'wait_ms', 5)).toBe('9007199254740993');
	expect(read('1234567890123456789 B', 'size_bytes', 5000)).toBe(
		'1234567890123456789'
	);
	expect(read('1.234567890123456789 kB', 'size_bytes', 5000)).toBe(
		'1234.567890123456789'
	);
});
