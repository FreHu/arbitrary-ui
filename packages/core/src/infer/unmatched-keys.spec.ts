import { describe, expect, it } from 'vitest';
import type { AuiOptions } from './aui';
import { unmatchedKeys } from './unmatched-keys';
import { parseResponse } from './wire';

describe('unmatchedKeys', () => {
	// A bank statement: its key;value lines above the table, as a bank writes them.
	const statement = parseResponse(
		'account;2900123456/2010\ncurrency;EUR\n\nDate;Amount;Counterparty\n01.07.2026;-59,21;Café\n02.07.2026;-42,68;Market\n',
		'statement.csv'
	).value;

	it('names a key that matches no field, with the field that differs only in case', () => {
		expect(unmatchedKeys(['amount'], statement, {})).toEqual([
			{ name: 'amount', suggestion: 'Amount' }
		]);
	});

	it('names one a typo away, and one close to nothing without a suggestion', () => {
		expect(unmatchedKeys(['Ammount', 'zzz'], statement, {})).toEqual([
			{ name: 'Ammount', suggestion: 'Amount' },
			{ name: 'zzz' }
		]);
	});

	it('takes a field at any depth, a path that leads somewhere, and "$"', () => {
		expect(
			unmatchedKeys(
				[
					'Amount',
					'currency',
					'$',
					'$.rows',
					'$.rows[].Amount',
					'rows[0].Date',
					'$.*'
				],
				statement,
				{}
			)
		).toEqual([]);
	});

	it('names a path that leads nowhere, with the path to the closest field where its table is there', () => {
		expect(
			unmatchedKeys(
				['$.rows[].amount', '$.lines[].Amount', 'rows[9].Date'],
				statement,
				{}
			)
		).toEqual([
			{ name: '$.rows[].amount', suggestion: '$.rows[].Amount' },
			{ name: '$.lines[].Amount' },
			{ name: 'rows[9].Date' }
		]);
	});

	it('takes the columns the options add as fields: computed and converted ones', () => {
		const options = {
			'$.rows': { compute: { double: 'Amount * 2' } },
			Amount: { convert: { to: 'CZK', rates: { EUR: 25 } } }
		} as unknown as AuiOptions;
		expect(
			unmatchedKeys(
				['double', '$.rows[].double', 'Amount_CZK'],
				statement,
				options
			)
		).toEqual([]);
	});
});
