import { describe, expect, it } from 'vitest';
import { parseAui } from '../aui';
import { maskValue, REDACTED } from './mask';
import { MarkdownDoc, parseMarkdown } from '../markdown';

const auiOptions = (text: string) => parseAui(text).auiOptions;

describe('maskValue', () => {
	it('masks a field by its name, at any depth, and nothing beside it', () => {
		const doc = {
			owner: { name: 'Ann', card: '4242 4242 4242 4242' },
			payments: [
				{ card: '5555 5555 5555 4444', amount: 12 },
				{ card: '4000 0566 5566 5556', amount: 7 }
			]
		};
		expect(maskValue(doc, auiOptions('{"card": {"mask": "redact"}}'))).toEqual({
			owner: { name: 'Ann', card: REDACTED },
			payments: [
				{ card: REDACTED, amount: 12 },
				{ card: REDACTED, amount: 7 }
			]
		});
	});

	it('masks the data in a markdown file: a code block by its path, a table and front matter by name', () => {
		const doc = parseMarkdown(
			[
				'---',
				'email: owner@example.com',
				'---',
				'Orders:',
				'```json',
				'[{ "email": "ann@example.com" }]',
				'```',
				'| email |',
				'| --- |',
				'| bob@example.com |',
				''
			].join('\n')
		);
		const byPath = maskValue(
			doc,
			auiOptions('{"$.blocks[1].value[].email": {"mask": "redact"}}')
		) as MarkdownDoc;
		expect(byPath).toBeInstanceOf(MarkdownDoc);
		expect(byPath.blocks[1]).toMatchObject({ value: [{ email: REDACTED }] });
		expect(byPath.blocks[2]).toBe(doc.blocks[2]);
		const byName = maskValue(
			doc,
			auiOptions('{"email": {"mask": "redact"}}')
		) as MarkdownDoc;
		expect(byName.frontMatter).toEqual({ email: REDACTED });
		expect(byName.blocks[2]).toMatchObject({ rows: [{ email: REDACTED }] });
		expect(byName.blocks[0]).toBe(doc.blocks[0]);
		// Nothing masked: the same document, not a copy.
		expect(maskValue(doc, auiOptions('{"card": {"mask": "redact"}}'))).toBe(
			doc
		);
	});

	it('a part from inside a value masked whole is redacted with it', () => {
		const options = auiOptions('{"$.users[].card": {"mask": "ends"}}');
		const at = ['users', 0, 'card', 'number'];
		expect(maskValue('4242 4242 4242 4242', options, at)).toBe(REDACTED);
		expect(maskValue(null, options, at)).toBe(null);
		// By its name too, and beside it nothing.
		const byName = auiOptions('{"card": {"mask": "redact"}}');
		expect(maskValue({ cvc: '123' }, byName, ['owner', 'card', 'x'])).toBe(
			REDACTED
		);
		expect(maskValue('Ann', options, ['users', 0, 'name'])).toBe('Ann');
	});

	it('a masked markdown cell leaves no markup holding its text; an unmasked one keeps its own', () => {
		const doc = parseMarkdown(
			[
				'| name | email |',
				'| --- | --- |',
				'| Ann | [ann@x.com](mailto:ann@x.com) |',
				'| Bob | [bob@x.com](mailto:bob@x.com) |',
				''
			].join('\n')
		);
		const byName = maskValue(
			doc,
			auiOptions('{"email": {"mask": "redact"}}')
		) as MarkdownDoc;
		expect(JSON.stringify(byName)).not.toContain('ann@x.com');
		expect(JSON.stringify(byName)).not.toContain('bob@x.com');
		const oneRow = maskValue(
			doc,
			auiOptions('{"$.blocks[0].rows[0].email": {"mask": "redact"}}')
		) as MarkdownDoc;
		expect(JSON.stringify(oneRow)).not.toContain('ann@x.com');
		expect(oneRow.blocks[0]).toMatchObject({
			markup: { email: { 'bob@x.com': '[bob@x.com](mailto:bob@x.com)' } }
		});
	});

	it('masks by path only where the path says', () => {
		const doc = {
			users: [{ email: 'ann@example.com' }],
			support: { email: 'help@example.com' }
		};
		expect(
			maskValue(doc, auiOptions('{"$.users[].email": {"mask": "redact"}}'))
		).toEqual({
			users: [{ email: REDACTED }],
			support: { email: 'help@example.com' }
		});
	});

	it('masks a part selected from a document by the document’s paths, the part itself too', () => {
		const masks = auiOptions(
			'{"$.users[].email": {"mask": "redact"}, "$.token": {"mask": "redact"}}'
		);
		expect(maskValue([{ email: 'ann@example.com' }], masks, ['users'])).toEqual(
			[{ email: REDACTED }]
		);
		expect(maskValue('abc', masks, ['token'])).toBe(REDACTED);
		expect(maskValue({ email: 'a@b.c' }, masks, ['support'])).toEqual({
			email: 'a@b.c'
		});
	});

	it('masks a list or object whole, keeps empty values empty, and every mask one length', () => {
		const doc = [
			{ secret: { key: 'abc', scopes: ['read'] } },
			{ secret: [1, 2, 3] },
			{ secret: null },
			{ secret: '' },
			{ secret: 1234 },
			{ secret: 'a very long secret indeed, forty characters' }
		];
		expect(
			maskValue(doc, auiOptions('{"secret": {"mask": "redact"}}'))
		).toEqual([
			{ secret: REDACTED },
			{ secret: REDACTED },
			{ secret: null },
			{ secret: '' },
			{ secret: REDACTED },
			{ secret: REDACTED }
		]);
	});

	it.each<[string, unknown]>([
		['a list', [{ id: 1, name: 'Ann' }]],
		['an object', { id: 1, users: [{ name: 'Ann' }] }],
		['a markdown file', parseMarkdown('---\na: 1\n---\n\n# Ann\n')],
		['a text', 'Ann']
	])('masks %s whole under a mask on "$", whatever the mask', (_, doc) => {
		for (const mask of ['redact', 'ends', 'prefix', 'email']) {
			const options = auiOptions(`{"$": {"mask": "${mask}"}}`);
			const shown = maskValue(doc, options);
			if (typeof doc !== 'string' || mask === 'redact')
				expect(shown).toBe(REDACTED);
			else expect(shown).not.toContain('Ann');
			// An exported page masks again what the app masked.
			expect(maskValue(shown, options)).toBe(shown);
			// Any part of it is hidden with it.
			expect(maskValue('Ann', options, ['users', 0, 'name'])).toBe(REDACTED);
		}
		const empty = auiOptions('{"$": {"mask": "redact"}}');
		expect(maskValue(null, empty)).toBe(null);
	});

	it('masks a markdown block the options name whole, a text one by its text too', () => {
		const doc = parseMarkdown(
			[
				'Written by Ann.',
				'',
				'| name |',
				'| - |',
				'| Ann |',
				'',
				'```json #people',
				'[{ "name": "Ann" }]',
				'```',
				'',
				'Seen by Bob.'
			].join('\n')
		);
		const shown = maskValue(
			doc,
			auiOptions(
				'{"$.blocks[0].text": {"mask": "redact"}, "$.blocks[1]": {"mask": "redact"}, "$.blocks.people": {"mask": "redact"}}'
			)
		) as MarkdownDoc;
		expect(JSON.stringify(shown)).not.toContain('Ann');
		expect(shown.blocks.map((b) => b.kind)).toEqual([
			'text',
			'text',
			'data',
			'text'
		]);
		expect(shown.blocks[3]).toEqual(doc.blocks[3]);
	});

	it('leaves the value as it was: untouched without a mask, and never changed in place', () => {
		const doc = {
			a: { b: 1 },
			card: 'x',
			c: [{ d: 2 }]
		};
		const copy = structuredClone(doc);
		expect(maskValue(doc, auiOptions('{"a": {"label": "A"}}'))).toBe(doc);
		const masked = maskValue(
			doc,
			auiOptions('{"card": {"mask": "redact"}}')
		) as typeof doc;
		expect(doc).toEqual(copy);
		// What no mask reaches is the same object, not a copy.
		expect(masked.a).toBe(doc.a);
		expect(masked.c).toBe(doc.c);
	});

	const one = (mask: string, v: unknown) =>
		(
			maskValue({ v }, auiOptions(`{"v": {"mask": "${mask}"}}`)) as {
				v: unknown;
			}
		).v;

	it('ends: the last letters and digits, a quarter of them at most 4, separators kept', () => {
		expect(one('ends', '4242 4242 4242 4242')).toBe('•••• •••• •••• 4242');
		expect(one('ends', 'CZ65 0800 0000 1920 0014 5400')).toBe(
			'•••• •••• •••• •••• •••• 5400'
		);
		expect(one('ends', '+420 777 123 456')).toBe('+••• ••• ••• 456');
		// A short code shows next to nothing: never most of a value.
		expect(one('ends', '123456')).toBe('•••••6');
		expect(one('ends', '123')).toBe('•••');
		expect(one('ends', 4242424242424242)).toBe('••••••••••••4242');
	});

	it('prefix: the kind of secret and its first few, then a fixed ending', () => {
		expect(one('prefix', 'sk_live_51Hx9ZqA7bCdEfGh')).toBe('sk_live_51Hx…');
		expect(one('prefix', 'ghp_16C7e42F292c6912E7710c838347Ae178B4a')).toBe(
			'ghp_16C7…'
		);
		expect(one('prefix', 'xoxb-1234-5678-abcdefgh')).toBe('xoxb-1234…');
		// No kind: just the first few; a short one, next to nothing.
		expect(one('prefix', 'a1b2c3d4e5f6g7h8')).toBe('a1b2…');
		expect(one('prefix', 'abc')).toBe('…');
	});

	it('email: the first letter and the domain; anything else redacted', () => {
		expect(one('email', 'zofie.dvorakova@example.com')).toBe(
			'z•••@example.com'
		);
		expect(one('email', 'Ž@x.cz')).toBe('Ž•••@x.cz');
		expect(one('email', 'not an email')).toBe(REDACTED);
		expect(one('email', '@example.com')).toBe(REDACTED);
	});

	it('masking a masked value changes nothing, whatever the mask', () => {
		const samples = [
			'4242 4242 4242 4242',
			'CZ65 0800 0000 1920 0014 5400',
			'+420 777 123 456',
			'123456',
			'123',
			'sk_live_51Hx9ZqA7bCdEfGh',
			'xoxb-1234-5678-abcdefgh',
			'abc',
			'zofie.dvorakova@example.com',
			'not an email',
			4242424242424242
		];
		for (const mask of ['redact', 'ends', 'prefix', 'email'])
			for (const sample of samples) {
				const once = one(mask, sample);
				expect(one(mask, once), `${mask} on ${sample}`).toBe(once);
			}
	});

	it('keeps the number that tells it from another, masked again', () => {
		for (const mask of ['redact', 'ends', 'prefix', 'email'])
			for (const sample of ['4242 4242 4242 4242', 'zofie@example.com']) {
				const numbered = `${one(mask, sample)} (2)`;
				expect(one(mask, numbered)).toBe(numbered);
			}
		// Text that only ends so is masked as any other.
		expect(one('redact', 'Ann (2)')).toBe(REDACTED);
		expect(one('redact', '• Ann (2)')).toBe(REDACTED);
	});

	it('a list or object is redacted whole, whatever the mask', () => {
		for (const mask of ['ends', 'prefix', 'email'])
			expect(one(mask, { card: '4242' })).toBe(REDACTED);
	});

	it.each(['"shuffle"', 'true', '1', '{}'])(
		'hides whole what a mask it doesn’t know is on, %s, and says so',
		(mask) => {
			const read = parseAui(`{"card": {"mask": ${mask}}}`);
			expect(read.auiOptions.card?.mask).toBe('redact');
			expect(read.errors).toHaveLength(1);
		}
	);

	it('takes false for no mask, and says so', () => {
		const read = parseAui('{"card": {"mask": false}}');
		expect(read.auiOptions.card?.mask).toBeUndefined();
		expect(read.errors).toHaveLength(1);
	});
});
