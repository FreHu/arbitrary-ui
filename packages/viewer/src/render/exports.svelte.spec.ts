import { describe, expect, it } from 'vitest';
import mongo from '@arbitrary-ui/examples/07-database-exports/34-mongodb-export.json';
import dynamo from '@arbitrary-ui/examples/07-database-exports/35-dynamodb-scan.json';
import firestore from '@arbitrary-ui/examples/07-database-exports/36-firestore-documents.json';
import { show, table } from './table-testing';

/** Reads a column's cell texts, by heading, in the first table under `root`. */
function column(name: string, root: ParentNode = document): string[] {
	const t = root.querySelector('.au-table') ?? table();
	const i = [...t.querySelectorAll('thead th')].findIndex((th) =>
		th.textContent?.trim().startsWith(name)
	);
	if (i < 0)
		throw new Error(
			`no heading "${name}" in ${[...t.querySelectorAll('thead th')].map((th) => th.textContent?.trim()).join(' | ')}`
		);
	return [...t.querySelectorAll('tbody tr')].map(
		(tr) => tr.children[i].textContent?.trim() ?? ''
	);
}

describe('database exports read as their values', () => {
	it('MongoDB: dates, decimals and long integers', async () => {
		await show(mongo);
		expect(column('Created At')[0]).toBe('Jan 15, 2026, 8:52 PM');
		// Written as milliseconds in the export, a date all the same.
		expect(column('Created At')[1]).toMatch(/^Aug \d+, 2026/);
		expect(column('Total')[0]).toBe('€1,830.91');
		expect(column('Sequence')[0]).toBe('9,007,199,254,740,993');
		expect(column('_id')[0]).toBe('e6f1a2c3b4d5e6f7a8100000');
	});
	it('DynamoDB: typed attributes, nested maps', async () => {
		await show(dynamo);
		expect(column('Items')).toHaveLength(6);
		expect(column('Total')[0]).toBe('€1,830.91');
		expect(column('Address')[0]).toContain('city: Vienna, country: CZ');
	});
	it('Firestore: documents as records, fields unwrapped', async () => {
		await show(firestore);
		expect(column('ID')[0]).toBe('ORD-202600001');
		expect(column('Placed At')[0]).toBe('Jan 15, 2026, 8:52 PM');
		expect(column('Total')[0]).toBe('€1,830.91');
	});
});
