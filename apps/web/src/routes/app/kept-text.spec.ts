import { describe, expect, it } from 'vitest';
import {
	keptSchema,
	MAX_KEPT_CHARS,
	schemaToKeep,
	toKeep,
	type Keepable
} from './kept-text';

const doc = (over: Partial<Keepable> = {}): Keepable => ({
	text: '# Plan',
	aboutOpened: undefined,
	fromRemembered: false,
	name: undefined,
	...over
});

describe('the schema beside the text', () => {
	it('comes back with the files it refers to, and not at all where none was kept', () => {
		const schema = {
			schemaText: '{"$ref": "defs.json"}',
			schemaPath: 'schemas/orders.json',
			schemaRefFiles: { 'schemas/defs.json': '{}' }
		};
		expect(keptSchema(schemaToKeep(schema))).toEqual(schema);
		const none = { schemaText: ' ', schemaPath: undefined, schemaRefFiles: {} };
		expect(keptSchema(schemaToKeep(none))).toEqual({});
		expect(keptSchema(null)).toEqual({});
		expect(keptSchema('{"text": ')).toEqual({});
	});
});

describe('toKeep', () => {
	it('keeps text typed or pasted, and the name it reads as', () => {
		expect(toKeep(doc())).toEqual({ text: '# Plan' });
		expect(toKeep(doc({ name: 'plan.md' }))).toEqual({
			text: '# Plan',
			name: 'plan.md'
		});
		// Empty is kept too: the next visit opens on no example.
		expect(toKeep(doc({ text: '' }))).toEqual({ text: '' });
	});

	it('keeps nothing of a remembered file: it comes back from its handle, and Forget reaches it there', () => {
		expect(
			toKeep(doc({ fromRemembered: true, name: 'plan.md' }))
		).toBeUndefined();
	});

	it('keeps nothing about files picked that only they can play, nor text too big for page storage', () => {
		expect(toKeep(doc({ aboutOpened: '# Plan' }))).toBeUndefined();
		expect(
			toKeep(doc({ text: 'x'.repeat(MAX_KEPT_CHARS + 1) }))
		).toBeUndefined();
	});
});
