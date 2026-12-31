import { describe, expect, it } from 'vitest';
import { schemaOptionsOf } from '@arbitrary-ui/core/infer/schema/schema';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { documentOptions } from '@arbitrary-ui/core/input/sidecar-options';
import { comparisonFiles } from '@arbitrary-ui/core/input/work-files';
import { readBeside } from '@arbitrary-ui/core/input/read-beside';
import { exampleGroups, examples, loadExample } from './index';

describe('Where it runs', () => {
	it('comes right after Getting started, a page per place it runs', () => {
		const groups = exampleGroups();
		expect(groups[1].category).toBe('where-it-runs');
		expect(groups[1].name).toBe('Where it runs');
		expect(groups[1].examples.map((e) => e.name)).toEqual([
			'Web app',
			'VS Code',
			'Command line',
			'Agent chat',
			'GitHub pull requests',
			'Browser extension',
			'Orca',
			'DeepSeek Harness',
			'In your own page'
		]);
	});

	it('ships the files a page embeds beside it, and no example of them', () => {
		const page = examples().find(
			(e) => e.id === 'a-report-made-of-embedded-files'
		)!;
		expect(Object.keys(page.beside ?? {})).toEqual(
			expect.arrayContaining([
				'a-report-made-of-embedded-files/build-steps.csv',
				'a-report-made-of-embedded-files/build-steps.aui.json'
			])
		);
		expect(examples().some((e) => e.id === 'build-steps')).toBe(false);
	});
});

describe('examples', () => {
	it('load their aui file, its labels by language, and their category’s', async () => {
		const orders = examples().find((e) => e.id === 'orders')!;
		const loaded = await loadExample(orders);
		expect(loaded.folderAui.map((f) => f.path)).toEqual(['tables/aui.json']);
		const options = (language: string) =>
			documentOptions({
				aui: loaded.auiText,
				folders: loaded.folderAui,
				language
			}).auiOptions;
		expect(options('cs').items?.label).toBe('Počet položek');
		expect(options('sk').items?.label).not.toBe('Počet položek');
	});

	it('a folder of files is worded by its aui.json, and a file’s own aui file words its part', async () => {
		const e = examples().find((x) => x.id === 'labels-in-three-languages')!;
		const loaded = await loadExample(e);
		expect(parseResponse(loaded.text).value).toMatchObject({
			orders: expect.any(Array),
			invoices: { issued: '2026-10-01' }
		});
		const auiOptions = (language: string) => {
			const read = documentOptions({
				aui: loaded.auiText,
				parts: loaded.parts,
				folders: loaded.folderAui,
				language
			});
			expect(read.problems).toEqual([]);
			return read.auiOptions;
		};
		const sk = auiOptions('sk');
		expect(sk['$.orders[].status']?.label).toBe('Stav objednávky');
		expect(sk.status).toEqual(
			expect.objectContaining({
				label: 'Stav',
				values: expect.objectContaining({ paid: 'zaplatené' })
			})
		);
		expect(auiOptions('cs').amount?.label).toBe('Částka');
		expect(auiOptions('en-GB').orderNumber?.label).toBe('Order');
	});

	it('ship a schema page whose embeds find their schemas and the files those refer to', async () => {
		// What a JSON Schema adds embeds files whose schemas $ref a shared file and an OpenAPI document.
		const folder = import.meta.glob<string>(
			'./options-and-schemas/what-a-json-schema-adds/*',
			{ query: '?raw', import: 'default', eager: true }
		);
		const reader = {
			read: (p: string) => {
				const text =
					folder[`./options-and-schemas/what-a-json-schema-adds/${p}`];
				return Promise.resolve(
					text === undefined ? undefined : new TextEncoder().encode(text)
				);
			}
		};
		const invoices = await readBeside(reader, 'invoices.json');
		expect(Object.keys(invoices.schemaFiles)).toEqual(['common.schema.json']);
		const shared = schemaOptionsOf(invoices.schema, invoices.schemaFiles)!;
		expect(shared['$[].st']?.values).toMatchObject({ P: 'Paid' });
		expect(shared['$[].buy.addr.ctry']?.label).toBe('Country');
		const api = await readBeside(reader, 'shipments.json');
		expect(Object.keys(api.schemaFiles)).toEqual(['shipping-api.schema.json']);
		const fromApi = schemaOptionsOf(api.schema, api.schemaFiles)!;
		expect(fromApi['$.data[].trk']?.label).toBe('Tracking number');
		expect(fromApi['$.page.total']?.label).toBe('Shipments in all');
	});

	it('read each XML one as XML by its name, under "Logs and formats"', async () => {
		const xml = examples().filter((e) => e.file?.endsWith('.xml'));
		expect(xml.map((e) => [e.name, e.category])).toEqual([
			['RSS feed', 'logs-and-formats'],
			['JUnit report', 'logs-and-formats']
		]);
		expect(
			exampleGroups().find((g) => g.category === 'logs-and-formats')?.name
		).toBe('Logs and formats');
		for (const e of xml) {
			const loaded = await loadExample(e);
			expect(parseResponse(loaded.text, e.file).xml, e.id).toBe(true);
		}
	});

	it('leave the fixtures out of the picker, while a link still opens one', () => {
		expect(exampleGroups().map((g) => g.category)).not.toContain('fixtures');
		expect(examples().find((e) => e.id === 'huge-table')?.category).toBe(
			'fixtures'
		);
		// Every other example is listed, in the order order.ts gives.
		const unlisted = exampleGroups()
			.flatMap((g) => g.examples)
			.filter((e) => e.rank === undefined)
			.map((e) => e.id);
		expect(unlisted).toEqual([]);
	});

	it('list the markdown ones under "Markdown", each read as markdown by its name', async () => {
		const group = exampleGroups().find((g) => g.category === 'markdown')!;
		expect(group.name).toBe('Markdown');
		expect(group.examples.length).toBeGreaterThan(0);
		for (const e of group.examples) {
			const loaded = await loadExample(e);
			expect(parseResponse(loaded.text, e.file).markdown, e.id).toBe(true);
		}
	});

	it('hand over a comparison as the files compared', async () => {
		const api = examples().find((e) => e.id === 'api-versions')!;
		const loaded = await loadExample(api);
		const files = comparisonFiles(
			{
				files: loaded.files!.map((f) => ({ name: f.name, data: f.text })),
				text: loaded.text,
				auiText: loaded.auiText
			},
			{
				name: 'orders-api.json',
				text: loaded.text,
				value: parseResponse(loaded.text).value,
				auiOptions: parseAui(loaded.auiText).auiOptions,
				auiText: loaded.auiText,
				css: '',
				schema: '',
				schemaFiles: {}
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
			(g) => g.category === 'arbitrary-ui-files'
		)!;
		expect(own.name).toBe('Arbitrary UI files');
		expect(own.examples.map((e) => e.id).sort()).toEqual([
			'arbitrary-ui-translations',
			'aui-schema',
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
		expect(loaded.auiText).toContain('pivot');
		expect(r.comments?.['$.en.app.saveTitle']?.description).toMatch(/Ctrl\+S/);
		// Every language holds the plugins' words and the VS Code extension's too, from where they live.
		const words = r.value as Record<
			string,
			Record<string, Record<string, unknown>>
		>;
		for (const language of ['en', 'cs', 'sk', 'uk']) {
			expect(words[language].music).toHaveProperty('playFrom');
			expect(words[language].vscode.commandsAndSettings).toHaveProperty(
				'command.openPreview'
			);
			expect(words[language].vscode.messages).toHaveProperty('Preview {name}');
		}
		expect(r.comments?.['$.en.music.playFrom']?.description).toMatch(/lyrics/);
	});
});
