import { describe, expect, it } from 'vitest';
import { Text } from '@codemirror/state';
import { complete, formatEdits, forget, hover, problems } from './json-service';
import { AUI_URI } from './uris';

const textOf = (s: string) => Text.of(s.split('\n'));
const DATA_URI = 'inmemory://spec/data.json';

/** Applies edits, given against `text`, last first so the earlier offsets hold. */
const applied = (
	text: string,
	edits: { from: number; to: number; insert: string }[]
) =>
	[...edits]
		.sort((a, b) => b.from - a.from)
		.reduce((s, e) => s.slice(0, e.from) + e.insert + s.slice(e.to), text);

describe('problems', () => {
	it('finds none in valid JSON, comments and trailing commas allowed', async () => {
		expect(
			await problems(DATA_URI, textOf('{\n\t// a note\n\t"a": [1, 2,],\n}'))
		).toEqual([]);
	});

	it('marks a syntax error where it is', async () => {
		const text = '{"a": 1 "b": 2}';
		const found = await problems(DATA_URI, textOf(text));
		expect(found.length).toBeGreaterThan(0);
		expect(found[0].severity).toBe('error');
		expect(text.slice(found[0].from, found[0].to)).toBe('"b"');
	});

	it("checks the options tab against the options' schema", async () => {
		const text = '{ "amount": { "format": 5 } }';
		const found = await problems(AUI_URI, textOf(text));
		expect(found.map((d) => text.slice(d.from, d.to))).toContain('5');
		// The same text anywhere else follows no schema.
		expect(await problems(DATA_URI, textOf(text))).toEqual([]);
	});
});

describe('complete', () => {
	const snippet = (template: string) => `snippet:${template}`;

	it("offers what the options' schema allows at the cursor", async () => {
		const result = await complete(
			AUI_URI,
			textOf('{ "amount": {  } }'),
			14,
			snippet
		);
		expect(result?.options.map((o) => o.label)).toContain('format');
	});

	it('keeps only what starts with the text typed so far, quote left out', async () => {
		const text = '{ "amount": { "for" } }';
		const result = await complete(AUI_URI, textOf(text), 18, snippet);
		const labels = result!.options.map((o) => o.label);
		expect(labels).toContain('format');
		expect(labels.every((l) => l.toLowerCase().startsWith('for'))).toBe(true);
		expect(text.slice(result!.from, 18)).toBe('"for');
	});

	it('offers nothing where no schema applies', async () => {
		expect(
			await complete(DATA_URI, textOf('{ "a": {  } }'), 9, snippet)
		).toBeNull();
	});
});

describe('hover', () => {
	it("says what the options' schema says about a key, its range the key's", async () => {
		const text = '{ "amount": { "format": "money" } }';
		const at = text.indexOf('format') + 2;
		const said = await hover(AUI_URI, textOf(text), at);
		expect(said?.text).toBeTruthy();
		expect(said!.text).not.toContain('`');
		expect(text.slice(said!.from, said!.to)).toBe('"format"');
	});

	it('says nothing where no schema applies', async () => {
		expect(await hover(DATA_URI, textOf('{ "a": 1 }'), 3)).toBeNull();
	});
});

describe('formatEdits', () => {
	it('indents by two spaces, keeping numbers JSON.parse would round and comments', () => {
		const text = '{"id":12345678901234567890, // big\n"b":[1]}';
		expect(applied(text, formatEdits(DATA_URI, textOf(text)))).toBe(
			'{\n  "id": 12345678901234567890, // big\n  "b": [\n    1\n  ]\n}'
		);
	});

	it('gives no edits for text already formatted', () => {
		expect(formatEdits(DATA_URI, textOf('{\n  "a": 1\n}'))).toEqual([]);
	});
});

describe('forget', () => {
	it('parses the text anew after an address is forgotten', async () => {
		const text = textOf('{"a": 1 "b": 2}');
		const before = await problems(DATA_URI, text);
		forget(DATA_URI);
		expect(await problems(DATA_URI, text)).toEqual(before);
	});
});
