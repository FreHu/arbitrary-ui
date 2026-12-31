import { describe, expect, it } from 'vitest';
import { masked } from './as-shown';
import { pathPattern, type AuiOptions, type FieldOptions } from './aui';
import { stringify } from './json';
import { madeUpToken } from './token-testing';
import { unmatchedKeys } from './unmatched-keys';
import { unusedMasks } from './unused-masks';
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

describe('a key on a field inside a text of JSON', () => {
	const inner = { email: 'ann@example.com', lines: [{ qty: 5 }], n: 1 };
	const rows = [{ id: 1, payload: stringify(inner) }];
	const on = (options: FieldOptions, key = 'email') =>
		unmatchedKeys([key], rows, { [key]: options });

	it.each<FieldOptions>([
		{ mask: 'email' },
		{ label: 'E-mail' },
		{ format: 'text' },
		{ values: { a: 'b' } },
		{ hidden: true },
		{ aggregate: 'count' },
		{ separator: ';', label: 'E-mail' }
	])('matches for %o, which acts there', (options) => {
		expect(on(options)).toEqual([]);
		expect(on(options, '$[].payload.email')).toEqual([]);
	});

	it('matches for a table there', () => {
		const at = '$[].payload.lines';
		expect(on({ pageSize: 5 }, at)).toEqual([]);
		expect(on({ compute: { double: 'qty * 2' } }, at)).toEqual([]);
	});

	it.each<FieldOptions>([{ separator: ';' }, { sourceDecimalSeparator: ',' }])(
		'matches nothing for %o, which reads the file’s own texts alone',
		(options) => {
			expect(on(options)).toEqual([{ name: 'email' }]);
			expect(on(options, 'payload')).toEqual([]);
		}
	);

	it('is named where it is misspelt, with the closest field there', () => {
		const label = { label: 'E-mail' };
		expect(on(label, 'emial')).toEqual([
			{ name: 'emial', suggestion: 'email' }
		]);
		expect(on(label, '$[].payload.emial')).toEqual([
			{ name: '$[].payload.emial', suggestion: '$[].payload.email' }
		]);
	});

	it('keeps the order the keys were given in', () => {
		expect(
			unmatchedKeys(['zz', '$.yy', 'email', 'xx'], rows, {
				zz: { separator: ';' }
			}).map((k) => k.name)
		).toEqual(['zz', '$.yy', 'xx']);
	});
});

describe('a key whose mask hides something', () => {
	const inner = { email: 'ann@example.com', deep: { list: [{ card: 41 }] } };
	const text = stringify(inner);
	const doc = {
		plain: inner,
		rows: [{ json: text }, { json: 'no JSON' }],
		base64: btoa(text),
		cut: text.slice(0, -3),
		token: madeUpToken(),
		twice: stringify({ again: text }),
		'odd name': [[inner]]
	};
	/** Lists each key and index that may name something in `doc`, its texts' fields among them. */
	const steps = [
		...['plain', 'rows', 'base64', 'cut', 'token', 'twice', 'odd name'],
		...['json', 'again', 'email', 'deep', 'list', 'card', 'sub', 'alg']
	];

	it('is named by neither check, wherever maskValue masks', () => {
		const hides = (key: string) =>
			masked(doc, { [key]: { mask: 'redact' } }) !== doc;
		const keys = steps.filter(hides);
		// Each path that hides something, a step longer each time.
		let paths: (string | number)[][] = [[]];
		while (paths.length) {
			paths = paths
				.flatMap((p) => [...steps, 0, 1].map((s) => [...p, s]))
				.filter((p) => hides(pathPattern(p)));
			keys.push(...paths.map((p) => pathPattern(p)));
		}
		expect(keys).toEqual(
			expect.arrayContaining([
				'card',
				'alg',
				'$.rows[0].json.deep.list[0].card',
				'$.twice.again.email'
			])
		);
		const masks = Object.fromEntries(
			keys.map((k) => [k, { mask: 'redact' as const }])
		);
		expect(unmatchedKeys(keys, doc, masks)).toEqual([]);
		expect(unusedMasks(keys, doc, masks)).toEqual([]);
		// By `[]` for each index too.
		const each = keys.map((k) => k.replace(/\[\d\]/g, '[]'));
		expect(unmatchedKeys(each, doc, {})).toEqual([]);
	});
});

it('takes a column of two lists compared as a place, only where they show as one table', () => {
	const lists = { a: [{ id: 1, city: 'Brno' }], b: [{ id: 1, town: 'Brno' }] };
	const keys = ['$[].city', '$[].town', '$[].cty', '$[].id.x'];
	const left = (options: AuiOptions) =>
		unmatchedKeys(keys, lists, options).map((k) => k.name);
	expect(left({ $: { view: 'diff' } })).toEqual(['$[].cty', '$[].id.x']);
	expect(left({ $: { view: 'pivot' } })).toEqual(keys);
});
