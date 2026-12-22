import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { exportFile, type ExportOptions } from './export-file';
import { options, TempFolder } from './files-testing';
import { textArg } from './text-input';
import '@arbitrary-ui/shipped/install-core';

const folder = new TempFolder();

/** Writes `text` as Windows PowerShell does: `Out-File -Encoding utf8` marks UTF-8, `>` writes UTF-16. */
const AS_WRITTEN: [string, (text: string) => Buffer][] = [
	['UTF-8 with a mark', (text) => Buffer.from(`\uFEFF${text}`, 'utf8')],
	['UTF-16', (text) => Buffer.from(`\uFEFF${text}`, 'utf16le')]
];

describe.each(AS_WRITTEN)('files saved as %s', (_, bytes) => {
	it('beside the data are read', async () => {
		const path = folder.write({ 'orders.json': '[{ "amount": 3 }]' });
		const files = {
			'orders.aui.json': '{ "amount": { "label": "Částka" } }',
			'orders.css': 'td { color: red }',
			'orders.schema.json':
				'{ "items": { "properties": { "amount": { "description": "In euros" } } } }'
		};
		for (const [name, text] of Object.entries(files))
			writeFileSync(join(folder.dir, name), bytes(text));
		const { doc, warnings } = await exportFile(path, options<ExportOptions>());
		expect(warnings).toEqual([]);
		expect(doc.auiOptions.amount).toEqual({ label: 'Částka' });
		expect(doc.css).toBe('td { color: red }');
		expect(Object.values(doc.schemaOptions ?? {})).toContainEqual(
			expect.objectContaining({ description: 'In euros' })
		);
	});

	it('given by a flag are read', () => {
		folder.write({ 'x.json': '' });
		const path = join(folder.dir, 'options.json');
		writeFileSync(path, bytes('{"a": {}}'));
		expect(textArg(path, true)).toBe('{"a": {}}');
	});
});
