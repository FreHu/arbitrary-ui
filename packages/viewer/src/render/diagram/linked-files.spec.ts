import { describe, expect, it } from 'vitest';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { documentLinks } from '@arbitrary-ui/core/input/document-files';
import { inFolder } from '@arbitrary-ui/core/input/folder-path';
import { placeOfLink } from '@arbitrary-ui/core/input/follow-link';
import {
	linesOf,
	LinkedFilesModel,
	linkedFiles,
	STEP,
	type FileNode,
	type Line,
	type LinkPlaces
} from './linked-files.svelte.ts';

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
		Promise.all(
			hrefs.map((href) =>
				placeOfLink(dir, href, {
					find: (p) => inFolder(p, names),
					async kindAt(p) {
						if (p in files) return 'file';
						return (await names(p)) ? 'folder' : undefined;
					}
				})
			)
		);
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
							reads.push(path);
							return Promise.resolve(new Blob([files[path.slice(1)]]));
						}
					}
	);
	const lines = (webOpen = false) =>
		linesOf(model, top.web, new Map(), webOpen);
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
		n.inside,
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
				return `${at}(${l.says})`;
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

	it('of a linked document come as it opens, read only then; inside itself it stays closed', async () => {
		const { lines, toggle, reads } = await opened(REPORT, 'docs/report.md');
		expect(reads).toEqual([]);
		await toggle('method.md');
		await toggle('notes.md');
		expect(reads).toEqual(['/docs/method.md', '/docs/notes.md']);
		expect(shown(lines()).slice(6, 11)).toEqual([
			'docs/method.md > 2',
			'  docs/report.md top',
			'  docs/notes.md >',
			'    docs/method.md above',
			'  docs/in/orders.csv'
		]);
		await toggle('method.md');
		expect(shown(lines())).toHaveLength(10);
		// Opened again, what was open in it is.
		await toggle('method.md');
		expect(shown(lines())).toHaveLength(14);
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
			'  (none)',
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

	it('come in steps', async () => {
		const many = Array.from({ length: STEP + 5 }, (_, i) => `[${i}](${i}.csv)`);
		const { lines } = await opened({ 'a.md': many.join(' ') }, 'a.md');
		expect(shown(lines()).at(-1)).toBe('+5');
		expect(lines()).toHaveLength(STEP + 2);
	});
});
