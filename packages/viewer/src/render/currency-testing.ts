/** Holds four orders in two currencies, the rows the amount-in-several-currencies specs share. */
export const mixedCurrencyRows = [
	{ city: 'Prague', amount: 900, currency: 'CZK' },
	{ city: 'Prague', amount: 20, currency: 'EUR' },
	{ city: 'Brno', amount: 30, currency: 'CZK' },
	{ city: 'Brno', amount: 50, currency: 'EUR' }
];

/** Holds five orders in two currencies, three of them in Prague. */
export const mixedCurrencyOrders = [
	{ city: 'Prague', amount: 900, currency: 'CZK' },
	{ city: 'Prague', amount: 20, currency: 'EUR' },
	{ city: 'Prague', amount: 30, currency: 'CZK' },
	{ city: 'Prague', amount: 50, currency: 'EUR' },
	{ city: 'Brno', amount: 40, currency: 'EUR' }
];

/** Holds what `mixedCurrencyRows` grouped by city measure in euros alone, in the groups' order. */
export const euroGroupMeasures = [
	{ value: 20, text: '€20.00' },
	{ value: 50, text: '€50.00' }
];
