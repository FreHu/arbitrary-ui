import { describe, expect, it } from 'vitest';
import { editsInPlace, editValue } from '../edit';
import { locate, pathAt } from '../locate';
import { parseMarkdown } from '../markdown';
import { madeUpToken } from '../token-testing';
import { parseResponse, readsAsText } from '../wire';

const CLAIMS = { sub: 'ann', exp: 1_700_003_600, nbf: 1_700_000_000 };
const TOKEN = madeUpToken(CLAIMS);
const VALUE = {
	header: { alg: 'RS256', typ: 'JWT', kid: 'made-up-key' },
	payload: CLAIMS
};

describe('a text that is a token alone', () => {
	it.each([
		['pasted', TOKEN, undefined],
		['in a text file', `${TOKEN}\n`, 'token.txt'],
		['in a .jwt file', TOKEN, 'access.jwt'],
		['in quotes', `"${TOKEN}"`, undefined],
		['in a JSON file', `"${TOKEN}"`, 'token.json']
	])('reads as its header and payload: %s', (_, text, name) => {
		const read = parseResponse(text, name);
		expect(read.value).toEqual(VALUE);
		expect(read.token).toEqual({
			kind: 'signed',
			expires: 1_700_003_600_000,
			starts: 1_700_000_000_000
		});
	});

	it.each([
		'www.example.com',
		'1.22.333',
		'aui1.eyJhIjoxfQ.c2ln',
		'eyJhIjoxfQ.eyJhIjoxfQ.c2ln',
		`The token is ${TOKEN}`
	])('leaves other dotted text as it is: %s', (text) => {
		const read = parseResponse(text);
		expect(read.token).toBeUndefined();
		expect(read.value).toBe(text);
	});

	it('keeps a token inside other data the text it is', () => {
		const read = parseResponse(JSON.stringify({ token: TOKEN }));
		expect(read.value).toEqual({ token: TOKEN });
		expect(read.token).toBeUndefined();
	});

	it('keeps a token in a markdown code block as code', () => {
		for (const lang of ['json', 'text', ''])
			expect(
				parseMarkdown(`\`\`\`${lang}\n"${TOKEN}"\n\`\`\`\n`).blocks.map(
					(b) => b.kind
				)
			).toEqual(['text']);
	});

	it('compares with another as written', () => {
		expect(readsAsText('old.txt', TOKEN)).toBe(true);
		expect(readsAsText('new.jwt', TOKEN)).toBe(true);
	});

	it.each([
		['none named', { sub: 'a' }, null],
		['written as text', { exp: '1700003600' }, undefined],
		['too large for seconds', { exp: 1_700_003_600_000 }, undefined]
	])(
		'tells of an expiry only what the standard lets it: %s',
		(_, claims, ms) => {
			expect(parseResponse(madeUpToken(claims)).token?.expires).toBe(ms);
		}
	);

	it('says of alg none that nothing signs it', () => {
		const text = madeUpToken({}, '{"alg":"none"}');
		expect(parseResponse(text).token?.kind).toBe('unsigned');
	});
});

describe('the text of a token', () => {
	it('is never changed in place', () => {
		expect(editsInPlace('jwt')).toBe(false);
		expect(editValue(TOKEN, ['payload', 'sub'], 'bob', 'jwt')).toHaveProperty(
			'refused'
		);
	});

	it('holds a claim in its payload’s part', () => {
		const [header, payload] = TOKEN.split('.');
		for (const text of [TOKEN, `"${TOKEN}"\n`]) {
			const at = (path: string[]) => {
				const r = locate(text, path, 'jwt')!;
				return text.slice(r.start, r.end);
			};
			expect(at(['header', 'kid'])).toBe(header);
			expect(at(['payload', 'sub'])).toBe(payload);
			expect(pathAt(text, text.indexOf(payload) + 3, 'jwt')).toEqual([
				'payload'
			]);
			expect(pathAt(text, text.length, 'jwt')).toEqual([]);
		}
	});
});
