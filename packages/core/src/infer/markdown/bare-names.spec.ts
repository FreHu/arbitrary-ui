// Every place that looks a bare name up in the options answers alike: it reaches a markdown file's data, and never
// what holds it (nameAt). A new lookup gets a case here.
import { describe, expect, it } from 'vitest';
import { keysPlaced, setHere } from '../column-names';
import { masked, maskedPair, placedOptions, queried } from '../as-shown';
import {
	EACH,
	matchingKeys,
	resolveOptions,
	type AuiOptions,
	type Path
} from '../aui';
import { internalKey, valueAt } from '../guards';
import type { MarkdownDoc } from '../markdown';
import { KEY_COLUMN, NOTE_COLUMN, VALUE_COLUMN } from '../shape';
import { GROUP_COUNT, GROUP_ROWS } from '../table';
import { unmatchedKeys } from '../unmatched-keys';
import { unusedMasks, withFilesRead } from '../unused-masks';
import { parseResponse } from '../wire';
import { toldBy } from '../../input/file-warnings';
import { masksFor } from '../../input/masked-file';
import { blockEditPattern } from './markdown-options';
import { embedOptions } from './markdown-embeds';

const NAMES = ['value', 'text', 'rows', 'frontMatter'];
const MASK = { mask: 'redact' } as const;
const text = (name: string) =>
	`---\ntitle: T\n---\n\nWords.\n\n\`\`\`csv #sales\n${name},n\nin-block,1\n\`\`\`\n\n| ${name} | n |\n| --- | --- |\n| in-table | 1 |\n`;
const read = (name: string) =>
	parseResponse(text(name), 'a.md').value as MarkdownDoc;
/** Lists the places a markdown file holds its data in. */
const HOLDERS: Path[] = [
	['frontMatter'],
	['blocks', 0, 'text'],
	['blocks', 1, 'value'],
	['blocks', 2, 'rows']
];
const COLUMNS = (name: string): Path[] => [
	['blocks', 1, 'value', 0, name],
	['blocks', 1, 'value', EACH, name],
	['blocks', 2, 'rows', EACH, name]
];

describe.each(NAMES)('a bare %s in a markdown document', (name) => {
	const doc = read(name);
	const options: AuiOptions = { [name]: MASK };
	const placed = placedOptions(doc, options);

	it('reaches the columns, and nothing that holds them', () => {
		for (const at of COLUMNS(name)) {
			expect(resolveOptions(placed, at)).toEqual(MASK);
			expect(matchingKeys(placed, at)).toHaveLength(1);
		}
		for (const at of HOLDERS) {
			expect(resolveOptions(placed, at)).toBeUndefined();
			expect(matchingKeys(placed, at)).toEqual([]);
		}
	});

	it('is read so from copies of the options, laid over others and placed again', () => {
		const copy = JSON.parse(
			JSON.stringify({ n: { label: 'N' }, ...placedOptions(doc, placed) })
		) as AuiOptions;
		expect(resolveOptions(copy, COLUMNS(name)[0])).toEqual(MASK);
		for (const at of HOLDERS) expect(resolveOptions(copy, at)).toBeUndefined();
	});

	it('masks the columns alone', () => {
		const shown = masked(doc, options) as MarkdownDoc;
		expect(shown.frontMatter).toEqual({ title: 'T' });
		expect(shown.blocks[0]).toBe(doc.blocks[0]);
		for (const at of HOLDERS.slice(2))
			expect(valueAt(queried(shown), at)).toEqual([
				{ [name]: '••••••••', n: 1 }
			]);
	});

	it('masks them so in a file compared with another, and in one inside another', () => {
		const pair = maskedPair(
			['a', 'b'].map((key) => ({ key, text: text(name), markdown: true })),
			options
		);
		for (const t of pair) {
			expect(t).toContain('Words.');
			expect(t).toContain('title: T');
			expect(t).not.toMatch(/in-(?:block|table)/);
		}
		const outer = withFilesRead(
			parseResponse('[In](in.md "embed")', 'o.md').value as MarkdownDoc,
			() => doc
		);
		const inner = valueAt(queried(masked(outer, options)), [
			'blocks',
			0,
			'value'
		]) as MarkdownDoc;
		expect(inner.blocks[0]).toBe(doc.blocks[0]);
		expect(JSON.stringify(inner)).not.toMatch(/in-(?:block|table)/);
	});

	it('is a path to the columns alone where an embedded file sets it', () => {
		const under = ['blocks', 5, 'value'];
		const at = embedOptions(options, under, doc);
		expect(
			resolveOptions(at, [...under, 'blocks', 1, 'value', EACH, name])
		).toEqual(MASK);
		for (const h of HOLDERS)
			expect(resolveOptions(at, [...under, ...h])).toBeUndefined();
	});

	it('is told as matching nothing where no field has the name', () => {
		const other = read('price');
		expect(unmatchedKeys([name], other, options)).toEqual([{ name }]);
		expect(unusedMasks([name], other, options)).toEqual([{ name }]);
		expect(unmatchedKeys([name], doc, options)).toEqual([]);
		expect(unusedMasks([name], doc, options)).toEqual([]);
	});

	it('is written back as it was, and set on no table', () => {
		const [key] = Object.keys(placed);
		expect(blockEditPattern(key, options, doc)).toBe(name);
		const own = keysPlaced({ [name]: ['mask'] }, doc);
		for (const at of HOLDERS) expect(setHere(own, at).size).toBe(0);
	});

	it('goes with a file the document embeds as the name it is', () => {
		const value = parseResponse('[D](d.csv "embed")', 'a.md').value;
		expect(masksFor('d.csv', { value, auiOptions: options, dir: '' })).toEqual(
			options
		);
	});

	it('reaches a JSON file’s field of the name, wherever it is', () => {
		const json = { blocks: [{ [name]: 1 }], frontMatter: 2 };
		const own = placedOptions(json, options);
		expect(own).toBe(options);
		expect(resolveOptions(own, ['blocks', 0, name])).toEqual(MASK);
		expect(masked(json, options)).not.toEqual(json);
	});
});

it.each([
	['NOTE_COLUMN', NOTE_COLUMN],
	['KEY_COLUMN', KEY_COLUMN],
	['VALUE_COLUMN', VALUE_COLUMN],
	['GROUP_COUNT', GROUP_COUNT],
	['GROUP_ROWS', GROUP_ROWS],
	['one called as a marked key starts', internalKey('name')]
])('reaches a column of ours by its own name: %s', (_, column) => {
	const options: AuiOptions = { [column]: { hidden: true } };
	for (const doc of [{ a: 1 }, read('value')]) {
		const placed = placedOptions(doc, options);
		expect(resolveOptions(placed, ['a', EACH, column])).toEqual({
			hidden: true
		});
		expect(matchingKeys(placed, ['a', EACH, column])).toEqual([
			{ placed: column, written: column }
		]);
	}
});

it('masks what a warning names of a block, by the block’s name or the column’s', () => {
	const cells = Array.from({ length: 30 }, (_, i) => `${i},5\n`).join('');
	const md = `\`\`\`csv #sales\nvalue,n\n${cells}\`\`\`\n`;
	const unread = [
		{ path: ['blocks', 0, 'value', EACH, 'value'], count: 1, text: 'secret' }
	];
	const parsed = { value: parseResponse(md, 'a.md').value, unread };
	for (const key of ['value', '$.blocks.sales[].value'])
		expect(toldBy(parsed as never, { [key]: MASK }).unread).toEqual([
			{ ...unread[0], text: undefined }
		]);
});
