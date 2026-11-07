import { describe, expect, it } from 'vitest';
import { parseHints } from './hints';
import { maskValue, REDACTED } from './mask';

const hints = (text: string) => parseHints(text).hints;

describe('maskValue', () => {
	it('masks a field by its name, at any depth, and nothing beside it', () => {
		const doc = {
			owner: { name: 'Ann', card: '4242 4242 4242 4242' },
			payments: [
				{ card: '5555 5555 5555 4444', amount: 12 },
				{ card: '4000 0566 5566 5556', amount: 7 }
			]
		};
		expect(maskValue(doc, hints('{"card": {"mask": "redact"}}'))).toEqual({
			owner: { name: 'Ann', card: REDACTED },
			payments: [
				{ card: REDACTED, amount: 12 },
				{ card: REDACTED, amount: 7 }
			]
		});
	});

	it('masks by path only where the path says', () => {
		const doc = {
			users: [{ email: 'ann@example.com' }],
			support: { email: 'help@example.com' }
		};
		expect(
			maskValue(doc, hints('{"$.users[].email": {"mask": "redact"}}'))
		).toEqual({
			users: [{ email: REDACTED }],
			support: { email: 'help@example.com' }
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
		expect(maskValue(doc, hints('{"secret": {"mask": "redact"}}'))).toEqual([
			{ secret: REDACTED },
			{ secret: REDACTED },
			{ secret: null },
			{ secret: '' },
			{ secret: REDACTED },
			{ secret: REDACTED }
		]);
	});

	it('leaves the value as it was: untouched without a mask, and never changed in place', () => {
		const doc = { a: { b: 1 }, card: 'x', c: [{ d: 2 }] };
		const copy = structuredClone(doc);
		expect(maskValue(doc, hints('{"a": {"label": "A"}}'))).toBe(doc);
		const masked = maskValue(
			doc,
			hints('{"card": {"mask": "redact"}}')
		) as typeof doc;
		expect(doc).toEqual(copy);
		// What no mask reaches is the same object, not a copy.
		expect(masked.a).toBe(doc.a);
		expect(masked.c).toBe(doc.c);
	});

	it('takes only masks it knows', () => {
		const { hints: h, errors } = parseHints('{"card": {"mask": "shuffle"}}');
		expect(h.card?.mask).toBeUndefined();
		expect(errors).toHaveLength(1);
	});
});
