import { describe, expect, it } from 'vitest';
import { madeUpToken } from '@arbitrary-ui/core/infer/token-testing';
import { MAX_KEPT_CHARS, toKeep, type Keepable } from './kept-text';

const doc = (over: Partial<Keepable> = {}): Keepable => ({
	text: '# Plan',
	aboutOpened: undefined,
	fromRemembered: false,
	name: undefined,
	...over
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

	it('keeps nothing of a token, which whoever holds it can use', () => {
		for (const text of [madeUpToken(), `"${madeUpToken()}"\n`])
			expect(toKeep(doc({ text, name: 'access.jwt' }))).toBeUndefined();
	});

	it('keeps nothing of files compared with a token among them', () => {
		const compared = (...texts: string[]) =>
			doc({
				comparison: {
					files: texts.map((text, i) => ({ name: `${i}.txt`, text })),
					text: '{}',
					auiText: ''
				}
			});
		expect(toKeep(compared('{"a": 1}', madeUpToken()))).toBeUndefined();
		expect(toKeep(compared(madeUpToken(), madeUpToken()))).toBeUndefined();
		expect(toKeep(compared('{"a": 1}', '{"a": 2}'))).toEqual({
			text: '# Plan'
		});
	});
});
