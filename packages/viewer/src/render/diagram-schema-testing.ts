// Holds the orders and the schema the Diagram's schema overlay specs share.

/** Lists orders: one with a gift note the schema doesn't name, one paid by transfer, a negative amount. */
export const orders = [
	{
		id: 1,
		status: 'paid',
		amount: 49.9,
		currency: 'EUR',
		payment: { method: 'card', last4: '4242' },
		giftNote: 'Hi'
	},
	{
		id: 2,
		status: 'shipped',
		amount: 12.5,
		currency: 'EUR',
		payment: { method: 'transfer', iban: 'CZ65' }
	},
	{
		id: 3,
		status: 'paid',
		amount: -5,
		payment: { method: 'card', last4: '1881' }
	}
];

const form = (title: string, method: string, field: string) => ({
	title,
	type: 'object',
	required: ['method', field],
	properties: { method: { const: method }, [field]: { type: 'string' } }
});

/** Holds the schema of `orders`: a status list, a range, a `oneOf` of payment forms, a field no order has. */
export const ordersSchema = JSON.stringify({
	type: 'array',
	items: {
		type: 'object',
		required: ['id', 'status', 'amount', 'currency'],
		properties: {
			id: { type: 'integer' },
			status: {
				enum: ['pending', 'paid', 'shipped', 'delivered', 'refunded']
			},
			amount: { type: 'number', minimum: 0, maximum: 10000 },
			currency: { enum: ['EUR', 'CZK', 'USD'] },
			coupon: { type: 'string' },
			payment: {
				oneOf: [
					form('Card', 'card', 'last4'),
					form('Bank transfer', 'transfer', 'iban'),
					form('PayPal', 'paypal', 'email')
				]
			}
		},
		additionalProperties: false
	}
});
