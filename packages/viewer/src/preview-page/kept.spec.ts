import { describe, expect, it } from 'vitest';
import { kept } from './kept';

describe('what a preview page keeps', () => {
	it('hands on each value that changes, and no other', () => {
		const saved: string[] = [];
		const store = kept({ theme: 'paper' }, (key) => saved.push(key));
		store.save('theme', 'paper');
		store.save('dates', 'relative');
		expect(saved).toEqual(['dates']);
	});

	it('saves nothing where what was kept couldn’t be read, so defaults never go over it', () => {
		const saved: string[] = [];
		const store = kept(undefined, (key) => saved.push(key));
		store.save('theme', 'slate');
		expect(saved).toEqual([]);
		// The page still has its own picks.
		expect(store.load('theme')).toBe('slate');
	});
});
