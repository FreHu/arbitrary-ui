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
	/** Gives a label as the options say it under the masks: any text of theirs reads the same way. */
	const said = (label: string) => hiding().inOptions({ a: { label } }).a.label;

	it('writes the mask over whole values in a text, and leaves a part of a word', () => {
		expect(said('Praha, Prahana (4242 4242 4242 4242)')).toBe(
			'••••••••, Prahana (•••• •••• •••• 4242)'
		);
		expect(said('nothing here')).toBe('nothing here');
	});

	it('leaves out short numbers, which are in many a formula', () => {
		expect(said('price * 12')).toBe('price * 12');
	});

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

	it('keeps an aui file as written where it names none, its entries included', () => {
		const h = hiding();
		const text = '{ "files": [{ "match": "*.csv", "id": { "label": "ID" } }] }';
		expect(h.inAuiText(text)).toBe(text);
		expect(
			h.inAuiText('{ "files": [{ "note": { "description": "Praha" } }] }')
		).not.toContain('Praha');
		expect(h.inAuiText('{ "a": ')).toBeUndefined();
	});

	it('leaves a masked field’s examples and codes out of a schema, where it points too', () => {
		const schema = {
			properties: {
				city: { $ref: '#/$defs/City' },
				code: { oneOf: [{ const: 12, title: 'Twelve' }], title: 'Code' },
				id: { examples: [1] }
			},
			$defs: { City: { type: 'string', enum: ['Brno'], title: 'City' } }
		};
		expect(JSON.parse(hiding().inSchemaText(JSON.stringify(schema))!)).toEqual({
			properties: {
				city: { $ref: '#/$defs/City' },
				code: { title: 'Code' },
				id: { examples: [1] }
			},
			$defs: { City: { type: 'string', title: 'City' } }
		});
	});
});
