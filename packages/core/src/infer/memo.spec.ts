import { describe, expect, it, vi } from 'vitest';
import { memoLast } from './memo';

describe('memoLast', () => {
	it('reads a text once until another is asked about', () => {
		const read = vi.fn((s: string) => s.length);
		const last = memoLast(read);
		expect([last('one'), last('one'), last('three'), last('one')]).toEqual([
			3, 3, 5, 3
		]);
		expect(read).toHaveBeenCalledTimes(3);
	});

	it('goes by every other argument, given or not', () => {
		const last = memoLast((s, header?: boolean) => `${s} ${header}`);
		expect(last('a')).toBe('a undefined');
		expect(last('a', false)).toBe('a false');
		expect(last('a')).toBe('a undefined');
	});

	it('keeps what it had when a text can’t be read', () => {
		const read = vi.fn((s: string) => {
			if (s === 'broken') throw new Error(s);
			return s;
		});
		const last = memoLast(read);
		last('a');
		expect(() => last('broken')).toThrow();
		expect(() => last('broken')).toThrow();
		last('a');
		expect(read).toHaveBeenCalledTimes(3);
	});
});
