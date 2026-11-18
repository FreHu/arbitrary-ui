import { describe, expect, it, vi } from 'vitest';
import { parseHints } from '../infer/hints';
import { combineFiles } from './combine';

const THROWS = '{"throws": "a string"}';

// A parser that throws something other than an Error, as third-party code may.
vi.mock(import('../infer/json'), async (original) => {
	const json = await original();
	return {
		...json,
		parseJson: (text: string) => {
			if (text === THROWS) throw 'stopped reading';
			return json.parseJson(text);
		}
	};
});

describe('a thrown value that is no Error', () => {
	it("a hints file's error says what was thrown", () => {
		expect(parseHints(THROWS).errors).toEqual(['stopped reading']);
	});
	it("a skipped file's error says what was thrown", () => {
		const c = combineFiles([
			{ name: 'a.json', text: '{"a": 1}' },
			{ name: 'b.json', text: THROWS }
		]);
		expect(c.skipped).toEqual([{ name: 'b.json', error: 'stopped reading' }]);
	});
});
