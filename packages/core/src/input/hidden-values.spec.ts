import { describe, expect, it } from 'vitest';
import { HiddenValues } from './hidden-values';

/** Holds what masking the city and the card of a customer hid. */
const hiding = () => {
	const h = new HiddenValues();
	h.add(
		{ id: 7, city: 'Praha', card: '4242 4242 4242 4242', code: 12 },
		{ id: 7, city: '••••••••', card: '•••• •••• •••• 4242', code: '••••••••' }
	);
	return h;
};

describe('HiddenValues', () => {
	it('leaves what lists a masked column’s values out of its options, and the rest as written', () => {
		expect(
			hiding().inOptions({
				city: { mask: 'redact', values: { P: 'Praha' }, label: 'City' },
				status: { values: { P: 'Paid' } },
				$: { notes: { Praha: 'Moved' }, compute: { due: 'code * 2' } }
			})
		).toEqual({
			city: { mask: 'redact', label: 'City' },
			status: { values: { P: 'Paid' } },
			$: { notes: { '••••••••': 'Moved' }, compute: { due: 'code * 2' } }
		});
	});

	it('writes the mask for an item’s key that is a hidden value, but not for a short number', () => {
		const notes = { Praha: 'Moved', 12: 'Twelve' };
		expect(
			hiding().inOptions({
				$: {
					notes,
					expected: {
						Praha: { city: { from: 1, to: 2 }, id: { from: 1, to: 2 } }
					}
				}
			})
		).toEqual({
			$: {
				notes: { '••••••••': 'Moved', 12: 'Twelve' },
				expected: { '••••••••': { id: { from: 1, to: 2 } } }
			}
		});
	});

	it('leaves a value written anywhere else: a mask belongs to its field', () => {
		const h = hiding();
		const text =
			'{ "files": [{ "note": { "description": "Praha", "values": { "a": "Praha" } } }] }';
		expect(h.inAuiText(text)).toBe(text);
		expect(h.inAuiText('{ "a": ')).toBeUndefined();
	});

	it('takes every field inside a structure masked whole for a masked one', () => {
		const people = [{ email: 'a@b.cz' }];
		const options = { email: { values: { 'a@b.cz': 'Ann' }, label: 'Mail' } };
		for (const [value, shown] of [
			[{ people }, { people: '••••••••' }],
			[{ people }, '••••••••']
		]) {
			const h = new HiddenValues();
			h.add(value, shown);
			expect(h.inOptions(options)).toEqual({ email: { label: 'Mail' } });
		}
	});
});
