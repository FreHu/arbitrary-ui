import { describe, expect, it } from 'vitest';
import { odataColumns } from './odata';
import { rowsOf } from './testing';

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
