import { describe, expect, it } from 'vitest';
import { listOf, t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
import { KEY_COLUMN, REST, columnKey } from '@arbitrary-ui/core/infer/shape';
import { cols, rowsOf } from '@arbitrary-ui/core/infer/infer-testing';
import { withConversions } from '@arbitrary-ui/core/infer/values/convert';
import { withAddedColumns } from '@arbitrary-ui/core/infer/added-columns';
import {
	hiddenAtStart,
	hiddenColumnsTitle,
	optionsForColumn,
	inReaderOrder,
	orderFromOptions,
	mixedChipColumns,
	pinnedToEdges,
	rareColumns,
	type OptionsContext,
	type PinSide
} from './table-columns';

describe('rare columns', () => {
	it('a column few rows fill starts hidden; in a short table nothing is rare', () => {
		const rows = rowsOf(
			Array.from({ length: 60 }, (_, i) => ({
				version: '1.0.0',
				...(i < 2 && { cpu: 'x64' })
			}))
		);
		const columns = cols('version', 'cpu');
		expect(rareColumns(rows, columns)).toEqual(['cpu']);
		expect(rareColumns(rows.slice(0, 20), columns)).toEqual([]);
	});
	it('a column no row fills starts hidden in any table of two rows or more', () => {
		const rows = rowsOf([
			{ name: 'a.png', camera: '' },
			{ name: 'b.png', camera: null }
		]);
		const columns = cols('name', 'camera');
		expect(rareColumns(rows, columns)).toEqual(['camera']);
		expect(rareColumns(rows.slice(0, 1), columns)).toEqual([]);
	});
});

describe('columns hidden at the start', () => {
	const rows = rowsOf(
		Array.from({ length: 60 }, (_, i) => ({
			'@odata.etag': 'W/"1"',
			msg: 'ok',
			...(i < 2 && { err: 'timeout' })
		}))
	);
	const columns = cols('@odata.etag', 'msg', 'err');

	it('are the rare ones and OData’s own fields', () => {
		expect(hiddenAtStart(rows, columns, false)).toEqual(
			new Set(['@odata.etag', 'err'])
		);
	});

	it('in a log, leave out the rare ones: one is often what it was opened for', () => {
		expect(hiddenAtStart(rows, columns, true)).toEqual(
			new Set(['@odata.etag'])
		);
	});
});

describe('the columns button’s tooltip', () => {
	const fields = (n: number) =>
		Array.from({ length: n }, (_, i) => `Field${i + 1}`);
	const hidden = (columns: string[]) =>
		t('table.chooseColumnsHidden', {
			columns: listOf(columns, 'conjunction')
		});

	it('names every hidden column up to eleven: “1 more” would take as long', () => {
		expect(hiddenColumnsTitle(['City', 'Fax'], String)).toBe(
			hidden(['City', 'Fax'])
		);
		expect(hiddenColumnsTitle(fields(11), String)).toBe(hidden(fields(11)));
	});

	it('past that, names ten and counts the rest', () => {
		expect(hiddenColumnsTitle(fields(14), (n) => `#${n}`)).toBe(
			hidden([
				...fields(10),
				t('table.chooseColumnsMore', { n: '#4', count: 4 })
			])
		);
	});

	it('says nothing while every column shows', () => {
		expect(hiddenColumnsTitle([], String)).toBeUndefined();
	});
});

const context = (o: Partial<OptionsContext> = {}): OptionsContext => ({
	pivot: undefined,
	format: { locale: 'en-US' },
	base: () => undefined,
	resolve: () => undefined,
	mixedChips: new Set(),
	dateStyle: () => undefined,
	convertedFrom: new Map(),
	conversions: new Map(),
	...o
});

describe('column order', () => {
	it('pulled-up fields follow their root column', () => {
		expect(
			withAddedColumns(
				cols('id', 'customer', 'total'),
				cols('customer.name', 'lines[]:count')
			)
		).toEqual(cols('id', 'customer', 'customer.name', 'total'));
	});

	it('a converted column follows its source, also when the rows carried it already', () => {
		const converted = new Map([['amount', columnKey('amount_EUR')]]);
		expect(
			withConversions(cols('amount', 'amount_EUR', 'currency'), converted)
		).toEqual(cols('amount', 'amount_EUR', 'currency'));
		expect(withConversions(cols('amount', 'currency'), converted)).toEqual(
			cols('amount', 'amount_EUR', 'currency')
		);
	});

	it('a columns option orders and limits them, key column first, conversions kept', () => {
		const all = [KEY_COLUMN, ...cols('a', 'b', 'amount', 'amount_EUR')];
		const converted = new Map([['amount', columnKey('amount_EUR')]]);
		expect(
			orderFromOptions(all, cols('amount', 'a', 'nope'), converted)
		).toEqual([KEY_COLUMN, ...cols('amount', 'amount_EUR', 'a')]);
		expect(orderFromOptions(all, undefined, converted)).toBe(all);
	});

	it('"..." stands for the columns not named: those before it lead, plain ones after it trail, worked-out ones stay beside their source', () => {
		const all = [
			KEY_COLUMN,
			...cols(
				'id',
				'customer',
				'customer.name',
				'amount',
				'amount_EUR',
				'notes'
			)
		];
		const converted = new Map([['amount', columnKey('amount_EUR')]]);
		const workedOut = new Set(cols('customer.name'));
		const order = (...named: string[]) =>
			orderFromOptions(all, cols(...named), converted, workedOut);
		expect(order('amount', '...')).toEqual([
			KEY_COLUMN,
			...cols(
				'amount',
				'amount_EUR',
				'id',
				'customer',
				'customer.name',
				'notes'
			)
		]);
		expect(order('...', 'notes', 'customer.name')).toEqual([
			KEY_COLUMN,
			...cols(
				'id',
				'customer',
				'customer.name',
				'amount',
				'amount_EUR',
				'notes'
			)
		]);
		// Without "...", the list is the only columns.
		expect(order('notes', 'id')).toEqual([KEY_COLUMN, ...cols('notes', 'id')]);
		// Only the first "..." counts, and a column named again shows once, where first named.
		expect(order('notes', '...', 'id', '...', 'notes')).toEqual([
			KEY_COLUMN,
			...cols(
				'notes',
				'customer',
				'customer.name',
				'amount',
				'amount_EUR',
				'id'
			)
		]);
		expect(order('id', 'id', 'amount')).toEqual([
			KEY_COLUMN,
			...cols('id', 'amount', 'amount_EUR')
		]);
	});

	it('"..." stays the rest where the data has a field of that name, which shows among them', () => {
		const all = [KEY_COLUMN, ...cols('id', 'name', 'city', '...', '…')];
		expect(orderFromOptions(all, [...cols('city'), REST], new Map())).toEqual([
			KEY_COLUMN,
			...cols('city', 'id', 'name', '...', '…')
		]);
	});

	it('columns pinned at the start lead and those pinned at the end trail, in their own order', () => {
		const sides = new Map<string, PinSide>([
			['d', 'end'],
			['c', 'start'],
			['a', 'start'],
			['b', 'end']
		]);
		expect(
			pinnedToEdges(cols('a', 'b', 'c', 'd', 'e'), (c) => sides.get(c))
		).toEqual(cols('a', 'c', 'e', 'b', 'd'));
	});
});

describe('mixed chips', () => {
	it('a status with the occasional long message reads as text throughout', () => {
		const rows = rowsOf([
			{ status: 'paid', note: 'ok' },
			{
				status: 'failed: the card was declined by the issuing bank, try another'
			}
		]);
		expect(
			mixedChipColumns(rows, cols('status', 'note'), () => undefined, {})
		).toEqual(new Set(['status']));
	});
});

describe('column options', () => {
	const base: Record<string, FieldOptions> = { status: { label: 'State' } };

	it('a mixed chip column gets the text format unless an option picked one; date styles apply', () => {
		const o = context({
			base: (c) => base[c],
			mixedChips: new Set(['status', 'created']),
			dateStyle: (c) => (c === 'created' ? 'relative' : undefined)
		});
		expect(optionsForColumn(columnKey('status'), o)).toEqual({
			label: 'State',
			format: 'text'
		});
		expect(optionsForColumn(columnKey('created'), o)).toEqual({
			format: 'text',
			dateFormat: 'relative'
		});
	});

	it('in a pivot the key column is plain, translations are languages, other columns names', () => {
		expect(optionsForColumn(KEY_COLUMN, context({ pivot: 'missing' }))).toEqual(
			{
				format: 'plain',
				label: 'Key'
			}
		);
		expect(
			optionsForColumn(columnKey('fr'), context({ pivot: 'missing' }))
		).toEqual({
			label: 'French (fr)'
		});
		expect(
			optionsForColumn(columnKey('prod'), context({ pivot: 'differs' }))
		).toEqual({
			label: 'prod'
		});
	});

	it('a converted column is money in the target currency, named after its source', () => {
		const o = context({
			base: (c) =>
				c === 'amount' ? { decimals: 0, aggregate: 'sum' } : undefined,
			convertedFrom: new Map([['amount_EUR', 'amount']]),
			conversions: new Map([['amount', { to: 'eur', rate: 'fx' }]])
		});
		expect(optionsForColumn(columnKey('amount_EUR'), o)).toEqual({
			label: 'Amount (EUR)',
			format: 'money',
			currency: 'EUR',
			decimals: 0,
			aggregate: 'sum'
		});
	});
});

describe('inReaderOrder', () => {
	const c = (...keys: string[]) => keys.map(columnKey);

	it('keeps the columns as given without an order', () => {
		expect(inReaderOrder(c('a', 'b'), undefined)).toEqual(c('a', 'b'));
	});

	it('puts the columns the order names first, then the rest in their own order', () => {
		expect(inReaderOrder(c('a', 'b', 'c', 'd'), ['c', 'a'])).toEqual(
			c('c', 'a', 'b', 'd')
		);
	});

	it('skips names the table no longer has, and adds a column it has since', () => {
		expect(inReaderOrder(c('a', 'b', 'new'), ['b', 'gone', 'a'])).toEqual(
			c('b', 'a', 'new')
		);
	});
});
