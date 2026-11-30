import { describe, expect, it } from 'vitest';
import { ParsedText } from './parsed-text.svelte.ts';

const never = () => {
	throw new Error('no markdown check expected');
};

describe('ParsedText', () => {
	it('reads JSON with what its text wrote', () => {
		const p = new ParsedText();
		p.read('{"a": 1.50, "a": 2}', 'data.json', undefined, never);
		expect(p.hasValue).toBe(true);
		expect(p.value).toEqual({ a: 2 });
		expect(p.format).toBe('json');
		expect(p.duplicates?.length).toBe(1);
		expect(p.spellings).toBeTypeOf('function');
	});

	it('keeps the last value and says why while the text is half typed', () => {
		const p = new ParsedText();
		p.read('{"a": 1}', 'data.json', undefined, never);
		p.read('{"a": ', 'data.json', undefined, never);
		expect(p.error).toBeTruthy();
		expect(p.value).toEqual({ a: 1 });
		p.read('{"a": 3}', 'data.json', undefined, never);
		expect(p.error).toBeUndefined();
	});

	it('marks tab-separated text', () => {
		const p = new ParsedText();
		p.read('a\tb\n1\t2\n', 'data.tsv', undefined, never);
		expect(p.format).toBe('csv');
		expect(p.tabs).toBe(true);
	});

	it('shows the value read from bytes while the text is theirs, with nothing about a text', () => {
		const p = new ParsedText();
		p.read('a: 1 # note', 'data.yaml', undefined, never);
		expect(p.comments).toBeDefined();
		p.read('raw', 'song.mp3', { text: 'raw', value: { title: 'x' } }, never);
		expect(p.value).toEqual({ title: 'x' });
		expect(p.comments).toBeUndefined();
		expect(p.spellings).toBeFalsy();
		expect(p.format).toBe('json');
	});

	it('shows nothing for empty text, without an error from before', () => {
		const p = new ParsedText();
		p.read('{', 'data.json', undefined, never);
		p.read('  ', 'data.json', undefined, never);
		expect(p.hasValue).toBe(false);
		expect(p.error).toBeUndefined();
	});

	it('keeps the document it read when the same text is read again, so the views draw it once', () => {
		const p = new ParsedText();
		p.read('{"a": 1}', 'data.json', undefined, never);
		const first = p.value;
		p.read('{"a": 1}', 'data.json', undefined, never);
		expect(p.value).toBe(first);
		p.read('{"a": 1}', 'data.yaml', undefined, never);
		expect(p.value).not.toBe(first);
	});

	it('reads the text again once something else opened, or after it was emptied', () => {
		const p = new ParsedText();
		p.read('{"a": 1}', 'data.json', undefined, never);
		const first = p.value;
		p.forget();
		p.read('{"a": 1}', 'data.json', undefined, never);
		expect(p.value).not.toBe(first);
		p.read('', 'data.json', undefined, never);
		p.read('{"a": 1}', 'data.json', undefined, never);
		expect(p.value).toEqual({ a: 1 });
	});

	it('says nothing is wrong when the text goes back to the one it read', () => {
		const p = new ParsedText();
		p.read('{"a": 1}', 'data.json', undefined, never);
		p.read('{"a": ', 'data.json', undefined, never);
		expect(p.error).toBeTruthy();
		p.read('{"a": 1}', 'data.json', undefined, never);
		expect(p.error).toBeUndefined();
		expect(p.value).toEqual({ a: 1 });
	});
});
