import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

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
	// Modules of its own: one that a file before this loaded keeps the parser it was loaded with.
	let parseAui: typeof import('../infer/aui').parseAui;
	let combineFiles: typeof import('./combine').combineFiles;
	beforeAll(async () => {
		vi.resetModules();
		({ parseAui } = await import('../infer/aui'));
		({ combineFiles } = await import('./combine'));
	});
	afterAll(() => void vi.resetModules());

	it("an aui file's error says what was thrown", () => {
		expect(parseAui(THROWS).errors).toEqual(['stopped reading']);
	});
	it("a skipped file's error says what was thrown", () => {
		const c = combineFiles([
			{ name: 'a.json', text: '{"a": 1}' },
			{ name: 'b.json', text: THROWS }
		]);
		expect(c.skipped).toEqual([{ name: 'b.json', error: 'stopped reading' }]);
	});
});
