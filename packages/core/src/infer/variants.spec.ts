import { describe, expect, it } from 'vitest';
import { matchVariants } from './variants';

const payments = {
	type: 'array',
	items: {
		properties: {
			id: { type: 'string' },
			method: {
				oneOf: [
					{ $ref: '#/$defs/card' },
					{ $ref: '#/$defs/BankTransfer' },
					{
						title: 'PayPal',
						description: 'Paid from a PayPal account',
						properties: { email: { type: 'string' } },
						required: ['email'],
						additionalProperties: false
					}
				]
			}
		}
	},
	$defs: {
		card: {
			type: 'object',
			required: ['type', 'last4'],
			properties: {
				type: { const: 'card' },
				brand: { type: 'string' },
				last4: { type: 'string' }
			}
		},
		BankTransfer: {
			type: 'object',
			required: ['iban'],
			properties: { iban: { type: 'string' } },
			additionalProperties: false
		}
	}
};

describe('matchVariants', () => {
	it('names each value under a oneOf with the branches it matches, and what each branch says of itself', () => {
		const v = matchVariants(
			[
				{
					id: 'a',
					method: {
						type: 'card',
						brand: 'visa',
						last4: '4242'
					}
				},
				{ id: 'b', method: { iban: 'CZ65' } },
				{ id: 'c', method: { email: 'jo@example.com' } },
				{ id: 'd', method: { type: 'cash' } }
			],
			payments
		);
		expect(v.choices).toEqual([
			{
				branches: [
					{
						tag: { key: 'type', value: 'card' },
						ref: 'card',
						type: 'object',
						fields: ['type', 'brand', 'last4']
					},
					{
						ref: 'BankTransfer',
						type: 'object',
						fields: ['iban']
					},
					{
						title: 'PayPal',
						description: 'Paid from a PayPal account',
						fields: ['email']
					}
				]
			}
		]);
		expect(v.matches).toEqual([
			{
				path: [0, 'method'],
				choice: 0,
				matched: [0]
			},
			{
				path: [1, 'method'],
				choice: 0,
				matched: [1]
			},
			{
				path: [2, 'method'],
				choice: 0,
				matched: [2]
			},
			{
				path: [3, 'method'],
				choice: 0,
				matched: []
			}
		]);
	});

	it('finds the forms that overlap: a value that fits two branches matches both', () => {
		const v = matchVariants(
			{ x: { a: 1 } },
			{
				properties: {
					x: {
						oneOf: [
							{ properties: { a: { type: 'number' } } },
							{ properties: { b: { type: 'number' } } }
						]
					}
				}
			}
		);
		expect(v.matches).toEqual([
			{
				path: ['x'],
				choice: 0,
				matched: [0, 1]
			}
		]);
	});

	it('goes on into the branch a value matches', () => {
		const v = matchVariants(
			{ event: { type: 'refund', data: { reason: { code: 7 } } } },
			{
				properties: {
					event: {
						oneOf: [
							{
								properties: {
									type: { const: 'refund' },
									data: {
										properties: {
											reason: {
												oneOf: [{ required: ['code'] }, { required: ['text'] }]
											}
										}
									}
								},
								required: ['type']
							},
							{ properties: { type: { const: 'charge' } }, required: ['type'] }
						]
					}
				}
			}
		);
		expect(v.matches.map((m) => [m.path, m.matched])).toEqual([
			[['event'], [0]],
			[['event', 'data', 'reason'], [0]]
		]);
	});

	it('leaves alone the oneOfs that are no choice of forms: named words, or a type that may be null', () => {
		const v = matchVariants(
			{
				st: 'P',
				n: null,
				m: 2
			},
			{
				properties: {
					st: { oneOf: [{ const: 'P', title: 'Paid' }, { const: 'S' }] },
					n: { oneOf: [{ type: 'number' }, { type: 'null' }] },
					m: { oneOf: [{ type: 'number' }, { type: 'null' }] }
				}
			}
		);
		expect(v.matches).toEqual([]);
	});

	it('follows references into the files beside the schema', () => {
		const v = matchVariants(
			{ pay: { iban: 'X' } },
			{
				properties: {
					pay: {
						oneOf: [
							{ $ref: 'defs.json#/$defs/Card' },
							{ $ref: 'defs.json#/$defs/Bank' }
						]
					}
				}
			},
			{
				'defs.json': {
					$defs: {
						Card: { required: ['last4'] },
						Bank: { title: 'Bank transfer', required: ['iban'] }
					}
				}
			}
		);
		expect(v.choices[0].branches.map((b) => b.title ?? b.ref)).toEqual([
			'Card',
			'Bank transfer'
		]);
		expect(v.matches).toEqual([
			{
				path: ['pay'],
				choice: 0,
				matched: [1]
			}
		]);
	});
});
