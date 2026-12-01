import { describe, expect, it } from 'vitest';
import { odataColumns } from './odata';
import { EN_UTC, rowsOf } from '../infer-testing';
import { formatValue } from '../values';
import { normalize } from './normalize';
import { parseXml } from './xml';
import { writtenAt } from '../values/written-digits';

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

describe("OData's Atom feed as records", () => {
	// Two orders as OData v2's Atom writes them: the first with its lines and customer expanded.
	const entry = (
		id: number,
		links: string
	) => `<entry m:etag="W/&quot;${id}&quot;">
    <id>https://shop.example.com/odata/Orders(${id})</id>
    <category term="Shop.Order" scheme="http://schemas.microsoft.com/ado/2007/08/dataservices/scheme" />
    <link rel="edit" title="Order" href="Orders(${id})" />
    ${links}
    <title /><updated>2026-11-22T10:00:00Z</updated><author><name /></author>
    <content type="application/xml"><m:properties>
      <d:OrderID m:type="Edm.Int32">${id}</d:OrderID>
      <d:Freight m:type="Edm.Decimal">32.3800</d:Freight>
    </m:properties></content>
  </entry>`;
	const related = (name: string, inner = '') =>
		`<link rel="http://schemas.microsoft.com/ado/2007/08/dataservices/related/${name}" title="${name}" href="Orders(1)/${name}">${inner}</link>`;
	const line = (sku: string) =>
		`<entry><id>https://shop.example.com/odata/Lines('${sku}')</id><content type="application/xml"><m:properties><d:Sku>${sku}</d:Sku><d:Price m:type="Edm.Decimal">9.90</d:Price></m:properties></content></entry>`;
	const feed = `<feed xmlns="http://www.w3.org/2005/Atom" xmlns:d="http://schemas.microsoft.com/ado/2007/08/dataservices" xmlns:m="http://schemas.microsoft.com/ado/2007/08/dataservices/metadata">
  <id>https://shop.example.com/odata/Orders</id><title type="text">Orders</title>
  ${entry(1, related('Lines', `<m:inline><feed>${line('A-1')}${line('B-2')}</feed></m:inline>`) + related('Customer', '<m:inline />'))}
  ${entry(2, related('Lines') + related('Customer'))}
</feed>`;
	const doc = normalize(parseXml(feed).value) as {
		feed: { entry: Record<string, unknown>[] };
	};
	const [first, second] = doc.feed.entry;

	it("an entry is its record: the properties as fields, the entry's address, type and version as __metadata", () => {
		expect(first).toMatchObject({
			__metadata: {
				uri: 'https://shop.example.com/odata/Orders(1)',
				type: 'Shop.Order',
				etag: 'W/"1"'
			},
			'd:OrderID': 1,
			'd:Freight': 32.38
		});
		expect(Object.keys(first)).not.toContain('content');
		// The digits the feed wrote stay, through the copy.
		expect(writtenAt(first, 'd:Freight')).toBe('32.3800');
	});
	it('a relation expanded is its records, one not expanded a deferred link, an empty one null', () => {
		expect(first.Lines).toMatchObject([
			{ 'd:Sku': 'A-1', 'd:Price': 9.9 },
			{ 'd:Sku': 'B-2', 'd:Price': 9.9 }
		]);
		expect(writtenAt((first.Lines as object[])[0], 'd:Price')).toBe('9.90');
		expect(first.Customer).toBeNull();
		expect(second.Lines).toEqual({ __deferred: { uri: 'Orders(1)/Lines' } });
	});
	it("so a table of the feed shows the orders' fields, OData's own hidden", () => {
		const rows = rowsOf(doc.feed.entry);
		const columns = [...new Set(doc.feed.entry.flatMap(Object.keys))];
		expect(columns).toEqual([
			'__metadata',
			'd:OrderID',
			'd:Freight',
			'Lines',
			'Customer'
		]);
		// Customer holds no record in either row (null, a deferred link): nothing to show yet.
		expect(odataColumns(rows, columns)).toEqual(['__metadata', 'Customer']);
	});
	it('an Atom entry with no OData properties, a blog post, stays as it is', () => {
		const post = parseXml(
			'<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>urn:post:1</id><title>Hello</title><content type="html">&lt;p&gt;Hi&lt;/p&gt;</content></entry></feed>'
		).value;
		expect(normalize(post)).toBe(post);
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
