import { describe, expect, it } from 'vitest';
import { riskyPattern } from './patterns';

describe('riskyPattern', () => {
	it.each([
		'(a+)+$',
		'(a*)*b',
		'(a|ab)*c',
		'(\\w+\\s?)*$',
		'((ab)+)+',
		'(x+x+)+y',
		'(a{2,})+',
		'^(([a-z])+.)+[A-Z]([a-z])+$'
	])('refuses %s, a repeated group that repeats inside', (p) => {
		expect(riskyPattern(p)).toBe('nested_repeat');
	});

	it('refuses a backreference', () => {
		expect(riskyPattern('(a)\\1')).toBe('backreference');
	});

	it.each([
		'^ORD-\\d+$',
		'[a-z]+@[a-z]+\\.[a-z]{2,}',
		'(ab)+',
		'(a|b)?c',
		'(\\d{3})-(\\d{4})',
		'^(?:Mr|Ms)\\.? [A-Z]',
		'[(+*)]+',
		'a+b+c+',
		'(a+)?'
	])('lets %s through', (p) => {
		expect(riskyPattern(p)).toBeUndefined();
	});
});
