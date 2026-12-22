// Holds the page on a Shopify product export to what its text says: codes as written, a price changed by its
// characters alone, and one price and one product between the two exports.
import { describe, expect, it } from 'vitest';
import { editValue } from '@arbitrary-ui/core/infer/edit';
import type { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import { comparisonOf, markdownOf } from '@arbitrary-ui/core/infer/patch';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { parseSpelled, parseResponse } from '@arbitrary-ui/core/infer/wire';
import { exampleGroups } from './index';
import page from './tables/a-shopify-product-export.md?raw';
import exports from './tables/a-shopify-product-export/two-exports.json?raw';
import options from './tables/a-shopify-product-export/two-exports.aui.json?raw';

const doc = parseResponse(page, 'a-shopify-product-export.md')
	.value as MarkdownDoc;
const at = doc.blocks.findIndex(
	(b) => b.kind === 'data' && b.name === 'products'
);
const block = doc.blocks[at];
const rows = (block.kind === 'data' ? block.value : []) as Record<
	string,
	unknown
>[];

describe('the page on a Shopify product export', () => {
	it('is listed under Tables, the format spelled as its maker does', () => {
		const tables = exampleGroups().find((g) => g.category === 'tables')!;
		expect(tables.examples.map((e) => e.name)).toContain(
			'A Shopify product export'
		);
	});

	it('shows as written the codes it says Excel changed', () => {
		const table = doc.blocks.find((b) => b.kind === 'table');
		const codes = (table?.kind === 'table' ? table.rows : []).map((r) =>
			String(r['In the file']).replaceAll('`', '')
		);
		expect(codes).toEqual(['2000000101309', '00412', '1E3', 'MAR-2', '3-4']);
		const held = new Set(rows.flatMap((r) => Object.values(r)));
		for (const code of codes) expect(held, code).toContain(code);
	});

	it('has a row per variant and per extra photo, those with no SKU', () => {
		const photos = rows.filter((r) => r.SKU === undefined);
		expect(photos.length).toBeGreaterThan(0);
		for (const r of photos) expect(r['Image position']).toBeGreaterThan(1);
	});

	it('changes a price by its characters alone', () => {
		const i = rows.findIndex((r) => r.SKU === 'MAR-1');
		const edit = editValue(
			page,
			['blocks', at, 'value', i, 'Price'],
			'20.50',
			'markdown'
		);
		expect(edit).toMatchObject({ was: '19.50' });
		expect(edit.refused === undefined && edit.text).toBe(
			page.replace('3-4,,,,,,,,19.50', '3-4,,,,,,,,20.50')
		);
	});

	it('compares with the next export as one price and one product', () => {
		const c = comparisonOf(
			parseSpelled(exports, 'json'),
			parseAui(options).auiOptions
		)!;
		expect(c.keyNotes).toEqual([]);
		const said = markdownOf(c.changes, c).split('\n').slice(2);
		expect(said).toEqual([
			'- `SKU MAR-2.Price`: `19.50` → `21.50`',
			expect.stringMatching(/^- `SKU 1E4` added: /),
			''
		]);
	});
});
