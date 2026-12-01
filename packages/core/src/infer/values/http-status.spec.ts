import { describe, expect, it } from 'vitest';
import { httpStatusOf } from './http-status';
import { keyWords } from '../keys';
import { aggregatesFor, columnKind } from '../table';
import { formatValue } from '../values';

const status = (key: string, n: number) => httpStatusOf(keyWords(key), n);

describe('HTTP status codes', () => {
	it('are read under a key that names a status, or a code after status, response or http', () => {
		for (const key of [
			'status',
			'statusCode',
			'http_status',
			'response_code',
			'httpCode'
		])
			expect(status(key, 404), key).toBeDefined();
		for (const key of ['code', 'area_code', 'error_code', 'zipCode'])
			expect(status(key, 404), key).toBeUndefined();
	});

	it('are whole numbers from 100 to 599', () => {
		expect([99, 600, 200.5].map((n) => status('status', n))).toEqual([
			undefined,
			undefined,
			undefined
		]);
	});

	it('read in their class’s tone, with the reason phrase', () => {
		expect(status('status', 200)).toEqual({ tone: 'good', phrase: 'OK' });
		expect(status('status', 301)?.tone).toBe('neutral');
		expect(status('status', 404)).toEqual({
			tone: 'warn',
			phrase: 'Not Found'
		});
		expect(status('status', 503)?.tone).toBe('bad');
		expect(status('status', 599)).toEqual({ tone: 'bad', phrase: undefined });
	});

	it('show as chips, from a number or digits in a string, that a table counts and never sums', () => {
		expect(formatValue('status', 404)).toMatchObject({
			kind: 'chip',
			text: '404',
			tone: 'warn',
			title: 'Not Found'
		});
		expect(formatValue('statusCode', '500')).toMatchObject({
			kind: 'chip',
			tone: 'bad'
		});
		expect(
			formatValue('status', 200, undefined, {}, { format: 'chip' })
		).toMatchObject({ tone: 'good', title: 'OK' });
		expect(aggregatesFor(columnKind('chip'))).toEqual(['count', 'distinct']);
	});
});

describe('Enums written as numbers', () => {
	it('show as chips under a key that names an enum', () => {
		expect(formatValue('type', 3).kind).toBe('chip');
		expect(formatValue('channelType', 0).kind).toBe('chip');
		expect(formatValue('state', '2').kind).toBe('chip');
	});

	it('stay numbers where they are ordered or not whole, and where the key names no enum', () => {
		expect(formatValue('priority', 2).kind).toBe('number');
		expect(formatValue('level', 3).kind).toBe('number');
		expect(formatValue('type', 2.5).kind).toBe('number');
		expect(formatValue('area_code', 212).kind).toBe('plain');
		expect(formatValue('result', 42).kind).toBe('number');
	});
});
