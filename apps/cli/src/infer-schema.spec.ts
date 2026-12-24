import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { TempFolder } from './files-testing';
import { dataSchemaFile, sharedSchemaFile } from './infer-schema';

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

describe('sharedSchemaFile', () => {
	const folder = new TempFolder();
	const order = (more: object = {}) =>
		JSON.stringify({ id: 7, total: 52, coupon: 'SPRING', ...more });

	it('requires what every file has, and counts the files', async () => {
		const paths = folder.writeAll({
			'a.json': order(),
			'b.json': order({ coupon: undefined }),
			'c.json': order({ total: 12.5 })
		});
		const { text, warnings } = await sharedSchemaFile(paths);
		const { $comment, properties, required } = JSON.parse(text);
		expect($comment).toMatch(/from the data of 3 files: /);
		expect(required).toEqual(['id', 'total']);
		expect(properties).toEqual({
			id: {
				$comment: 'In all 3 files. All are whole numbers',
				type: 'integer'
			},
			total: { $comment: 'In all 3 files', type: 'number' },
			coupon: { $comment: 'In 2 of 3 files', type: 'string' }
		});
		expect(warnings).toEqual([]);
	});

	it('takes the items of several lists as those of one', async () => {
		const paths = folder.writeAll({
			'a.csv': 'id,city\n1,Brno\n2,Oslo\n',
			'b.json': '[{ "id": 3 }]'
		});
		const { text } = await sharedSchemaFile(paths, 'none');
		expect(JSON.parse(text).items).toEqual({
			type: 'object',
			properties: { id: { type: 'integer' }, city: { type: 'string' } },
			required: ['id']
		});
	});

	it('hides in the schema what any one file’s aui file masks', async () => {
		const rows = (values: string[]) =>
			JSON.stringify(
				Array.from({ length: 60 }, (_, i) => ({ status: values[i % 2] }))
			);
		const files = {
			'a.json': rows(['paid', 'due']),
			'b.json': rows(['paid', 'late'])
		};
		const open = await sharedSchemaFile(folder.writeAll(files));
		expect(open.text).toMatch(/paid[^]*(due|late)/);
		folder.write({ 'b.aui.json': '{ "status": { "mask": "redact" } }' });
		// Whichever is read first, and with the comments listed apart too.
		for (const names of [
			['a.json', 'b.json'],
			['b.json', 'a.json']
		]) {
			const paths = names.map((name) => join(folder.dir, name));
			const made = await sharedSchemaFile(paths, 'stdout');
			expect(JSON.parse(made.text).items.properties.status).toEqual({
				type: 'string'
			});
			expect([made.text, ...made.comments].join('\n')).not.toMatch(
				/paid|due|late/
			);
		}
	});

	it('names the file a mistake is in, by its path where two share a name', async () => {
		const rows = (wrong?: number) =>
			JSON.stringify(
				Array.from({ length: 600 }, (_, i) => ({
					total: i === wrong ? 'n/a' : i
				}))
			);
		const paths = folder.writeAll({
			'may/orders.json': rows(),
			'june/orders.json': rows(7)
		});
		const { warnings } = await sharedSchemaFile(paths, 'none', folder.dir);
		expect(warnings).toEqual([
			expect.stringMatching(/^june.orders\.json: \$\[7\]\.total: /)
		]);
	});

	it('stops on files whose top differs, naming both', async () => {
		const paths = folder.writeAll({ 'a.json': '{ "id": 1 }', 'b.json': '[1]' });
		await expect(sharedSchemaFile(paths)).rejects.toThrow(
			"a.json holds an object and b.json holds a list, so one schema can't describe both."
		);
	});

	it('leaves out aui files and schemas, and gives one file its own schema', async () => {
		const paths = folder.writeAll({
			'a.json': order(),
			'a.aui.json': '{}',
			'orders.schema.json': '{}'
		});
		const said = vi.spyOn(console, 'error').mockImplementation(() => {});
		const shared = await sharedSchemaFile(paths);
		expect(said.mock.calls.flat()).toEqual([
			"warning: a.aui.json: not data, so the schema doesn't describe it.",
			"warning: orders.schema.json: not data, so the schema doesn't describe it."
		]);
		said.mockRestore();
		expect(shared).toEqual({
			...(await dataSchemaFile(paths[0])),
			data: [paths[0]]
		});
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
