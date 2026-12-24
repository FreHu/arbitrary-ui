import { describe, expect, it } from 'vitest';
import { editsInPlace, editValue } from '../edit';
import { locate, pathAt } from '../locate';
import { parseMarkdown } from '../markdown';
import { madeUpToken } from '../token-testing';
import { toBase64Url } from '../binary-testing';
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
		['in a JSON file', `"${TOKEN}"`, 'token.json'],
		['behind Bearer', `Bearer ${TOKEN}`, undefined],
		['as an HTTP header', `authorization: bearer ${TOKEN}\r\n`, undefined],
		['in quotes behind Bearer', `"Bearer ${TOKEN}"`, undefined],
		['in single quotes', ` '${TOKEN}' `, undefined],
		['wrapped', TOKEN.match(/.{1,40}/g)!.join('\r\n'), undefined],
		['without its signature', TOKEN.replace(/\.[^.]*$/, ''), undefined]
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
		`The token is ${TOKEN}`,
		`Bearer ${TOKEN} and more`,
		`${TOKEN}.c2ln`,
		'eyJhbGciOiJSUzI1NiJ9'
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

	describe('cut in its payload', () => {
		const LONG = madeUpToken({
			sub: 'ann',
			exp: 1_700_003_600,
			scope: 'orders:read orders:write'
		});
		const [head, body] = LONG.split('.');
		const cutAfter = (text: string) =>
			LONG.slice(0, head.length + 1 + Math.ceil((text.length / 3) * 4));

		it.each(['', '…', '...'])('reads as far as it goes%s', (end) => {
			const text =
				cutAfter('{"sub":"ann","exp":1700003600,"scope":"orders') + end;
			const { value, token } = parseResponse(text);
			expect(value).toMatchObject({
				payload: {
					sub: 'ann',
					exp: 1_700_003_600,
					scope: expect.stringMatching(/^orde/)
				}
			});
			expect(token).toMatchObject({ cut: true, expires: 1_700_003_600_000 });
		});

		it('tells no expiry that the cut may have fallen in or before', () => {
			for (const upTo of [
				'{"sub":"ann","exp":17000036',
				'{"sub":"ann","ex',
				'{"su'
			]) {
				const { token } = parseResponse(cutAfter(upTo));
				expect(token?.cut, upTo).toBe(true);
				expect(token?.expires, upTo).toBeUndefined();
			}
		});

		it('shows no payload where none of it reads', () => {
			expect(parseResponse(`${head}.${body.slice(0, 5)}`).value).toEqual({
				header: VALUE.header
			});
		});
	});

	it('cut right after a whole expiry still tells it', () => {
		const part = (s: string) => toBase64Url(new TextEncoder().encode(s));
		// The payload's last group of base64 is not whole: the comma after exp is in it.
		const cut = `${part('{"alg":"RS256"}')}.${part(`{"sub":"${'a'.repeat(31)}","exp":1700003600,`)}`;
		expect(parseResponse(cut).token?.expires).toBe(1_700_003_600_000);
	});

	it('with an alg that is no text is none, not an error', () => {
		const part = (s: string) => toBase64Url(new TextEncoder().encode(s));
		const text = `${part('{"alg":{"toString":null}}')}.${part('{"sub":"ann"}')}.c2ln`;
		expect(parseResponse(text).token).toBeUndefined();
		expect(parseResponse(text, 'a.txt').value).toBe(text);
	});

	it('encrypted, reads as its header alone', () => {
		const [head] = madeUpToken({}, '{"alg":"dir","enc":"A256GCM"}').split('.');
		const read = parseResponse(`${head}..aXY.Y2lwaGVydGV4dA.dGFn`);
		expect(read.value).toEqual({ header: { alg: 'dir', enc: 'A256GCM' } });
		expect(read.token).toEqual({ kind: 'encrypted' });
	});

	it('compares with another as data', () => {
		expect(readsAsText('old.txt', TOKEN)).toBe(false);
		expect(readsAsText('new.jwt', TOKEN)).toBe(false);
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
		for (const text of [TOKEN, `"${TOKEN}"\n`, `Bearer ${TOKEN}`]) {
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
