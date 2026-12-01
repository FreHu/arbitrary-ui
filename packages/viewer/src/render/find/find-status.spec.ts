import { describe, expect, it } from 'vitest';
import { findStatus } from './document-find.svelte';

const status = (total: number, at?: number, searching = false) => {
	return findStatus({
		searching,
		total,
		at
	});
};

describe('the find status line', () => {
	it('says it is searching before anything else', () => {
		expect(status(4, 1, true)).toMatch(/so far/);
		expect(status(0, undefined, true)).not.toMatch(/no match/i);
	});

	it('says the search was stopped, with what it found until then', () => {
		const stopped = findStatus({
			searching: false,
			stopped: true,
			total: 7,
			at: undefined
		});
		expect(stopped).toMatch(/stopped/);
		expect(stopped).toContain('7');
		expect(stopped).not.toBe(status(7));
	});

	it('says there are no matches when none were found', () => {
		expect(status(0)).toMatch(/no match/i);
	});

	it('counts the matches while none is selected, not "1 of N"', () => {
		expect(status(12)).not.toContain(' of ');
		expect(status(12)).toContain('12');
	});

	it('tells which match is selected, counting from 1', () => {
		expect(status(12, 2)).toContain('3');
		expect(status(12, 2)).toContain('12');
		expect(status(12, 2)).not.toBe(status(12));
	});

	it('formats the numbers the way its caller does', () => {
		const text = findStatus({
			searching: false,
			total: 3,
			at: 0,
			format: (n) => `#${n}`
		});
		expect(text).toContain('#1');
		expect(text).toContain('#3');
	});
});
