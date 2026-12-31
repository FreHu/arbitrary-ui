// The page `export` writes holds the options its document has a use for, and no words meant for other files.
import { describe, expect, it } from 'vitest';
import '@arbitrary-ui/shipped/install-core';
import { pageDoc } from '@arbitrary-ui/shipped/warning-samples-testing';
import type { ExportOptions } from './export-file';
import { exportPage } from './export-page';
import { options, TempFolder } from './files-testing';

const folder = new TempFolder();

/** Exports the first of `files` and gives its page's text and the document in it. */
async function pageOf(
	files: Record<string, string>,
	o: Partial<ExportOptions> = {}
) {
	const { parts } = await exportPage(
		folder.write(files),
		options<ExportOptions>(o),
		{ js: '', css: '' },
		true
	);
	const html = parts.join('');
	const doc = await pageDoc(html);
	// The page's words may say anything.
	const held = JSON.stringify({ ...doc, catalogs: undefined });
	return { html, doc, held };
}

const FOLDER =
	'{ "client": { "values": { "1": "Acme beside" } }, "ms": { "label": "Took" } }';

describe('the options in a page', () => {
	it.each([
		['a CSV', { 't.csv': 'id,ms\n1,2\n' }],
		[
			'a markdown file that embeds one',
			{ 'r.md': '[T](d/t.csv "embed")\n', 'd/t.csv': 'id,ms\n1,2\n' }
		]
	])('leave out what the folder says of other files: %s', async (_, files) => {
		const { held, doc } = await pageOf({
			...(files as Record<string, string>),
			'aui.json': FOLDER
		});
		expect(doc.auiOptions).toMatchObject({ ms: { label: 'Took' } });
		expect(held).not.toMatch(/Acme|client/);
	});

	it('leave out what the document’s own aui file says of a field that --select leaves behind', async () => {
		const { held, doc } = await pageOf(
			{
				'o.json': '{ "items": [{ "id": 1 }], "staff": [{ "pay": 5 }] }',
				'o.aui.json':
					'{ "pay": { "label": "Salary" }, "$.items[].id": { "label": "No." } }'
			},
			{ select: '$.items' }
		);
		expect(doc.auiOptions).toMatchObject({
			'$.items[].id': { label: 'No.' }
		});
		expect(held).not.toMatch(/Salary|pay/);
	});

	it('leave a mask on a file it links working, whatever the document has', async () => {
		const { html } = await pageOf({
			'r.md': '[P](p.csv)\n',
			'r.aui.json': '{ "email": { "mask": "redact" } }',
			'p.csv': 'email\nann@example.com\n'
		});
		expect(html).toContain('data-path="p.csv"');
		const file = /data-path="p\.csv"[^>]*>([^<]*)</.exec(html)![1];
		expect(atob(file.trim().split('\n').join('')) + file).not.toContain('ann@');
	});
});
