import { afterEach, describe, expect, it, vi } from 'vitest';
import { arrayOf, isString, loadJson, recordOf, trySave } from './storage';

/** Stubs localStorage so it holds `stored`, by key. */
function storing(stored: Record<string, string>) {
	vi.stubGlobal('localStorage', {
		getItem: (k: string) => stored[k] ?? null
	});
}

afterEach(() => vi.unstubAllGlobals());

describe('loadJson', () => {
	it('reads a stored value of the shape asked for', () => {
		storing({ names: '["a.json","b.json"]', labels: '{"cs":"{}"}' });
		expect(loadJson('names', arrayOf(isString), [])).toEqual([
			'a.json',
			'b.json'
		]);
		expect(loadJson('labels', recordOf(isString), {})).toEqual({ cs: '{}' });
	});

	it('falls back on nothing stored, text that isn’t JSON, and JSON of another shape', () => {
		storing({
			broken: '[1,',
			other: '{"a":1}',
			mixed: '["a",2]'
		});
		const strings = arrayOf(isString);
		expect(loadJson('missing', strings, [])).toEqual([]);
		expect(loadJson('broken', strings, [])).toEqual([]);
		expect(loadJson('other', strings, [])).toEqual([]);
		expect(loadJson('mixed', strings, [])).toEqual([]);
		expect(loadJson('mixed', recordOf(isString), {})).toEqual({});
	});

	it('falls back where storage is blocked', () => {
		vi.stubGlobal('localStorage', {
			getItem: () => {
				throw new Error('blocked');
			}
		});
		expect(loadJson('names', arrayOf(isString), ['x'])).toEqual(['x']);
	});
});

describe('trySave', () => {
	it('says whether the value was kept: not when storage is full', () => {
		const kept: Record<string, string> = {};
		vi.stubGlobal('localStorage', {
			setItem: (k: string, v: string) => {
				if (v.length > 3) throw new DOMException('full', 'QuotaExceededError');
				kept[k] = v;
			}
		});
		expect(trySave('text', 'abc')).toBe(true);
		expect(trySave('text', 'abcd')).toBe(false);
		expect(kept).toEqual({ text: 'abc' });
	});
});
