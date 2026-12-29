import { describe, expect, it } from 'vitest';
import type { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { baseName, fileStem } from '@arbitrary-ui/core/input/file-name';

// Pages whose blocks the generator writes as files of their own (`blocks/<page>/<name>.<ext>`),
// so a spec can read a block by itself and the page with it inside.
const blockFiles = import.meta.glob<string>(
	['./blocks/*/*', '!./blocks/*/*.aui.json'],
	{ query: '?raw', import: 'default', eager: true }
);
const pages = import.meta.glob<string>('./*/*.md', {
	query: '?raw',
	import: 'default',
	eager: true
});

/** Finds the page a block's folder is named after: `blocks/charts/` → `getting-started/charts.md`. */
const pageOf = (folder: string) =>
	Object.entries(pages).find(([path]) => baseName(path) === `${folder}.md`);

describe('a markdown page’s blocks, as files of their own', () => {
	const entries = Object.entries(blockFiles);

	it('are there', () => {
		expect(entries.length).toBeGreaterThan(0);
	});

	it.each(entries.map(([path, text]) => [path, text]))(
		'%s reads as its block on the page does',
		(path, text) => {
			const [, , folder, file] = path.split('/');
			const page = pageOf(folder);
			expect(page, `no page for ${folder}`).toBeDefined();
			const doc = parseResponse(page![1], baseName(page![0]))
				.value as MarkdownDoc;
			const block = doc.blocks.find(
				(b) => b.kind === 'data' && b.name === fileStem(file)
			);
			expect(block, `no block #${fileStem(file)}`).toBeDefined();
			expect(parseResponse(text, file).value).toEqual(
				block!.kind === 'data' && block!.value
			);
		}
	);
});

describe('words for no value, on the page about what tools get wrong', () => {
	const [, page] = pageOf('csv-values-spreadsheets-damage')!;
	/** Returns the block's rows, the page read with `missing` as the words for no value. */
	const rows = (missing?: string[]) => {
		const doc = parseResponse(page, 'csv-values-spreadsheets-damage.md', {
			missing
		}).value as MarkdownDoc;
		const block = doc.blocks.find(
			(b) => b.kind === 'data' && b.name === 'words-for-no-value'
		);
		return (block?.kind === 'data' ? block.value : []) as Record<
			string,
			unknown
		>[];
	};

	it('NA is missing among numbers and dates, and Namibia’s code among text', () => {
		const [namibia, norway, nepal] = rows();
		expect(namibia).toMatchObject({ Code: 'NA', 'Population (millions)': 3 });
		expect(norway).not.toHaveProperty('Last census');
		expect(nepal).not.toHaveProperty('Population (millions)');
	});

	it('takes the reader’s words: without NA, it is a text beside the numbers', () => {
		const [namibia] = rows(['NULL']);
		expect(namibia['Population (millions)']).toBe(3);
		expect(rows(['NULL'])[2]['Population (millions)']).toBe('NA');
	});
});
