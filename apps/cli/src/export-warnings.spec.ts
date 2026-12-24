// The page `export` writes says every warning its file has, and those of the files it embeds. The pages of
// the other hosts are held to the same files (shipped's export-warnings.spec.ts).
import { describe, expect, it } from 'vitest';
import { exportHtml } from '@arbitrary-ui/viewer/export/page';
import '@arbitrary-ui/shipped/install-core';
import {
	kindsSaid,
	pageDoc,
	WARNING_SAMPLES
} from '@arbitrary-ui/shipped/warning-samples-testing';
import { exportWithEmbeds } from './embedded-files';
import type { ExportOptions } from './export-file';
import { options, TempFolder } from './files-testing';

const folder = new TempFolder();
const o = options<ExportOptions>;

/** Exports the first of `files`, written beside each other, and gives what its page holds. */
async function exported(
	files: Record<string, string | Uint8Array>,
	more: Partial<ExportOptions> = {}
) {
	const { doc, hidden, fileWarnings } = await exportWithEmbeds(
		folder.write(files),
		o(more)
	);
	const html = await exportHtml({ js: '', css: '' }, doc, { hidden });
	return { page: await pageDoc(html), said: fileWarnings };
}

describe('export', () => {
	it.each(Object.entries(WARNING_SAMPLES))(
		'writes a page that says %s of the file that has it',
		async (kind, [name, data]) => {
			const { page, said } = await exported({ [name]: data });
			expect(kindsSaid(page)).toContain(kind);
			expect(said).not.toEqual([]);
		}
	);

	it.each([
		['$.kept', [{ path: ['kept'], key: 'a', count: 2 }]],
		['$..kept', [{ path: [0], key: 'a', count: 2 }]]
	])(
		'marks, after --select %s, only the keys the page holds',
		async (query, marks) => {
			const data =
				'{ "kept": { "a": 1, "a": 2 }, "other": { "gone": 1, "gone": 2 }, "more": { "kept": 1 } }';
			const { page } = await exported({ 'keys.json': data }, { select: query });
			expect(page.duplicates).toEqual(marks);
			expect(page.warnings).toBeUndefined();
		}
	);

	it('writes a page that says what is wrong with each file it embeds, by name', async () => {
		const [, long] = WARNING_SAMPLES['long-rows'];
		const [, twice] = WARNING_SAMPLES['repeated-key'];
		const { page } = await exported({
			'report.md': '[A](long.csv "embed")\n\n[B](twice.json "embed")\n',
			'long.csv': long,
			'twice.json': twice
		});
		expect(page.warnings?.map((w) => [w.file, w.kind])).toEqual([
			['long.csv', 'long-rows'],
			['twice.json', 'repeated-key']
		]);
	});

	it('writes a page that names no key of an embedded value its mask hides', async () => {
		const { page } = await exported({
			'report.md': '[A](who.json "embed")\n',
			'report.aui.json': '{ "$.blocks.who.who": { "mask": "redact" } }',
			'who.json': '{ "who": { "ann@example.com": 1, "ann@example.com": 2 } }'
		});
		expect(page.warnings).toBeUndefined();
		expect(JSON.stringify(page)).not.toContain('ann@');
	});
});
