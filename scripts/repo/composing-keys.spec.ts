// While an input method composes a word (Japanese, Chinese, Korean), Enter accepts the word and Esc
// drops it. A file that acts on either asks `composing` first (viewer/src/render/typing.ts), or is
// listed here with why no key of a composed word reaches it.
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '../..');

/** Matches a key read as Enter or Esc: compared, a `case`, or a line of a table of keys. */
const READS =
	/\bkey\s*[!=]==\s*'(?:Enter|Escape)'|case '(?:Enter|Escape)':|^\s*(?:Enter|Escape):\s/m;

/** Lists the files whose Enter and Esc are pressed where no text is typed. */
const NOTHING_TYPED: Record<string, string> = {
	'packages/viewer/src/render/Primitive.svelte': 'on a button or a link',
	'packages/viewer/src/render/charts/TreemapChart.svelte': 'on a drawn group',
	'packages/viewer/src/render/charts/chart.svelte.ts': 'on the drawing itself',
	'packages/viewer/src/render/diagram/DocumentStructure.svelte':
		'on the drawing, which holds no field',
	'packages/viewer/src/render/diagram/Outline.svelte':
		'leaves its fields first',
	'packages/viewer/src/render/markdown/MarkdownDocument.svelte':
		'on the front matter itself',
	'packages/viewer/src/render/markdown/prose-editing.ts':
		'on a part of the text that isn’t open',
	'packages/viewer/src/render/maximize.svelte.ts':
		'leaves a field’s keys first',
	'packages/viewer/src/render/table/row-commands.ts': 'on a row',
	'packages/viewer/src/render/table/selection.svelte.ts':
		'on the table, which leaves its fields’ keys',
	'packages/viewer/src/render/table/TableView.svelte':
		'on the table, which leaves its fields’ keys',
	'packages/viewer/src/render/toast.ts': 'on the toast’s button'
};

const reading = globSync('{packages,apps}/*/src/**/*.{ts,svelte}', {
	cwd: root
})
	.map((f) => f.replaceAll('\\', '/'))
	.filter((f) => !/\.spec\.ts$|testing\.ts$/.test(f))
	.map((file) => ({
		file,
		text: readFileSync(path.join(root, file), 'utf8')
	}))
	.filter(({ text }) => READS.test(text));

describe('a key read as Enter or Esc', () => {
	it('is asked first whether an input method takes it', () => {
		expect(
			reading
				.filter(
					({ file, text }) =>
						!text.includes('composing(') && !(file in NOTHING_TYPED)
				)
				.map((r) => r.file)
		).toEqual([]);
	});

	it('is not excused in a file that no longer reads it, or asks', () => {
		const excused = new Set(
			reading.filter((r) => !r.text.includes('composing(')).map((r) => r.file)
		);
		expect(Object.keys(NOTHING_TYPED).filter((f) => !excused.has(f))).toEqual(
			[]
		);
	});
});
