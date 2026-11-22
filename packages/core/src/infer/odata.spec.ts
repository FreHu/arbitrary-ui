import { describe, expect, it } from 'vitest';
import { odataColumns } from './odata';
import { EN_UTC, rowsOf } from './testing';
import { formatValue } from './values';

/** Holds an order as OData v2 sends one (SAP Gateway, SharePoint): metadata, data, a deferred relation. */
const v2 = (id: number, type = 'Shop.Order') => ({
	__metadata: { uri: `https://shop.example.com/odata/Orders(${id})`, type },
	OrderID: id,
	Customer: 'Contoso Ltd',
	Items: {
		__deferred: { uri: `https://shop.example.com/odata/Orders(${id})/Items` }
	}
});

const columnsOf = (rows: Record<string, unknown>[]) => [
	...new Set(rows.flatMap((r) => Object.keys(r)))
];
const odata = (rows: Record<string, unknown>[]) =>
	odataColumns(rowsOf(rows), columnsOf(rows));

describe("OData's own fields", () => {
	it('v2: the metadata and a relation left out, not the data', () => {
		expect(odata([v2(1), v2(2)])).toEqual(['__metadata', 'Items']);
	});
	it('v4 and v3 annotations, on the record and on a relation', () => {
		const row = (id: number) => ({
			'@odata.id': `Orders(${id})`,
			'@odata.etag': 'W/"1"',
			'@odata.type': '#Shop.Order',
			OrderID: id,
			'Items@odata.navigationLink': `Orders(${id})/Items`,
			'odata.editLink': `Orders(${id})`
		});
		expect(odata([row(1), row(2)])).toEqual([
			'@odata.id',
			'@odata.etag',
			'@odata.type',
			'Items@odata.navigationLink',
			'odata.editLink'
		]);
	});
	it('a relation that was expanded is data', () => {
		const rows = [
			{ ...v2(1), Items: { results: [{ Sku: 'A-1' }] } },
			{ ...v2(2), Items: { results: [] } }
		];
		expect(odata(rows)).toEqual(['__metadata']);
	});
	it("the record's type stays when rows differ in it: a mixed collection", () => {
		expect(odata([v2(1, 'Shop.Person'), v2(2, 'Shop.Employee')])).toEqual([
			'Items'
		]);
		const v4 = (type: string) => ({ '@odata.type': type, Name: 'Ana' });
		expect(odata([v4('#Shop.Person'), v4('#Shop.Employee')])).toEqual([]);
	});
	it('fields that merely look like it are data', () => {
		const row = (source: string, email: string) => ({
			metadata: { source },
			odata_version: '4.0',
			email
		});
		const rows = [row('import', 'a@b.cz'), row('form', 'c@d.cz')];
		expect(odata(rows)).toEqual([]);
	});
});

describe('values an OData v2 record writes as text', () => {
	// A SAP Gateway sales order: decimals and times as strings, typed only in its $metadata.
	const order = {
		__metadata: { uri: "SalesOrderSet('0500000101')", type: 'ZSD.SalesOrder' },
		SalesOrderID: '0500000101',
		CurrencyCode: 'EUR',
		GrossAmount: '25867.03',
		Freight: '32.3800',
		Quantity: '12.000',
		Ratio: '1.5E+10',
		PostalCode: '44087',
		Extension: '5467',
		DeliveryTime: 'PT14H30M00S'
	};
	const read = (key: keyof typeof order, parent: unknown = order) =>
		formatValue(key, order[key], parent, EN_UTC);

	it('a decimal is a number, its digits as written; an amount with its currency', () => {
		expect(read('Freight')).toMatchObject({ kind: 'number', text: '32.3800' });
		expect(read('Quantity')).toMatchObject({ kind: 'number', text: '12.000' });
		expect(read('Ratio').kind).toBe('number');
		// As the same amount written as a number reads beside its currency.
		expect(read('GrossAmount')).toEqual(
			formatValue('GrossAmount', 25867.03, order, EN_UTC)
		);
		expect(formatValue('Total', '25867.03', order, EN_UTC)).toEqual(
			formatValue('Total', 25867.03, order, EN_UTC)
		);
	});
	it('an ID, a code and digits without a point stay as written: Int64 and text look the same', () => {
		expect(read('SalesOrderID').text).toBe('0500000101');
		expect(read('PostalCode').kind).not.toBe('number');
		expect(read('Extension').kind).not.toBe('number');
	});
	it('Edm.Time is the time of day it is', () => {
		expect(read('DeliveryTime')).toMatchObject({
			kind: 'plain',
			text: '14:30:00'
		});
	});
	it('outside an OData record the same text reads as before', () => {
		const plain = { ...order, __metadata: undefined };
		expect(read('Freight', plain).kind).not.toBe('number');
		expect(read('DeliveryTime', plain).kind).toBe('duration');
	});
});
