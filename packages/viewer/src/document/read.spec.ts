import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { aliasBomb } from '@arbitrary-ui/core/infer/infer-testing';
import { DocumentState } from './document-state.svelte';
import { DocumentReader, readShown } from './read';

const never = () => {
	throw new Error('no markdown check expected');
};

/** Reads `text` named `name` into `p`, as a host does each time its text changes. */
const read = (
	p: DocumentState,
	text: string,
	name: string | undefined = 'data.json',
	fromBytes?: { text: string; value: unknown }
) => p.readText({ text, name, fromBytes }, never);

describe('DocumentState', () => {
	it('reads JSON with how it is written in its text', () => {
		const p = new DocumentState();
		read(p, '{"a": 1.50, "a": 2}');
		expect(p.hasValue).toBe(true);
		expect(p.value).toEqual({ a: 2 });
		expect(p.format).toBe('json');
		expect(p.duplicates?.length).toBe(1);
		expect(p.spellings).toBeTypeOf('function');
	});

	it('keeps the last value and says why while the text is half typed', () => {
		const p = new DocumentState();
		read(p, '{"a": 1}');
		read(p, '{"a": ');
		expect(p.error).toBeTruthy();
		expect(p.value).toEqual({ a: 1 });
		read(p, '{"a": 3}');
		expect(p.error).toBeUndefined();
	});

	it('marks tab-separated text', () => {
		const p = new DocumentState();
		read(p, 'a\tb\n1\t2\n', 'data.tsv');
		expect(p.format).toBe('csv');
		expect(p.tabs).toBe(true);
	});

	it('shows the value read from bytes while the text is theirs, with nothing about a text', () => {
		const p = new DocumentState();
		read(p, 'a: 1 # note', 'data.yaml');
		expect(p.comments).toBeDefined();
		read(p, 'raw', 'song.mp3', { text: 'raw', value: { title: 'x' } });
		expect(p.value).toEqual({ title: 'x' });
		expect(p.read.fromBytes).toBe(true);
		expect(p.comments).toBeUndefined();
		expect(p.spellings).toBeFalsy();
		expect(p.format).toBe('json');
	});

	it('shows nothing for empty text, without an error from before', () => {
		const p = new DocumentState();
		read(p, '{');
		read(p, '  ');
		expect(p.hasValue).toBe(false);
		expect(p.error).toBeUndefined();
	});

	it('keeps the document it read when the same text is read again, so the views draw it once', () => {
		const p = new DocumentState();
		read(p, '{"a": 1}');
		const first = p.value;
		read(p, '{"a": 1}');
		expect(p.value).toBe(first);
		read(p, '{"a": 1}', 'data.yaml');
		expect(p.value).not.toBe(first);
	});

	it('reads the text again once something else opened, or after it was emptied', () => {
		const p = new DocumentState();
		read(p, '{"a": 1}');
		const first = p.value;
		p.opened();
		read(p, '{"a": 1}');
		expect(p.value).not.toBe(first);
		read(p, '');
		read(p, '{"a": 1}');
		expect(p.value).toEqual({ a: 1 });
	});

	it('says nothing is wrong when the text goes back to the one it read', () => {
		const p = new DocumentState();
		read(p, '{"a": 1}');
		read(p, '{"a": ');
		expect(p.error).toBeTruthy();
		read(p, '{"a": 1}');
		expect(p.error).toBeUndefined();
		expect(p.value).toEqual({ a: 1 });
	});
});

describe('DocumentReader', () => {
	it('takes a new name for a new document: its text that doesn’t read shows nothing of the one before', () => {
		const r = new DocumentReader();
		r.read({ text: '{"a": 1}', name: 'a.json' });
		const broken = r.read({ text: '{"a": ', name: 'b.json' });
		expect(broken.hasValue).toBe(false);
		expect(broken.error).toBeTruthy();
	});

	it('goes by the document the host names over the name, where it names one', () => {
		const r = new DocumentReader();
		r.read({ text: '{"a": 1}', name: 'a.json', document: 'tab 1' });
		const edited = r.read({
			text: '{"a": ',
			name: 'b.json',
			document: 'tab 1'
		});
		expect(edited.value).toEqual({ a: 1 });
		const other = r.read({ text: '{"a": ', name: 'b.json', document: 'tab 2' });
		expect(other.hasValue).toBe(false);
	});
});

describe('readShown', () => {
	it('says how the JSON was wrapped', () => {
		expect(readShown(`)]}'\n{"a": 1}`, undefined, undefined).framing).toBe(
			t('wire.afterGuard', { guard: ")]}'" })
		);
	});

	it('shows a file too complex for its parser as its text, saying so, where reading it as data throws', () => {
		const r = readShown(aliasBomb, 'bomb.yaml', undefined);
		expect(r.tooComplex).toBeDefined();
		expect(r.value).toBe(aliasBomb);
	});
});
