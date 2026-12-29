import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import { REDACTED } from '@arbitrary-ui/core/infer/values/mask';
import { formulaTrialOf, reportOf } from '@arbitrary-ui/viewer/report';
import {
	ARTIFACT_BYTES,
	exportFile,
	pageSizeWarning,
	readDocument,
	type ExportOptions
} from './export-file';
import { addFieldsFile } from './add-fields-file';
import { options, TempFolder } from './files-testing';
import { dataSchemaFile } from './infer-schema';
// The command installs the shipped plugins (cli.ts); a workbook needs its file type.
import '@arbitrary-ui/shipped/install-core';

const folder = new TempFolder();
const write = (files: Record<string, string>) => folder.write(files);
const o = options<ExportOptions>;

describe('pageSizeWarning', () => {
	it('warns of a page past what a pull request artifact takes, and not under it', () => {
		expect(pageSizeWarning(ARTIFACT_BYTES)).toBeUndefined();
		expect(pageSizeWarning(4_200_000)).toMatch(/4\.0 MiB.*3\.74 MiB.*503/);
	});
});

describe('exportFile', () => {
	it("carries the caller's brand line, or none", async () => {
		const path = write({ 'orders.json': '[{ "id": 1 }]' });
		expect((await exportFile(path, o())).doc.brand).toBeUndefined();
		const brand = { text: 'Acme', link: 'https://acme.example/' };
		expect((await exportFile(path, o({ brand }))).doc.brand).toEqual(brand);
		expect((await exportFile(path, o({ brand: false }))).doc.brand).toBe(false);
	});

	it("lays a workbook's number formats under the options beside it", async () => {
		const auiPath = write({
			'shop.aui.json': '{ "$.Orders[].Amount": { "label": "Total" } }'
		});
		const path = join(dirname(auiPath), 'shop.xlsx');
		writeFileSync(
			path,
			readFileSync(
				join(
					import.meta.dirname,
					'../../../packages/spreadsheets/src/examples/tables/excel-workbook.xlsx'
				)
			)
		);
		const { doc } = await exportFile(path, o());
		expect(doc.schemaOptions?.['$.Orders[].Amount']).toEqual({
			format: 'money',
			currency: 'EUR',
			decimals: 2
		});
		expect(doc.auiOptions['$.Orders[].Amount']).toEqual({ label: 'Total' });
	});

	it('reads the aui file, CSS and schema beside the data, its labels in the language asked, as the app does', async () => {
		const path = write({
			'orders.json': '[{ "status": "paid", "amount": 3 }]',
			'orders.aui.json':
				'{ "status": { "label": { "en": "State", "cs": "Stav" }, "hidden": true } }',
			'orders.css': 'td { color: red }',
			'orders.schema.json':
				'{ "items": { "properties": { "amount": { "description": "In euros" } } } }'
		});
		const { doc, warnings } = await exportFile(path, o({ language: 'cs' }));
		expect(warnings).toEqual([]);
		expect(doc.auiOptions.status).toEqual({ label: 'Stav', hidden: true });
		expect(doc.css).toBe('td { color: red }');
		expect(Object.values(doc.schemaOptions ?? {})).toContainEqual(
			expect.objectContaining({ description: 'In euros' })
		);
		expect(doc.title).toBe('orders');
		expect(doc.fileName).toBe('orders.json');
		expect(doc.value).toEqual([{ status: 'paid', amount: 3 }]);
	});

	it('options beside the data that aren’t JSON stop it, as --options does, not a page made without them', async () => {
		const path = write({
			'orders.json': '[{ "id": 1 }]',
			'orders.aui.json': '{ "id": '
		});
		await expect(exportFile(path, o())).rejects.toThrow(
			/^orders.aui.json: not JSON\./
		);
	});

	it('hands the page the number of values its check found to break the schema', async () => {
		const path = write({
			'orders.json':
				'[{ "amount": "x", "qty": 300 }, { "amount": 3, "qty": 2 }]',
			'orders.schema.json':
				'{ "items": { "properties": { "amount": { "type": "number" }, "qty": { "maximum": 100 } } } }'
		});
		const { doc } = await exportFile(path, o());
		expect(doc.schemaChecked).toEqual({ broken: 2 });
	});

	it('a schema it can’t run says the data went unchecked, not nothing', async () => {
		const path = write({
			'orders.json': '[{ "amount": "x" }]',
			'orders.schema.json':
				'{ "items": { "properties": { "amount": { "type": "number", "pattern": "(?<" } } } }'
		});
		const { warnings } = await exportFile(path, o());
		expect(warnings).toEqual([
			expect.stringMatching(/^Schema: couldn't check the data against it\./)
		]);
	});

	it('reads the aui.json in the data’s own folder, never one above, the data’s own file winning', async () => {
		mkdirSync(join(folder.dir, '2026'), { recursive: true });
		write({
			'aui.json': '{ "id": { "label": { "sk": "Kód" } } }',
			'2026/orders.json': '[{ "id": 1, "city": "Brno", "amount": 3 }]',
			'2026/aui.json':
				'{ "city": { "label": { "sk": "Mesto" }, "hidden": true }, "amount": { "label": { "sk": "Suma", "en": "Amount" } }, "id": { "nope": 1 } }',
			'2026/orders.aui.json':
				'{ "amount": { "label": { "sk": "Suma na úhradu" } } }'
		});
		const path = join(folder.dir, '2026', 'orders.json');
		const { doc, warnings } = await exportFile(path, o({ language: 'sk' }));
		expect(doc.auiOptions).toEqual({
			city: { label: 'Mesto', hidden: true },
			amount: { label: 'Suma na úhradu' },
			id: {}
		});
		expect(warnings).toEqual([expect.stringMatching(/aui\.json: .*nope/)]);
		// English is the folder file's: the data's own words Slovak only.
		const english = await exportFile(path, o({ language: 'en' }));
		expect(english.doc.auiOptions.amount).toEqual({ label: 'Amount' });
	});

	describe('with options and CSS beside the data', () => {
		let path = '';
		beforeAll(() => {
			// One folder for both: nothing here writes to it.
			folder.dir = mkdtempSync(join(tmpdir(), 'arbitrary-ui-cli-'));
			path = write({
				'orders.json': '[{ "status": "paid" }]',
				'orders.aui.json': '{ "status": { "label": "State", "hidden": true } }',
				'orders.css': 'td { color: red }'
			});
		});

		it('leaves them out with sidecars off', async () => {
			const { doc } = await exportFile(path, o({ sidecars: false }));
			expect(doc.auiOptions).toEqual({});
			expect(doc.css).toBe('');
		});

		it('lays the given options over the sidecar ones, option by option, and its CSS after', async () => {
			const { doc } = await exportFile(
				path,
				o({
					auiText:
						'{ "status": { "label": "Status" }, "$": { "heading": "Q3 orders" } }',
					css: 'td { color: blue }'
				})
			);
			expect(doc.auiOptions.status).toEqual({ label: 'Status', hidden: true });
			expect(doc.title).toBe('Q3 orders');
			// Apart: what the CSS beside the data names on the web waits for the reader, `--css` follows their sites.
			expect(doc.css).toBe('td { color: red }');
			expect(doc.hostCss).toBe('td { color: blue }');
		});
	});

	it('warns about options it ignores, and refuses options that are not JSON', async () => {
		const path = write({
			'orders.json': '[{ "status": "paid" }]',
			'orders.aui.json': '{ "status": { "color": "red" } }'
		});
		const { warnings } = await exportFile(
			path,
			o({ auiText: '{ "status": { "bogus": 1 } }' })
		);
		expect(warnings).toHaveLength(2);
		expect(warnings[0]).toMatch(/^orders.aui.json: /);
		expect(warnings[1]).toMatch(/^--options: /);
		await expect(exportFile(path, o({ auiText: '{ status' }))).rejects.toThrow(
			/--options: not JSON/
		);
	});

	it('takes a theme by its built-in name or from beside the data, and warns about one it can’t find', async () => {
		const path = write({
			'orders.json': '[]',
			'ocean.theme.css': ':root { --cat-1: teal }'
		});
		// Vitest reads stylesheets as empty: the built-in theme is found, its text isn't checked here.
		expect((await exportFile(path, o({ theme: 'paper' }))).warnings).toEqual(
			[]
		);
		expect((await exportFile(path, o({ theme: 'ocean' }))).doc.theme).toBe(
			':root { --cat-1: teal }'
		);
		const missing = await exportFile(path, o({ theme: 'nope' }));
		expect(missing.doc.theme).toBe('');
		expect(missing.warnings[0]).toMatch(/Theme "nope" not found/);
	});

	it('describes YAML values by their comments, under the schema', async () => {
		const path = write({ 'config.yaml': '# How many at once\nworkers: 4\n' });
		const { doc } = await exportFile(path, o());
		expect(doc.schemaOptions?.['$.workers']?.description).toBe(
			'How many at once'
		);
	});

	it('keeps a pino log’s levels as written, named by the options the log states', async () => {
		const path = write({
			'app.log':
				'{"level":30,"msg":"up"}\n{"level":50,"msg":"down"}\n{"level":30,"msg":"ok"}\n'
		});
		const report = async (auiText?: string) => {
			const { doc } = await exportFile(path, o({ auiText }));
			return reportOf(doc.value, doc.auiOptions, doc.format, doc.schemaOptions);
		};
		const { doc } = await exportFile(path, o());
		expect((doc.value as { level: unknown }[]).map((r) => r.level)).toEqual([
			30, 50, 30
		]);
		const [grouped] = await report('{ "$": { "groupBy": "level" } }');
		expect(grouped.groups?.list.map((g) => [g.label, g.items])).toEqual([
			['info', 2],
			['error', 1]
		]);
		const [errors] = await report('{ "level": { "filter": [50] } }');
		expect(errors.shown).toBe(1);
	});

	it('follows the schema’s $refs into files beside it, from where the data’s $schema points', async () => {
		mkdirSync(join(folder.dir, 'schemas'));
		const path = write({
			'orders.json':
				'{ "$schema": "schemas/orders.json", "rows": [{ "total": 3 }] }',
			'schemas/orders.json':
				'{ "properties": { "rows": { "items": { "properties": { "total": { "$ref": "money.json" } } } } } }',
			'schemas/money.json': '{ "title": "Total", "description": "In euros" }'
		});
		const { doc, warnings } = await exportFile(path, o());
		expect(warnings).toEqual([]);
		expect(doc.schemaOptions?.['$.rows[].total']).toEqual({
			label: 'Total',
			description: 'In euros'
		});
	});

	it('takes the given schema over the one beside the data, and warns about a file its $refs miss', async () => {
		const path = write({
			'orders.json': '[{ "total": 3 }]',
			'orders.schema.json':
				'{ "items": { "properties": { "total": { "title": "Beside" } } } }',
			'given.json':
				'{ "items": { "properties": { "total": { "$ref": "gone.json", "title": "Given" } } } }'
		});
		const { doc, fileWarnings } = await exportFile(
			path,
			o({
				schema: {
					text: readFileSync(join(folder.dir, 'given.json'), 'utf8'),
					dir: folder.dir
				}
			})
		);
		expect(doc.schemaOptions?.['$[].total']).toEqual({ label: 'Given' });
		expect(fileWarnings).toEqual([
			"orders.json: Partly checked: the schema also uses gone.json, which couldn't be read here."
		]);
	});

	it('warns, with its address, of a schema on the web, unless another is given or none is wanted', async () => {
		const url = 'https://example.com/orders.json';
		const path = write({
			'orders.json': `{ "$schema": "${url}", "total": "x" }`
		});
		const { fileWarnings } = await exportFile(path, o());
		expect(fileWarnings).toEqual([
			`orders.json: Not checked: the schema is at ${url}, which isn't loaded here. Save it beside the data as orders.schema.json.`
		]);
		const given = await exportFile(
			path,
			o({ schema: { text: '{}', dir: folder.dir } })
		);
		expect(given.fileWarnings).toEqual([]);
		const alone = await exportFile(path, o({ sidecars: false }));
		expect(alone.fileWarnings).toEqual([]);
	});

	it('checks a CSV against the schema its folder’s aui.json names, and says so where it is not there', async () => {
		const files = {
			'orders-06.csv': 'id,status\n1,paid\n2,lost\n',
			'aui.json':
				'{ "$": { "files": [{ "$": { "match": "orders-*.csv", "schema": "orders.schema.json" } }] } }'
		};
		const path = folder.write(files);
		const without = await readDocument(path, o());
		expect(without.fileWarnings).toEqual([
			"orders-06.csv: Not checked: couldn't read the schema orders.schema.json."
		]);
		folder.write({
			'orders.schema.json':
				'{ "items": { "properties": { "status": { "enum": ["paid"] } } } }'
		});
		const { doc, warnings } = await exportFile(path, o());
		expect(warnings.join()).toContain('$[1].status');
		expect(doc.schemaChecked).toEqual({ broken: 1 });
		expect(doc.schema).toContain('enum');
		const alone = await exportFile(path, o({ sidecars: false }));
		expect(alone.doc.schema).toBeUndefined();
	});

	it('says where the data breaks its schema, and carries the schema for the page to flag it', async () => {
		const path = write({
			'orders.json': '[{ "id": 1 }, { "id": "two" }, {}]',
			'orders.schema.json':
				'{ "items": { "required": ["id"], "properties": { "id": { "type": "integer" } } } }'
		});
		const { doc, warnings } = await exportFile(path, o());
		expect(warnings).toEqual([
			`$[1].id: ${t('schemaError.type', { expected: t('schemaError.typeInteger'), actual: t('common.text') })}`,
			`$[2].id: ${t('schemaError.required')}`
		]);
		expect(doc.schema).toContain('"required"');
	});

	it('selects one part by a JSONPath query: that value, where it sits in the file', async () => {
		const path = write({
			'shop.json':
				'{ "data": { "products": [{ "name": "Mug", "price": 9 }] }, "extensions": { "cost": 3 } }',
			'shop.schema.json': '{ "required": ["data"] }'
		});
		const { doc } = await exportFile(path, o({ select: '$.data.products' }));
		expect(doc.value).toEqual([{ name: 'Mug', price: 9 }]);
		expect(doc.path).toEqual(['data', 'products']);
		// The schema describes the whole file: the page would flag the part against it.
		expect(doc.schema).toBeUndefined();
	});

	it('selects several parts as a list of them', async () => {
		const path = write({
			'shop.json':
				'{ "products": [{ "name": "Mug", "price": 9 }, { "name": "Pen", "price": 2 }] }'
		});
		const { doc } = await exportFile(
			path,
			o({ select: '$.products[?@.price > 1].name' })
		);
		expect(doc.value).toEqual(['Mug', 'Pen']);
		expect(doc.path).toBeUndefined();
	});

	it('refuses a query that isn’t JSONPath, pointing at where, and one that finds nothing', async () => {
		const path = write({ 'shop.json': '{ "products": [] }' });
		await expect(
			exportFile(path, o({ select: '$.products[' }))
		).rejects.toThrow(
			'--select: unexpected end of query\n$.products[\n           ^'
		);
		await expect(exportFile(path, o({ select: '$.orders' }))).rejects.toThrow(
			'--select: nothing in shop.json matches $.orders.'
		);
	});

	it('selects by the select option as by --select, and the page doesn’t select again', async () => {
		const path = write({
			'shop.json':
				'{ "users": [{ "name": "Ann", "email": "ann@example.com" }, { "name": "Bo", "email": "bo@example.com" }] }',
			'shop.aui.json':
				'{ "$": { "select": "$.users[*]", "heading": "Users" }, "$.users[].email": { "mask": "redact" } }'
		});
		const { doc } = await exportFile(path, o());
		// Several matches: each masked by its path in the file, which the list no longer has.
		expect(doc.value).toEqual([
			{ name: 'Ann', email: REDACTED },
			{ name: 'Bo', email: REDACTED }
		]);
		expect(doc.auiOptions.$).toEqual({ heading: 'Users' });
		await expect(
			exportFile(path, o({ auiText: '{ "$": { "select": "$.orders" } }' }))
		).rejects.toThrow('"$".select: nothing in shop.json matches $.orders.');
	});

	it('carries one match masked at its place, and report reads it masked there', async () => {
		const path = write({
			'shop.json':
				'{ "users": [{ "name": "Ann", "email": "ann@example.com" }, { "name": "Bo", "email": "bo@example.com" }] }',
			'shop.aui.json': '{ "$.users[].email": { "mask": "redact" } }'
		});
		const { doc } = await exportFile(path, o({ select: '$.users' }));
		expect(doc.value).toEqual([
			{ name: 'Ann', email: REDACTED },
			{ name: 'Bo', email: REDACTED }
		]);
		const [trial] = formulaTrialOf(
			'email',
			doc.value,
			doc.auiOptions,
			doc.format,
			doc.schemaOptions,
			doc.path
		);
		expect(trial.values.map((v) => v.value)).toEqual([REDACTED, REDACTED]);
	});

	it('reads the select option as the app does: blank is none, and markdown shows whole', async () => {
		const shop = write({ 'shop.json': '{ "users": [{ "name": "Ann" }] }' });
		const blank = await exportFile(
			shop,
			o({ auiText: '{ "$": { "select": " " } }' })
		);
		expect(blank.doc.value).toEqual({ users: [{ name: 'Ann' }] });
		const notes = write({ 'notes.md': '# Notes\n\nText.\n' });
		const { doc } = await exportFile(
			notes,
			o({ auiText: '{ "$": { "select": "$.users" } }' })
		);
		expect(doc.value).toBeInstanceOf(MarkdownDoc);
	});

	it('carries the one language it shows', async () => {
		const path = write({ 'orders.json': '[]' });
		const { doc } = await exportFile(path, o({ language: 'cs' }));
		expect(Object.keys(doc.catalogs ?? {})).toEqual(['cs']);
	});

	it('adds --compute to the one table, where it sits, or to the one --select picks', async () => {
		const path = write({
			'orders.json':
				'{ "data": { "orders": [{ "price": 10, "qty": 2 }, { "price": 5, "qty": 3 }] } }'
		});
		const totalOf = async (more: Partial<ExportOptions>) => {
			const { doc, warnings } = await exportFile(
				path,
				o({
					compute: ['total=price*qty'],
					auiText: '{ "total": { "aggregate": "sum" } }',
					...more
				})
			);
			expect(warnings).toEqual([]);
			const [table] = reportOf(
				doc.value,
				doc.auiOptions,
				doc.format,
				doc.schemaOptions,
				doc.path
			);
			return table.totals?.[0]?.value;
		};
		expect(await totalOf({})).toBe(35);
		expect(await totalOf({ select: '$.data.orders' })).toBe(35);
	});

	it('warns of table options on a path that isn’t a table, naming the table they fit', async () => {
		const path = write({
			'shop.json':
				'{ "currency": "EUR", "orders": [{ "id": 1, "country": "AT" }, { "id": 2, "country": "DE" }, { "id": 3, "country": "AT" }], "refunds": [{ "id": 4, "reason": "late" }, { "id": 5, "reason": "broken" }, { "id": 6, "reason": "late" }] }'
		});
		const { warnings } = await exportFile(
			path,
			o({ auiText: '{ "$": { "groupBy": "country" } }' })
		);
		expect(warnings).toEqual([
			'--options: "$" isn\'t a table, so groupBy there does nothing. Put it under "$.orders", the table whose columns they name.'
		]);
	});

	it('warns of a scatter or weekday × hour heatmap on a path that isn’t a table', async () => {
		const path = write({
			'flats.json':
				'{ "city": "Brno", "flats": [{ "area": 40, "price": 100, "at": "2026-01-05T09:00" }, { "area": 60, "price": 180, "at": "2026-01-06T10:00" }, { "area": 80, "price": 230, "at": "2026-01-07T11:00" }] }'
		});
		const { warnings } = await exportFile(
			path,
			o({
				auiText:
					'{ "$": { "scatter": { "x": "area", "y": "price" }, "weekHours": "at" } }'
			})
		);
		expect(warnings).toEqual([
			'--options: "$" isn\'t a table, so scatter, weekHours there do nothing. Put them under "$.flats", the table whose columns they name.'
		]);
	});

	it('warns of a scatter that draws no dot, and why', async () => {
		const path = write({
			'runs.json':
				'[{ "at": "2026-01-05T09:00:00Z", "ms": 40, "who": "Ann" }, { "at": "2026-01-06T10:00:00Z", "ms": 60, "who": "Bob" }, { "at": "2026-01-07T11:00:00Z", "ms": 80, "who": "Cyd" }]'
		});
		const warned = async (x: string, y: string, more = '') =>
			(
				await exportFile(
					path,
					o({
						auiText: `{ "$": { "scatter": { "x": "${x}", "y": "${y}" } }${more} }`
					})
				)
			).warnings;
		expect(await warned('at', 'ms')).toEqual([]);
		const needs =
			'It needs numbers or dates on the horizontal axis (x), and numbers on the vertical axis (y).';
		const lead = '--options: the scatter of "$" draws no dot:';
		expect(await warned('who', 'ms')).toEqual([
			`${lead} "who" holds no numbers or dates. ${needs}`
		]);
		expect(await warned('ms', 'at')).toEqual([
			`${lead} "at" holds no numbers. ${needs}`
		]);
		// A column that isn't there is said with every other option's (tableWarningsOf).
		expect(await warned('time', 'ms')).toEqual([]);
		expect(
			await warned('at', 'ms', ', "$[].ms": { "filter": { "min": 1000 } }')
		).toEqual([`${lead} no item shown has both "at" and "ms".`]);
	});

	it('picks the table a --compute formula reads, among several', async () => {
		const path = write({
			'shop.json':
				'{ "orders": [{ "id": 1, "price": 10 }, { "id": 2, "price": 5 }, { "id": 3, "price": 7 }], "refunds": [{ "id": 4, "reason": "late" }, { "id": 5, "reason": "broken" }, { "id": 6, "reason": "late" }] }'
		});
		const { doc, warnings } = await exportFile(
			path,
			o({ compute: ['double=price*2'] })
		);
		expect(warnings).toEqual([]);
		expect(doc.auiOptions['$.orders']?.compute).toBeDefined();
	});

	it('takes a list of one item as the table --compute adds to, not the list inside it', async () => {
		const path = write({
			'one.json':
				'{ "orders": [{ "qty": 2, "lines": [{ "qty": 1 }, { "qty": 1 }] }] }'
		});
		const { doc, warnings } = await exportFile(
			path,
			o({ compute: ['double=qty*2'] })
		);
		expect(warnings).toEqual([]);
		expect(doc.auiOptions['$.orders']?.compute).toBeDefined();
	});

	it('warns where --compute has several tables to choose from', async () => {
		const path = write({
			'shop.json':
				'{ "orders": [{ "price": 10, "id": 1 }, { "price": 5, "id": 2 }, { "price": 7, "id": 3 }], "refunds": [{ "price": 1, "id": 4 }, { "price": 2, "id": 5 }, { "price": 3, "id": 6 }] }'
		});
		const { warnings } = await exportFile(
			path,
			o({ compute: ['double=price*2'] })
		);
		expect(warnings).toEqual([
			'--compute: shop.json holds 2 tables ($.orders, $.refunds). Pick one with --select.'
		]);
	});

	it('takes options for the columns a Serilog log states, and warns of a name its fields lack', async () => {
		const path = write({
			'app.clef':
				'{"@t":"2026-10-12T04:20:58Z","@mt":"Order {Id}","Id":1}\n{"@t":"2026-10-12T04:20:59Z","@mt":"Failed","@l":"Error"}\n'
		});
		const { warnings } = await exportFile(
			path,
			o({
				auiText:
					'{ "level": { "label": "Severity" }, "@t": { "label": "When" }, "time": { "label": "When" } }'
			})
		);
		expect(warnings).toEqual([
			'--options: "time" matches no field, so its options do nothing.'
		]);
	});

	it('says nothing of options that work on a field or a table inside a text of JSON', async () => {
		const payload = (n: number) =>
			JSON.stringify({ email: `${n}@x.com`, lines: [{ q: n }, { q: 2 }] });
		const path = folder.write({
			'hooks.json': JSON.stringify({ first: payload(1), last: payload(2) }),
			'hooks.aui.json':
				'{ "email": { "mask": "email" }, "q": { "label": "Quantity" }, "$.first.lines": { "groupBy": "q" } }'
		});
		const { warnings } = await exportFile(path, options<ExportOptions>());
		expect(warnings).toEqual([]);
	});

	it('warns of a key in the options for this file that matches no field, with the closest one', async () => {
		const path = write({
			'statement.csv': 'Date;Amount\n01.07.2026;-59,21\n02.07.2026;10,00\n',
			'statement.aui.json': '{ "$.rows[].amont": { "label": "Sum" } }'
		});
		const { warnings } = await exportFile(
			path,
			o({
				auiText:
					'{ "amount": { "aggregate": "sum" }, "Date": { "label": "Day" } }'
			})
		);
		expect(warnings).toEqual([
			'statement.aui.json: "$.rows[].amont" matches no field, so its options do nothing.',
			'--options: "amount" (did you mean "Amount"?) matches no field, so its options do nothing.'
		]);
	});

	it("takes a column the options add as a field, and leaves a folder aui.json's keys alone", async () => {
		const path = write({
			'orders.json': '[{ "qty": 2, "price": 5 }, { "qty": 1, "price": 3 }]',
			'aui.json': '{ "invoiceNo": { "label": "Invoice" } }'
		});
		const { warnings } = await exportFile(
			path,
			o({
				auiText:
					'{ "$": { "compute": { "total": "qty * price" } }, "total": { "aggregate": "sum" } }'
			})
		);
		expect(warnings).toEqual([]);
	});

	it('checks a pino log against its schema with the levels as written', async () => {
		const path = write({
			'app.log':
				'{"level":30,"time":1793091701794,"msg":"up"}\n{"level":50,"time":1793091702794,"msg":"down"}\n',
			'app.schema.json':
				'{ "type": "array", "items": { "properties": { "level": { "type": "integer" } } } }'
		});
		const { doc, warnings } = await exportFile(path, o());
		expect(warnings).toEqual([]);
		expect((doc.value as { level: number }[])[0].level).toBe(30);
	});
});

describe('an export of a file that doesn’t read', () => {
	const BROKEN = '[\n {"a": 1},\n {"a": \n]\n';
	const SAID =
		/^data\.json can't be read \(line 4\), so nothing was exported\. Fix the error there, then export again\.\n[\s\S]*JSON/;

	it.each<[string, (input: string) => Promise<unknown>]>([
		['export', (input) => exportFile(input, options({ forExport: true }))],
		[
			'add-fields',
			(input) => addFieldsFile(input, options({ forExport: true }))
		],
		['infer-schema', (input) => dataSchemaFile(input)]
	])('%s says the line', async (_, run) => {
		await expect(run(folder.write({ 'data.json': BROKEN }))).rejects.toThrow(
			SAID
		);
	});
});

describe('a query under a mask', () => {
	const DATA =
		'{ "users": [{ "name": "Ann", "email": "ann@example.com" }], "bans": [{ "name": "Bo" }] }';
	const MASK = '{ "email": { "mask": "redact" } }';
	const real = "$.users[?@.email=='ann@example.com']";

	it('finds nothing by the real value, as --select or the select option', async () => {
		const path = write({ 'shop.json': DATA, 'shop.aui.json': MASK });
		await expect(exportFile(path, o({ select: real }))).rejects.toThrow(
			'--select: nothing in shop.json matches'
		);
		await expect(
			exportFile(path, o({ auiText: `{ "$": { "select": "${real}" } }` }))
		).rejects.toThrow('"$".select: nothing in shop.json matches');
	});

	it('leaves the select option aside where "$" is masked: there are no parts', async () => {
		const path = write({
			'shop.json': DATA,
			'shop.aui.json': '{ "$": { "mask": "redact", "select": "$.users" } }'
		});
		const { doc } = await exportFile(path, o());
		expect(doc.value).toBe(REDACTED);
	});

	it('picks --compute’s table by the mask’s text, a mask of --options too', async () => {
		const { doc } = await exportFile(
			write({ 'shop.json': DATA }),
			o({
				auiText: MASK,
				compute: ['n=1'],
				select: `$.users[?@.email=='${REDACTED}']`
			})
		);
		expect(doc.value).toEqual({ name: 'Ann', email: REDACTED });
	});
});
