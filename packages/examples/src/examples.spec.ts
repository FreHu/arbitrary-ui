import { describe, expect, it } from 'vitest';
import { labelsFor } from '@arbitrary-ui/core/infer/hints';
import { schemaHintsOf } from '@arbitrary-ui/core/infer/schema';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { parseHints } from '@arbitrary-ui/core/infer/hints';
import { comparisonFiles } from '@arbitrary-ui/core/input/work-files';
import { exampleGroups, examples, loadExample } from './index';

describe('examples', () => {
	it('load their labels files by language', async () => {
		const orders = examples().find((e) => e.id === '01-orders')!;
		expect(Object.keys(orders.labels ?? {})).toEqual(['cs']);
		expect((await loadExample(orders)).labels.cs).toContain('"Počet položek"');
	});

	it('a folder of files is worded by its labels.json, and a file’s own labels word its part', async () => {
		const e = examples().find(
			(x) => x.id === '66-orders-and-invoices-in-three-languages'
		)!;
		const loaded = await loadExample(e);
		expect(parseResponse(loaded.text).value).toMatchObject({
			orders: expect.any(Array),
			invoices: { issued: '2026-10-01' }
		});
		const hints = (lang: string) =>
			labelsFor({ own: loaded.ownLabels, folders: loaded.folderLabels }, lang);
		const sk = hints('sk');
		expect(sk['$.orders[].status']?.label).toBe('Stav objednávky');
		expect(sk.status).toEqual(
			expect.objectContaining({
				label: 'Stav',
				values: expect.objectContaining({ paid: 'zaplatené' })
			})
		);
		expect(hints('cs').amount?.label).toBe('Částka');
		expect(hints('en-GB').orderNumber?.label).toBe('Order');
	});

	it('load the schema files their schema refers to, and only those', async () => {
		const byId = (id: string) => examples().find((e) => e.id === id)!;
		for (const id of [
			'58-invoices-with-shared-schema',
			'59-credit-notes-with-shared-schema'
		]) {
			const loaded = await loadExample(byId(id));
			expect(Object.keys(loaded.schemaFiles)).toEqual(['common.schema.json']);
			const hints = schemaHintsOf(loaded.schema, loaded.schemaFiles)!;
			expect(hints['$[].st']?.values).toMatchObject({ P: 'Paid' });
			expect(hints['$[].buy.addr.ctry']?.label).toBe('Country');
		}
		const api = await loadExample(byId('60-api-response-with-components'));
		expect(Object.keys(api.schemaFiles)).toEqual(['shipping-api.schema.json']);
		const hints = schemaHintsOf(api.schema, api.schemaFiles)!;
		expect(hints['$.data[].trk']?.label).toBe('Tracking number');
		expect(hints['$.data[].to.zip']?.label).toBe('Postcode');
		expect(hints['$.page.total']?.label).toBe('Shipments in all');
	});

	it('list the XML ones under "XML", each read as XML by its name', async () => {
		const group = exampleGroups().find((g) => g.category === '11-xml')!;
		expect(group.name).toBe('XML');
		expect(group.examples.map((e) => e.name)).toEqual([
			'RSS feed',
			'JUnit report',
			'Sitemap',
			'Maven POM'
		]);
		for (const e of group.examples) {
			const loaded = await loadExample(e);
			expect(parseResponse(loaded.text, e.file).xml, e.id).toBe(true);
		}
	});

	it('list the markdown ones under "Markdown", each read as markdown by its name', async () => {
		const group = exampleGroups().find((g) => g.category === '13-markdown')!;
		expect(group.name).toBe('Markdown');
		expect(group.examples.length).toBeGreaterThan(0);
		for (const e of group.examples) {
			const loaded = await loadExample(e);
			expect(parseResponse(loaded.text, e.file).markdown, e.id).toBe(true);
		}
	});

	it('hand over a comparison as the files compared', async () => {
		const api = examples().find((e) => e.id === '16-api-versions')!;
		const loaded = await loadExample(api);
		const files = comparisonFiles(
			{
				files: loaded.files!.map((f) => ({ name: f.name, data: f.text })),
				text: loaded.text,
				hints: loaded.hints
			},
			{
				name: 'orders-api.json',
				text: loaded.text,
				value: parseResponse(loaded.text).value,
				hints: parseHints(loaded.hints).hints,
				hintsText: loaded.hints,
				css: '',
				schema: '',
				schemaFiles: {},
				labels: {}
			}
		);
		expect(files.map((f) => f.name).sort()).toEqual([
			'orders-api.v1.json',
			'orders-api.v2.json'
		]);
		expect(files.map((f) => f.data)).toEqual(loaded.files!.map((f) => f.text));
	});

	it('leave shared schema files out of the list: they describe, they aren’t data', () => {
		const ids = examples().map((e) => e.id);
		expect(ids).not.toContain('common');
		expect(ids).not.toContain('shipping-api');
	});

	it("gather the app's own files in one category", () => {
		const own = exampleGroups().find(
			(g) => g.category === '09-arbitrary-ui-files'
		)!;
		expect(own.name).toBe('Arbitrary UI files');
		expect(own.examples.map((e) => e.id).sort()).toEqual([
			'arbitrary-ui-translations',
			'hints-schema',
			'npm-package',
			'npm-package-lock'
		]);
	});

	it("show this repo's package.json as it is now", async () => {
		const own = examples().find((e) => e.id === 'npm-package')!;
		const root = await import('../../../package.json');
		expect(JSON.parse((await loadExample(own)).text)).toEqual(root.default);
	});

	it("show the app's own translations side by side, each message's comment with it", async () => {
		const ui = examples().find((e) => e.id === 'arbitrary-ui-translations')!;
		expect(Object.keys(ui.files ?? {}).sort()).toEqual([
			'cs.yaml',
			'en.yaml',
			'sk.yaml',
			'uk.yaml'
		]);
		const loaded = await loadExample(ui);
		const r = parseResponse(loaded.text);
		expect(Object.keys(r.value as object)).toEqual(['en', 'cs', 'sk', 'uk']);
		expect(loaded.hints).toContain('pivot');
		expect(r.comments?.['$.en.app.saveTitle']?.description).toMatch(/Ctrl\+S/);
	});
});
