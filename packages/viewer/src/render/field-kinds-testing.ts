/** Holds an order with a field of each kind, which the field-kind specs read. */
export const order = {
	orderId: 'ORD-5000',
	name: 'Ann Novak',
	markdownDescription: 'Ships **today**',
	placedAt: '2026-04-13T18:28:47.376Z',
	paid: true,
	status: 'delivered',
	email: 'ann.novak@example.com',
	website: 'https://example.com/orders/5000',
	placedFrom: '203.0.113.7',
	quantity: 3,
	amount: 387,
	currency: 'EUR',
	deliveryTime: 'PT36H',
	customer: { city: 'Brno', country: 'CZ' },
	tags: ['gift', 'express'],
	notes: null
};

/** Holds each of the order's fields' kind, as its icon shows it; `notes` is empty and shows none. */
export const EXPECTED = {
	orderId: 'id',
	name: 'text',
	markdownDescription: 'markdown',
	placedAt: 'date',
	paid: 'boolean',
	status: 'chip',
	email: 'email',
	website: 'link',
	placedFrom: 'ip',
	quantity: 'number',
	amount: 'money',
	currency: 'chip',
	deliveryTime: 'duration',
	customer: 'object',
	tags: 'list'
};
