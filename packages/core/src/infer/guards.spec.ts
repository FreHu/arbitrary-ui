import { describe, expect, it } from 'vitest';
import {
	extentOrZero,
	NUMBER,
	NUMBER_TEXT,
	numberOfText,
	reasonOf
} from './guards';

describe('numberOfText: a number written as text in a place that holds one', () => {
	it.each([
		['12', 12],
		['-0.5', -0.5],
		['007', 7],
		['1.5e3', 1500],
		['1E-2', 0.01],
		['9007199254740993', 9007199254740993n],
		['-12345678901234567890', -12345678901234567890n]
	])('%s reads as %s', (text, value) => {
		expect(numberOfText(text)).toBe(value);
	});

	it.each([
		'',
		' 12',
		'12 ',
		'+12',
		'0x1F',
		'0b101',
		'1_000',
		'.5',
		'5.',
		'Infinity',
		'NaN',
		'1e400'
	])('%j is no number', (text) => {
		expect(numberOfText(text)).toBeUndefined();
	});

	it('NUMBER, for formats that don’t say what is a number, takes only text NUMBER_TEXT does', () => {
		for (const text of [
			'0',
			'-1.25',
			'123456789012345',
			'007',
			'1e3',
			'1234567890123456'
		])
			if (NUMBER.test(text)) expect(NUMBER_TEXT.test(text)).toBe(true);
		expect(NUMBER.test('1234567890123456')).toBe(false);
		expect(NUMBER.test('007')).toBe(false);
	});
});

describe('extentOrZero: the range of some numbers, flat at zero when there are none', () => {
	it('finds the smallest and largest', () => {
		expect(extentOrZero([3, -1, 2])).toEqual({ min: -1, max: 3 });
	});

	it('falls back to zero for nothing', () => {
		expect(extentOrZero([])).toEqual({ min: 0, max: 0 });
	});
});

describe('reasonOf', () => {
	it.each([
		[new Error('The disk is full.'), 'The disk is full'],
		['It was read...', 'It was read'],
		['no period', 'no period'],
		[new Error('At 1.5 s. It stopped.\n'), 'At 1.5 s. It stopped']
	])('takes the period off the end of %s', (thrown, reason) => {
		expect(reasonOf(thrown)).toBe(reason);
	});
});
