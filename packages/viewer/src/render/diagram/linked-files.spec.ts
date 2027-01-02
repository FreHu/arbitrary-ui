import { describe, expect, it } from 'vitest';
import { namedFences, parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { documentLinks } from '@arbitrary-ui/core/input/document-files';
import { placesOfLinks } from '@arbitrary-ui/core/input/follow-link';
import {
	EXPANDED,
	linesOf,
	LinkedFilesModel,
	linkedFiles,
	STEP,
	type FileNode,
	type Line
} from './linked-files.svelte.ts';
import { layOutLinked } from './linked-layout';
import type { LinkPlaces } from '../links';

/** Makes a folder of `files`, and the model of the document `own` in it; `alone`, a host that reads nothing beside it. */
async function opened(
	files: Record<string, string>,
	own: string,
	{ alone = false } = {}
) {
	const reads: string[] = [];
	const names = (dir: string) => {
		const pre = dir && `${dir}/`;
		const all = Object.keys(files).filter((f) => f.startsWith(pre));
		return Promise.resolve(
			all.length
				? [...new Set(all.map((f) => f.slice(pre.length).split('/')[0]))]
				: undefined
		);
	};
	const dir = own.split('/').slice(0, -1).join('/');
	const linkPlaces: LinkPlaces = (hrefs) =>
		placesOfLinks(dir, hrefs, names, async (p) => {
			if (p in files) return 'file';
			return (await names(p)) ? 'folder' : undefined;
		});
	const links = documentLinks(parseMarkdown(files[own]));
	const hrefs = links.map((l) => l.href);
	const top = linkedFiles(
		links,
		alone ? undefined : await linkPlaces(hrefs),
		hrefs
	);
	const model = new LinkedFilesModel(
		() => top,
		() => own,
		() =>
			alone
				? {}
				: {
						linkPlaces,
						localFile(path) {
							const text = files[path.slice(1)];
							if (text === undefined) return Promise.resolve(undefined);
							reads.push(path);
							return Promise.resolve(new Blob([text]));
						}
					}
	);
	const lines = (webOpen = false) => {
		model.webOpen = webOpen;
		return linesOf(model, top.web);
	};
	/** Opens, or closes, the line of the file `name`, the first there is. */
	const toggle = (name: string) =>
		model.toggle(
			lines().find(
				(l): l is Line & { kind: 'file' } =>
					l.kind === 'file' && l.node.file.name === name
			)!.node
		);
	return { model, lines, toggle, reads };
}

const marks = (n: FileNode) =>
	[
		n.file.found === 'file' ? '' : n.file.found,
		n.opens && '>',
		n.inside && 'inside',
		n.file.times > 1 && n.file.times
	]
		.filter(Boolean)
		.join(' ');
/** Writes the lines as the list shows them, two spaces a level. */
const shown = (lines: Line[]) =>
	lines.map((l) => {
		const at = '  '.repeat('depth' in l ? l.depth : 0);
		switch (l.kind) {
			case 'heading':
				return `# ${l.group} ${l.count}`;
			case 'file':
				return `${at}${l.node.file.folder}${l.node.file.name} ${marks(l.node)}`.trimEnd();
			case 'note':
				return `${at}(${l.read.kind})`;
			case 'fence':
				return `\`${l.fence.lang} ${l.fence.name} @${l.fence.path.join('.')}`;
			case 'more':
				return `${at}+${l.left}`;
			case 'web':
				return `web ${l.count}`;
			case 'page':
				return `${at}${l.href}`;
		}
	});

const REPORT = {
	'docs/report.md':
		'![M](map.png) [m](method.md) [m](./method.md#x) [no](old.csv) [dir](../data/) [up](../../x.md) [w](https://x.example/a)\n\n[O](in/orders.csv "embed")\n',
	'docs/method.md': '[r](report.md) [n](notes.md) [o](in/orders.csv)',
	'docs/notes.md': '[m](method.md) [w](https://x.example/b)',
	'docs/empty.md': 'Nothing.',
	'docs/map.png': '',
	'docs/in/orders.csv': 'a\n1',
	'data/x.csv': ''
};

describe('the files a document shows and links to', () => {
	it('are listed in groups, the missing ones first, the web pages as one line', async () => {
		const { lines } = await opened(REPORT, 'docs/report.md');
		expect(shown(lines())).toEqual([
			'# missing 1',
			'docs/old.csv missing',
			'# shown 2',
			'docs/map.png',
			'docs/in/orders.csv',
			'# linked 3',
			'docs/method.md > 2',
			'data folder',
			'../../x.md outside',
			'web 1'
		]);
		expect(shown(lines(true)).at(-1)).toBe('  https://x.example/a');
	});

	it('are never called missing where the host reads nothing beside the document, nor open', async () => {
		const { lines } = await opened(REPORT, 'docs/report.md', { alone: true });
		expect(shown(lines())).toEqual([
			'# shown 2',
			'map.png unknown',
			'in/orders.csv unknown',
			'# linked 4',
			'method.md unknown 2',
			'old.csv unknown',
			'../data unknown',
			'../../x.md unknown',
			'web 1'
		]);
	});

	it('of a linked document come as it opens, read only then', async () => {
		const { lines, toggle, reads } = await opened(REPORT, 'docs/report.md');
		expect(reads).toEqual([]);
		await toggle('method.md');
		await toggle('notes.md');
		expect(reads).toEqual(['/docs/method.md', '/docs/notes.md']);
		expect(shown(lines()).slice(6, 11)).toEqual([
			'docs/method.md > 2',
			'  docs/report.md > inside',
			'  docs/notes.md >',
			'    docs/method.md > inside',
			'  docs/in/orders.csv'
		]);
		await toggle('method.md');
		expect(shown(lines())).toHaveLength(10);
		// Opened again, what was open in it is.
		await toggle('method.md');
		expect(shown(lines())).toHaveLength(14);
	});

	it('open inside themselves too, one level a click', async () => {
		const { model, lines, toggle } = await opened(
			{ 'a.md': '[b](b.md)', 'b.md': '[a](a.md)' },
			'a.md'
		);
		await toggle('b.md');
		await toggle('a.md');
		expect(shown(lines())).toEqual([
			'# linked 1',
			'b.md >',
			'  a.md > inside',
			'    b.md > inside'
		]);
		const deepest = lines().at(-1)!;
		if (deepest.kind === 'file') await model.toggle(deepest.node);
		expect(shown(lines()).slice(4)).toEqual(['      a.md > inside']);
		expect(layOutLinked(model).map((b) => b.node?.file.name)).toEqual([
			undefined,
			'b.md',
			'a.md',
			'b.md'
		]);
	});

	it('say so where a linked document has none, or can’t be read', async () => {
		const { lines, toggle } = await opened(
			{
				...REPORT,
				'docs/report.md': '[e](empty.md) [b](broken.md)',
				'docs/broken.md': ''
			},
			'docs/report.md'
		);
		await toggle('empty.md');
		expect(shown(lines())).toEqual([
			'# linked 2',
			'docs/empty.md >',
			'  (read)',
			'docs/broken.md >'
		]);
	});

	it('read a document at the top of the folder', async () => {
		const { lines, toggle } = await opened(
			{ 'a.md': '[b](b.md)', 'b.md': '[c](sub/c.md)', 'sub/c.md': '' },
			'a.md'
		);
		await toggle('b.md');
		expect(shown(lines())).toEqual(['# linked 1', 'b.md >', '  sub/c.md >']);
	});

	it('take a name in a table for a file only where there is one', async () => {
		const { lines } = await opened(
			{ 'a.md': '| f |\n| - |\n| b.csv |\n| c.csv |', 'b.csv': '' },
			'a.md'
		);
		expect(shown(lines())).toEqual(['# linked 1', 'b.csv']);
	});

	it('stand with the document’s fenced blocks that have a name, of data or not', async () => {
		const doc = parseMarkdown(
			'# T\n\n```csv #orders\na\n1\n```\n\n```csv\nb\n2\n```\n\nText.\n\n```mermaid #flow\nflowchart LR\n```\n\n```json #broken\n{\n```\n'
		);
		const { model } = await opened({ 'a.md': '' }, 'a.md');
		expect(shown(linesOf(model, [], namedFences(doc)))).toEqual([
			'# shown 3',
			'`csv orders @blocks.1.value',
			'`mermaid flow @blocks.3.text.1',
			'`json broken @blocks.3.text.2'
		]);
	});

	it('come in steps', async () => {
		const many = Array.from({ length: STEP + 5 }, (_, i) => `[${i}](${i}.csv)`);
		const { lines } = await opened({ 'a.md': many.join(' ') }, 'a.md');
		expect(shown(lines()).at(-1)).toBe('+5');
		expect(lines()).toHaveLength(STEP + 2);
	});
});

describe('the diagram of linked files', () => {
	it('has a box for each document open, hung from the row that links to it, as the list has it', async () => {
		const { model, toggle } = await opened(REPORT, 'docs/report.md');
		const boxes = () =>
			layOutLinked(model).map((b) => [
				b.node?.file.name ?? 'top',
				b.rows.map((r) => r.file.name).join(' '),
				b.from && `${b.from.box}:${b.from.row}`
			]);
		expect(boxes()).toEqual([
			['top', 'old.csv map.png orders.csv method.md data x.md', undefined]
		]);
		await toggle('method.md');
		await toggle('notes.md');
		expect(boxes().slice(1)).toEqual([
			['method.md', 'report.md notes.md orders.csv', '0:3'],
			['notes.md', 'method.md', '1:1']
		]);
	});

	it('keeps its boxes apart', async () => {
		const files = Object.fromEntries(
			Array.from({ length: 12 }, (_, i) => [
				`${i}.md`,
				Array.from({ length: 12 }, (_, j) => `[${j}](${j}.md)`).join(' ')
			])
		);
		const { model, toggle } = await opened(files, '0.md');
		for (const i of [3, 5, 9]) await toggle(`${i}.md`);
		const boxes = layOutLinked(model);
		expect(boxes).toHaveLength(4);
		const column = boxes.slice(1).sort((a, b) => a.y - b.y);
		for (const [i, b] of column.entries())
			if (i)
				expect(b.y).toBeGreaterThan(column[i - 1].y + column[i - 1].height);
	});
});

describe('the documents open as a view comes back', () => {
	const FILES = {
		'a.md': '[b](b.md) [c](c.md)',
		'b.md': '[d](d.md)',
		'c.md': '[e](e.md)',
		'd.md': '',
		'e.md': ''
	};

	it('show as they were, then as their files are now', async () => {
		const files: Record<string, string> = { ...FILES };
		const { model, lines } = await opened(files, 'a.md');
		await model.expandAll(undefined, true);
		const { reads } = model;
		const place = model.place();
		files['b.md'] = '[e](e.md)';
		delete files['e.md'];
		delete files['d.md'];
		await model.restore(place, reads);
		expect(shown(lines())).toEqual([
			'# linked 2',
			'b.md >',
			'  d.md >',
			'c.md >',
			'  e.md >'
		]);
		await model.readAgain();
		expect(shown(lines())).toEqual([
			'# linked 2',
			'b.md >',
			'  e.md missing',
			'c.md >',
			'  e.md missing'
		]);
		delete files['c.md'];
		await model.readAgain();
		expect(shown(lines()).slice(3)).toEqual(['c.md >', '  (failed)']);
	});

	it('are each read once', async () => {
		const { model, reads } = await opened(
			{ ...FILES, 'c.md': '[b](b.md)' },
			'a.md'
		);
		await model.expandAll(undefined, true);
		await model.expandAll(undefined, true);
		reads.length = 0;
		await model.readAgain();
		expect(reads.toSorted()).toEqual(['/b.md', '/c.md', '/d.md']);
	});
});

describe('Expand all', () => {
	const ring = (n: number) =>
		Object.fromEntries(
			Array.from({ length: n }, (_, i) => [
				`${i}.md`,
				`[a](${(i + 1) % n}.md) [b](${(i * 3 + 7) % n}.md) [c](${(i + n - 1) % n}.md)`
			])
		);
	const openNames = (lines: Line[]) =>
		lines.flatMap((l) =>
			l.kind === 'file' && l.node.read ? [l.node.file.name] : []
		);

	it('opens each document once, in notes that link in circles too', async () => {
		const { model, lines, reads } = await opened(ring(50), '0.md');
		expect(await model.expandAll()).toBe(true);
		const names = openNames(lines());
		expect(names).toHaveLength(49);
		expect(new Set(names).size).toBe(49);
		expect(reads).toHaveLength(49);
		expect(layOutLinked(model)).toHaveLength(50);
		model.collapseAll();
		expect(openNames(lines())).toEqual([]);
	});

	it('ends on documents that link in a circle, a level at a time and from one opened inside itself too', async () => {
		const { model, lines } = await opened(
			{
				'a.md': '[b](b.md)',
				'b.md': '[c](c.md) [a](a.md)',
				'c.md': '[b](b.md)'
			},
			'a.md'
		);
		const whole = [
			'# linked 1',
			'b.md >',
			'  c.md >',
			'    b.md > inside',
			'  a.md > inside'
		];
		for (let i = 0; i < 4; i++) await model.expandAll(undefined, true);
		expect(shown(lines())).toEqual(whole);
		await model.expandAll();
		expect(shown(lines())).toEqual(whole);
		const again = lines().at(-1)!;
		if (again.kind !== 'file') throw new Error(again.kind);
		// Closed, it is the arrow's to open.
		await model.expandAll(again.node);
		expect(shown(lines())).toEqual(whole);
		await model.toggle(again.node);
		for (let i = 0; i < 4; i++) await model.expandAll(undefined, true);
		await model.expandAll();
		expect(shown(lines())).toEqual([...whole, '    b.md > inside']);
	});

	it('opens and closes what is under one document', async () => {
		const { model, lines } = await opened(
			{
				'a.md': '[b](b.md) [c](c.md)',
				'b.md': '[d](d.md)',
				'c.md': '',
				'd.md': ''
			},
			'a.md'
		);
		await model.expandAll(model.under()[0]);
		expect(openNames(lines())).toEqual(['b.md', 'd.md']);
		model.collapseAll(model.under()[0]);
		expect(openNames(lines())).toEqual([]);
	});

	it('opens one level at a time, a document open elsewhere too', async () => {
		const { model, lines } = await opened(
			{
				'a.md': '[b](b.md) [c](c.md)',
				'b.md': '[c](c.md)',
				'c.md': '[d](d.md)',
				'd.md': ''
			},
			'a.md'
		);
		await model.expandAll(undefined, true);
		expect(openNames(lines())).toEqual(['b.md', 'c.md']);
		await model.expandAll(undefined, true);
		expect(openNames(lines())).toEqual(['b.md', 'c.md', 'c.md', 'd.md']);
	});

	it('stops at its limit and says so', async () => {
		const { model } = await opened(ring(EXPANDED + 20), '0.md');
		expect(await model.expandAll()).toBe(false);
		expect(model.open.size).toBe(EXPANDED);
	});

	it('ends when everything is closed while it reads', async () => {
		const { model } = await opened(ring(50), '0.md');
		const work = model.expandAll();
		model.reset();
		await work;
		expect(model.open.size).toBe(0);
	});

	it('draws the box of a document far down a long list', async () => {
		const links = Array.from({ length: 40 }, (_, i) => `[${i}](${i}.csv)`);
		const { model } = await opened(
			{ 'a.md': `${links.join(' ')} [z](z.md)`, 'z.md': '' },
			'a.md'
		);
		await model.expandAll();
		expect(layOutLinked(model).map((b) => b.node?.file.name)).toEqual([
			undefined,
			'z.md'
		]);
	});
});
