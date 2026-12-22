import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createKeptStore } from './kept';

const stored = new Map<string, string>();
/** Makes the storage throw on each read, as a page that refuses it may. */
let refusesReads = false;

beforeEach(() => {
	stored.clear();
	refusesReads = false;
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => {
			if (refusesReads) throw new Error('refused');
			return stored.get(key) ?? null;
		},
		setItem: (key: string, value: string) => stored.set(key, value)
	});
});
afterEach(() => vi.unstubAllGlobals());

describe('what the DeepSeek Harness toolbar keeps', () => {
	it('reads each setting afresh, so a window has what another one picked', () => {
		const first = createKeptStore();
		const second = createKeptStore();
		first.save('arbitrary-ui:text-size', 'large');
		second.save('arbitrary-ui:dates', 'relative');
		expect(first.load('arbitrary-ui:dates')).toBe('relative');
		expect(second.load('arbitrary-ui:text-size')).toBe('large');
	});

	it('saves nothing after a failed read, so defaults never go over what is kept', () => {
		stored.set('dsh-arbitrary-ui:kept:arbitrary-ui:text-size', 'large');
		const kept = createKeptStore();
		refusesReads = true;
		expect(kept.load('arbitrary-ui:text-size')).toBeNull();
		kept.save('arbitrary-ui:text-size', 'default');
		expect([...stored.values()]).toEqual(['large']);
	});
});
