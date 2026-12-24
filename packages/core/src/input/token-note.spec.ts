import { describe, expect, it } from 'vitest';
import { masked } from '../infer/as-shown';
import type { Token } from '../infer/formats/token';
import { tokenProof, tokenShown, tokensNote, tokenTime } from './token-note';

const NOW = Date.UTC(2026, 11, 24, 12);
const HOUR = 3_600_000;
const o = { locale: 'en-US', timeZone: 'UTC' };
const said = (token: Omit<Token, 'kind'>) =>
	tokenTime({ kind: 'signed', ...token }, NOW, o);

describe('what is said of a token’s times', () => {
	it.each<[string | undefined, Omit<Token, 'kind'>]>([
		['Expires in 2 hours.', { expires: NOW + 2 * HOUR, starts: NOW - HOUR }],
		['Expired 2 hours ago.', { expires: NOW - 2 * HOUR }],
		['Expired now.', { expires: NOW }],
		[
			'Not valid until Dec 24, 2026, 1:00 PM.',
			{ expires: NOW + 2 * HOUR, starts: NOW + HOUR }
		],
		['It names no expiry.', { expires: null }],
		[undefined, {}]
	])('%s', (sentence, token) => {
		expect(said(token)?.replace(/\u202f/g, ' ')).toBe(sentence);
	});

	it('leaves out a time its mask hides, and one outside the part shown', () => {
		const token: Token = { kind: 'signed', expires: NOW, starts: NOW };
		const value = { header: {}, payload: { exp: NOW / 1000, nbf: NOW / 1000 } };
		expect(tokenShown(token, value)).toEqual(token);
		const hidden = masked(value, { exp: { mask: 'redact' } });
		expect(tokenShown(token, hidden).expires).toBeUndefined();
		expect(tokenShown(token, value.payload, ['payload'])).toEqual(token);
		expect(tokenShown(token, value.header, ['header']).starts).toBeUndefined();
	});
});

it('says that a signature isn’t checked, or that there is none', () => {
	expect(tokenProof({ kind: 'signed' })).toContain(
		"its signature isn't checked"
	);
	expect(tokenProof({ kind: 'encrypted' })).toContain('only its header');
	expect(tokenProof({ kind: 'unsigned' })).toContain(
		'anyone could have written'
	);
});

it('says of tokens compared what all are worth in one sentence, or of each where they differ', () => {
	const signed = { kind: 'signed' } as const;
	const both = (other: Token) =>
		tokensNote([
			{ name: 'works', token: signed },
			{ name: 'fails', token: other }
		]);
	expect(both(signed)).toEqual([
		"This is what the tokens say, not proof that they are genuine: their signatures aren't checked."
	]);
	expect(both({ kind: 'unsigned' })).toEqual([
		expect.stringMatching(/^works: .*its signature isn't checked\.$/),
		expect.stringMatching(/^fails: This token is unsigned/)
	]);
	expect(both({ ...signed, cut: true })[1]).toMatch(/^fails: .*cut short/);
	expect(tokensNote([{ name: 'works', token: signed }])).toEqual([
		expect.stringMatching(/^works: /)
	]);
	expect(tokensNote([])).toEqual([]);
});
