// A bare name in a markdown document's aui file is a column or field of its data, never what holds the data: the
// document as read keeps each paragraph under `text`, each data block under `value`, each pipe table under `rows`.
import { describe, expect, it } from 'vitest';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import Preview from '../Preview.svelte';
import { renderView } from '../table-testing';
import '../layout.css';

const NAMES = ['value', 'text', 'rows', 'frontMatter'] as const;
const row = (name: string, cell: string) => `${name},n\n${cell},1\n`;

/** Holds the files the document embeds, each with a column of the name; `inner.md` has blocks of its own. */
const files = (name: string): Record<string, string> => ({
	'data.csv': row(name, 'in-file'),
	'inner.md': `Inner words.\n\n\`\`\`csv\n${row(name, 'in-inner')}\`\`\`\n`
});
const doc = (name: string) =>
	[
		`---\ntitle: Head\n${name}: in-front\n---`,
		'Some words.',
		`\`\`\`csv #sales\n${row(name, 'in-block')}\`\`\``,
		`| ${name} | n |\n| --- | --- |\n| in-table | 1 |`,
		'[Data](data.csv "embed")',
		'[Inner](inner.md "embed")'
	].join('\n\n');

/** Shows the document with a column called `name` in each part, and gives its text once every file in it shows. */
async function shown(name: string, auiOptions: AuiOptions, least = 4) {
	const container = document.body;
	const found = files(name);
	await renderView(Preview, {
		value: parseResponse(doc(name), 'a.md').value,
		auiOptions,
		format: { locale: 'en-US', timeZone: 'UTC' },
		localFile: (path: string) =>
			Promise.resolve(path in found ? new Blob([found[path]]) : undefined)
	});
	await expect
		.poll(() => container.querySelectorAll('.au-table').length)
		.toBeGreaterThanOrEqual(least);
	return container;
}
const CELLS = ['in-front', 'in-block', 'in-table', 'in-file', 'in-inner'];
const WORDS = ['Some words.', 'Inner words.', 'Head'];

describe.each(NAMES)(
	'a bare %s in the aui file of a markdown document',
	(name) => {
		it.each([
			['hides', { hidden: true }],
			['masks', { mask: 'redact' }]
		] as const)('%s the column alone, wherever it is', async (_, options) => {
			const container = await shown(name, { [name]: options });
			const text = container.textContent;
			for (const words of WORDS) expect(text).toContain(words);
			for (const cell of CELLS) expect(text).not.toContain(cell);
			expect(
				container.querySelectorAll('.au-table [data-key="n"]').length
			).toBeGreaterThanOrEqual(8);
		});

		it('labels the column, and no block', async () => {
			const container = await shown(name, { [name]: { label: 'Worth' } });
			for (const table of container.querySelectorAll('.au-table'))
				expect(table.textContent).toContain('Worth');
			for (const caption of container.querySelectorAll('figcaption'))
				expect(caption.textContent).not.toContain('Worth');
		});
	}
);

it('leaves a block masked whole to its path', async () => {
	const container = await shown(
		'value',
		{ '$.blocks.sales': { mask: 'redact' } },
		3
	);
	expect(container.textContent).not.toContain('in-block');
	expect(container.textContent).toContain('in-table');
});
