import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TempFolder } from './files-testing';
import { dataSchemaFile } from './infer-schema';

/** Writes brackets 10,000 levels deep. */
const nested = (open: string, close: string) =>
	`${open.repeat(10_000)}${close.repeat(10_000)}`;

describe('dataSchemaFile', () => {
	it('writes the data’s schema, and tells where the data breaks it', async () => {
		const rows = Array.from({ length: 1000 }, (_, i) => ({
			status: ['paid', 'shipped'][i % 2],
			total: i
		}));
		rows[7].status = 'shiped';
		const path = join(
			mkdtempSync(join(tmpdir(), 'arbitrary-ui-cli-')),
			'o.json'
		);
		writeFileSync(path, JSON.stringify(rows));
		const { text, warnings } = await dataSchemaFile(path);
		expect(JSON.parse(text).items.properties.status.enum).toEqual([
			'paid',
			'shipped'
		]);
		expect(text.endsWith('}\n')).toBe(true);
		expect(warnings).toEqual([expect.stringMatching(/^\$\[7\]\.status: /)]);
	});

	it('describes a pino log’s levels as the numbers written, not their names', async () => {
		const path = join(
			mkdtempSync(join(tmpdir(), 'arbitrary-ui-cli-')),
			'app.log'
		);
		writeFileSync(
			path,
			'{"level":30,"msg":"up"}\n{"level":50,"msg":"down"}\n{"level":40,"msg":"slow"}\n'
		);
		const { text } = await dataSchemaFile(path, 'none');
		expect(JSON.parse(text).items.properties.level).toEqual({
			type: 'integer'
		});
	});

	it('puts what each rule rests on in the schema, lists it by data path, or leaves it out', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'arbitrary-ui-cli-'));
		const path = join(dir, 'o.json');
		writeFileSync(
			path,
			JSON.stringify({
				orders: [
					{ id: 1, tags: ['a'] },
					{ id: 2, tags: [] }
				],
				locales: { 'cs-CZ': { decimal: ',' }, 'en-US': { decimal: '.' } }
			})
		);
		const comments = (s: unknown): string[] =>
			JSON.stringify(s).match(/"\$comment"/g) ?? [];

		const inline = await dataSchemaFile(path);
		expect(
			JSON.parse(inline.text).properties.orders.items.properties.id.$comment
		).toBe('In all 2 items. All are whole numbers');
		expect(inline.comments).toEqual([]);

		const listed = await dataSchemaFile(path, 'stdout');
		expect(comments(JSON.parse(listed.text))).toEqual([]);
		expect(listed.comments).toEqual([
			'$.orders[].id: In all 2 items. All are whole numbers',
			'$.orders[].tags: In all 2 items',
			'$.locales: Keyed by name: 2 entries',
			'$.locales.*.decimal: In all 2 entries'
		]);

		const none = await dataSchemaFile(path, 'none');
		expect(none.text).toBe(listed.text);
		expect(none.comments).toEqual([]);
	});

	it.each([
		['lists.json', nested('[', ']')],
		['objects.json', nested('{"a":[', ']}')],
		['lists.yaml', nested('[', ']')]
	])('describes %s, nested by the thousand', async (name, text) => {
		const path = join(mkdtempSync(join(tmpdir(), 'arbitrary-ui-cli-')), name);
		writeFileSync(path, text);
		const made = await dataSchemaFile(path);
		expect(made.text).toContain("past 64 levels aren't described");
		expect(made.warnings).toEqual([]);
	});

	it('reads a CSV file as the app does', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'arbitrary-ui-cli-'));
		writeFileSync(join(dir, 'a.csv'), 'id,day\n1,2026-01-02\n2,2026-01-03\n');
		const { text } = await dataSchemaFile(join(dir, 'a.csv'));
		expect(JSON.parse(text).items).toMatchObject({
			properties: {
				id: { type: 'integer' },
				day: { type: 'string', format: 'date' }
			},
			required: ['id', 'day']
		});
	});
});

describe('the masks beside a data file', () => {
	const folder = new TempFolder();
	const rows = JSON.stringify(
		Array.from({ length: 40 }, (_, i) => ({ status: ['paid', 'due'][i % 2] }))
	);

	it('keep a masked field’s values out of its schema', async () => {
		const path = folder.write({
			'o.json': rows,
			'o.aui.json': '{ "status": { "mask": "redact" } }'
		});
		const { text } = await dataSchemaFile(path);
		expect(text).not.toMatch(/paid|due/);
	});

	it('stop it where they aren’t known', async () => {
		const path = folder.write({ 'o.json': rows, 'aui.json': '{ "status": ' });
		await expect(dataSchemaFile(path)).rejects.toThrow(/masks aren't known/);
	});
});

describe('dataSchemaFile of a CSV', () => {
	it('reads its cells as the aui file beside it says', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'arbitrary-ui-cli-'));
		const path = join(dir, 'sites.csv');
		writeFileSync(path, '1,google.com\n2,youtube.com\n3,wikipedia.org\n');
		writeFileSync(join(dir, 'sites.aui.json'), '{ "$": { "header": true } }');
		const { text } = await dataSchemaFile(path);
		expect(Object.keys(JSON.parse(text).items.properties)).toEqual([
			'1',
			'google.com'
		]);
	});
});
