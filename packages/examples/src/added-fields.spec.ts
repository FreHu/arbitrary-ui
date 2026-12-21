// The copy with added fields over real examples: what the table adds is in every row, and what
// the file held is still there.
import { describe, expect, it } from 'vitest';
import { copyWithAddedFields } from '@arbitrary-ui/core/infer/data-copy';
import { parseAui, type AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { parseYaml } from '@arbitrary-ui/core/infer/formats/yaml';
import arranged from './blocks/shaping-a-table/arranged.json?raw';
import arrangedOptions from './blocks/shaping-a-table/arranged.aui.json?raw';
import inEuros from './blocks/totals-across-currencies/in-euros.json?raw';
import inEurosOptions from './blocks/totals-across-currencies/in-euros.aui.json?raw';
import { examples, loadExample } from './index';

type Rec = Record<string, unknown>;

async function example(id: string) {
	const e = examples().find((x) => x.id === id);
	if (!e) throw new Error(`no example ${id}`);
	const loaded = await loadExample(e);
	const auiOptions: AuiOptions = loaded.auiText
		? parseAui(loaded.auiText).auiOptions
		: {};
	return {
		name: e.file!,
		text: loaded.text,
		auiOptions
	};
}

/** Each copied row holds the original's fields as they were, plus `fields`. */
function expectOriginalKept(before: Rec[], after: Rec[], fields: string[]) {
	expect(after).toHaveLength(before.length);
	after.forEach((row, i) => {
		expect(Object.keys(row)).toEqual(
			expect.arrayContaining([...Object.keys(before[i]), ...fields])
		);
		for (const [k, v] of Object.entries(before[i])) expect(row[k]).toEqual(v);
	});
}

describe('a copy with the added fields, of the examples', () => {
	it("nested orders: the customer's name and the order's line total", async () => {
		// Shaping a table's arranged orders, without its mask: a masked field is written masked.
		const { $ } = JSON.parse(arrangedOptions) as AuiOptions;
		const auiOptions: AuiOptions = { $ };
		const copy = copyWithAddedFields(arranged, 'arranged.json', auiOptions)!;
		expect(copy.name).toBe('arranged.with-fields.json');
		const text = arranged;
		const before = JSON.parse(text) as Rec[];
		const after = JSON.parse(copy.text) as Rec[];
		const fields = ['customer.name', 'customer.email', 'Subtotal'];
		expectOriginalKept(before, after, fields);
		after.forEach((row, i) => {
			const o = before[i] as {
				customer: { name: string };
				lineItems: { total: number }[];
			};
			expect(row['customer.name']).toBe(o.customer.name);
			const sum = o.lineItems.reduce((n, l) => n + l.total, 0);
			expect((row.Subtotal as { amount: number }).amount).toBeCloseTo(sum, 6);
		});
		// Beside the field each comes from.
		const keys = Object.keys(after[0]);
		expect(keys.indexOf('customer.name')).toBe(keys.indexOf('customer') + 1);
		expect(keys.indexOf('Subtotal')).toBe(keys.indexOf('lineItems') + 1);
	});

	it('orders in several currencies: the amount converted to euros', async () => {
		// Totals across currencies' converted orders.
		const before = JSON.parse(inEuros) as Rec[];
		const after = JSON.parse(
			copyWithAddedFields(
				inEuros,
				'in-euros.json',
				JSON.parse(inEurosOptions) as AuiOptions
			)!.text
		) as Rec[];
		expectOriginalKept(before, after, ['amount_EUR']);
		after.forEach((row) => {
			const euros = (row.amount as number) * (row.exchangeRate as number);
			expect(row.amount_EUR).toBeCloseTo(euros, 1);
		});
	});

	it('a CSV export: its lines as written, a column of days between dates', async () => {
		const { name, text } = await example('csv-export');
		const copy = copyWithAddedFields(text, name, {
			$: { compute: { 'Since previous': 'since(Placed)' } }
		})!;
		const lines = text.trimEnd().split(/\r?\n/);
		const out = copy.text.trimEnd().split(/\r?\n/);
		expect(out).toHaveLength(lines.length);
		expect(out[0]).toBe(lines[0].replace('Placed,', 'Placed,Since previous,'));
		const before = parseResponse(text, name).value as Rec[];
		const after = parseResponse(copy.text, copy.name).value as Rec[];
		expectOriginalKept(before, after, []);
		// The earliest order has none before it: an empty cell, which reads as no field.
		const since = after.map((r) => r['Since previous']);
		expect(since.filter((s) => s === undefined)).toHaveLength(1);
		expect(since.every((s) => s === undefined || typeof s === 'number')).toBe(
			true
		);
	});

	it('a JSON-lines log: each line as written, the time since the one before', async () => {
		const { name, text } = await example('json-lines');
		const copy = copyWithAddedFields(text, name, {
			$: { compute: { 'since previous': 'since(time)' } }
		})!;
		const lines = text.trimEnd().split('\n');
		const out = copy.text.trimEnd().split('\n');
		expect(out).toHaveLength(lines.length);
		out.forEach((l, i) => {
			const { 'since previous': since, ...rest } = JSON.parse(l) as Rec;
			expect(rest).toEqual(JSON.parse(lines[i]));
			expect(since === null || typeof since === 'number').toBe(true);
		});
	});

	it('Kubernetes manifests without options: the same documents, comments lost', async () => {
		const { name, text } = await example('kubernetes-manifests');
		const copy = copyWithAddedFields(text, name, {})!;
		expect(parseYaml(copy.text)).toEqual(parseYaml(text));
		expect(copy).toMatchObject({ added: [], lost: ['comments'] });
	});
});
