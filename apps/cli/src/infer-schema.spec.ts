import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dataSchemaFile } from './infer-schema';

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
