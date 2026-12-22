import { describe, expect, it } from 'vitest';
import { MAX_DEPTH, MAX_FILES, readEntries, takeDrop } from './drop';
import { entryOf, handbook, type Tree } from './drop-testing';

describe('a drop in a browser that only reads what is dropped', () => {
	it('takes a folder as entries, files alone as files', () => {
		const items = (e: FileSystemEntry) =>
			[
				{ kind: 'file', webkitGetAsEntry: () => e }
			] as unknown as DataTransferItem[];
		expect(takeDrop({ items: items(handbook), files: [] }, false).kind).toBe(
			'entries'
		);
		expect(
			takeDrop({ items: items(entryOf('a.json', '[]')), files: [] }, false).kind
		).toBe('files');
	});

	it("reads a folder's data files and what opens with them, by their path in it", async () => {
		const { once, folders } = await readEntries([handbook]);
		expect(folders).toEqual(['handbook']);
		expect(once.map((f) => f.name)).toEqual([
			'docs/deep.yaml',
			'orders.aui.json',
			'orders.json',
			'setup.md'
		]);
		expect(await once[0].text()).toBe('a: 1');
	});

	it('keeps the folders’ own names where several are dropped: they may be all that tells two files apart', async () => {
		const { once } = await readEntries([
			entryOf('en', { 'app.json': '{}' }),
			entryOf('cs', { 'app.json': '{}' })
		]);
		expect(once.map((f) => f.name)).toEqual(['cs/app.json', 'en/app.json']);
	});

	it('says what its limits left out: files past the cap, folders too deep', async () => {
		const many = Object.fromEntries(
			Array.from({ length: MAX_FILES + 1 }, (_, i) => [`${i}.json`, '[]'])
		);
		// The cap counts files that open only: other files beside them don't fill it.
		const full = await readEntries([
			entryOf('full', {
				...Object.fromEntries(
					Array.from({ length: MAX_FILES - 1 }, (_, i) => [`${i}.json`, '[]'])
				),
				'last.json': '[]',
				'photo.raw': 'x'
			})
		]);
		expect(full.once).toHaveLength(MAX_FILES);
		expect(full.cut).toBeUndefined();

		const crowded = await readEntries([entryOf('crowded', many)]);
		expect(crowded.once).toHaveLength(MAX_FILES);
		expect(crowded.cut).toBe('files');

		// Each level a folder inside the last: the deepest read holds `MAX_DEPTH` folders above it.
		const nest = (levels: number): Tree =>
			levels ? { 'a.json': '[]', down: nest(levels - 1) } : { 'a.json': '[]' };
		const shallow = await readEntries([entryOf('shallow', nest(MAX_DEPTH))]);
		expect(shallow.once).toHaveLength(MAX_DEPTH + 1);
		expect(shallow.cut).toBeUndefined();
		const deep = await readEntries([entryOf('deep', nest(MAX_DEPTH + 1))]);
		expect(deep.once).toHaveLength(MAX_DEPTH + 1);
		expect(deep.cut).toBe('deep');

		// A folder left out on purpose, not by a limit, isn't news.
		const ignoredDeep = await readEntries([
			entryOf('repo', { ...nest(MAX_DEPTH), node_modules: { a: nest(9) } })
		]);
		expect(ignoredDeep.cut).toBeUndefined();

		// Too deep first: a folder past the cap isn't read, so isn't known to be too deep.
		expect(
			(
				await readEntries([
					entryOf('both', { ...nest(MAX_DEPTH + 1), ...many })
				])
			).cut
		).toBe('both');
	});

	it('leaves out what its .gitignore names and .git, as an opened folder does, and reads other dot folders', async () => {
		const src = {
			'.gitignore': 'local.json',
			'b.json': '[]',
			'local.json': '[]'
		};
		const repo = entryOf('repo', {
			'.gitignore': 'build/\n*.log.json\n',
			'a.json': '[]',
			'debug.log.json': '[]',
			build: { 'out.json': '[]' },
			'.git': { 'config.json': '{}' },
			'.vscode': { 'settings.json': '{}' },
			src
		});
		const { once } = await readEntries([repo]);
		expect(once.map((f) => f.name)).toEqual([
			'.vscode/settings.json',
			'a.json',
			'src/b.json'
		]);
	});
});
