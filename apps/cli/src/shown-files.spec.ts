import {
	chmodSync,
	existsSync,
	readdirSync,
	readFileSync,
	symlinkSync,
	utimesSync,
	writeFileSync
} from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { described, describedSave } from '@arbitrary-ui/chat/described';
import type { Edit, FilePart, Save } from '@arbitrary-ui/chat/protocol';
import { describe, expect, it } from 'vitest';
import { POWERSHELL, TempFolder } from './files-testing';
import { ShownFiles, viewsFolder } from './shown-files';

const folder = new TempFolder();
const shown = () => new ShownFiles(join(folder.dir, 'views'));
const edit = (e: Partial<Edit>): Edit[] => [
	{ line: 1, was: '', now: '', start: 0, end: 0, ...e }
];

describe('ShownFiles', () => {
	it('gives a file whole, with what lies beside it', async () => {
		const file = folder.write({
			'a.csv': 'a,b\n1,2\n',
			'a.aui.json': '{"a": {"label": "A"}}',
			'aui.json': '{"b": {"hidden": true}}'
		});
		const { first } = await shown().open(file);
		expect(gunzipSync(Buffer.from(first.chunk, 'base64')).toString()).toBe(
			'a,b\n1,2\n'
		);
		expect(first).toMatchObject({ name: 'a.csv', writes: true, parts: 1 });
		expect(first.beside.auiText).toContain('label');
		expect(first.beside.folderAui[0].text).toContain('hidden');
	});

	it.each(POWERSHELL)(
		'reads what lies beside a file saved as %s',
		async (_, bytes) => {
			const file = folder.write({
				'a.csv': 'a,b\n1,2\n',
				'a.aui.json': bytes('{"a": {"mask": true}}'),
				'aui.json': bytes('{"b": {"hidden": true}}')
			});
			const { beside } = (await shown().open(file)).first;
			expect(beside.auiText).toBe('{"a": {"mask": true}}');
			expect(beside.folderAui[0].text).toBe('{"b": {"hidden": true}}');
		}
	);

	it('remembers a view for a server started later', async () => {
		const file = folder.write({ 'a.json': '[1]' });
		const { view, first } = await shown().open(file);
		const later = shown();
		expect(await later.part({ view, part: 0, have: first.version })).toEqual({
			same: true
		});
		expect(
			later.save({
				view,
				file: 'a.json',
				of: first.version,
				edits: edit({ was: '1', now: '2', start: 1, end: 2 }),
				changes: 'line 1: 1 → 2',
				renames: []
			})
		).toMatchObject({ written: true });
		expect(readFileSync(file, 'utf8')).toBe('[2]');
	});

	it('gives a large file in parts of one version', async () => {
		const text = Array.from({ length: 20_000 }, () => Math.random()).join('\n');
		const file = folder.write({ 'a.csv': text });
		const files = shown();
		const { view, first } = await files.open(file);
		expect(first.parts).toBeGreaterThan(2);
		let packed = first.chunk;
		for (let part = 1; part < first.parts; part++) {
			const answer = await files.part({ view, part, of: first.version });
			if ('chunk' in answer) packed += answer.chunk;
		}
		expect(gunzipSync(Buffer.from(packed, 'base64')).toString()).toBe(text);
		expect(await files.part({ view, part: 1, of: 'another' })).toEqual({
			refused: 'changed'
		});
	});

	it('keeps the byte-order mark and the line ends', async () => {
		const file = folder.write({ 'a.csv': '\uFEFFa\r\n1\r\n' });
		const files = shown();
		const { view, first } = await files.open(file);
		const edits = edit({ line: 2, was: '1', now: 'é', start: 3, end: 4 });
		files.save({
			view,
			file: 'a.csv',
			of: first.version,
			edits,
			changes: described(edits),
			renames: []
		});
		expect(readFileSync(file, 'utf8')).toBe('\uFEFFa\r\né\r\n');
	});

	it('writes nothing over another version, or that was not allowed', async () => {
		const file = folder.write({ 'a.json': '[1]' });
		const files = shown();
		const { view, first } = await files.open(file);
		const save = {
			view,
			file: 'a.json',
			of: first.version,
			edits: edit({ was: '1', now: '2', start: 1, end: 2 }),
			changes: 'line 1: 1 → 2',
			renames: []
		};
		expect(() => files.save({ ...save, changes: 'line 1: 1 → 3' })).toThrow();
		expect(() => files.save({ ...save, file: 'b.json' })).toThrow();
		const elsewhere = edit({ was: '1', now: '2', start: 0, end: 1 });
		expect(() => files.save({ ...save, edits: elsewhere })).toThrow();
		writeFileSync(file, '[1, 5]');
		expect(files.save(save)).toEqual({ written: false });
		expect(readFileSync(file, 'utf8')).toBe('[1, 5]');
	});

	describe('a renamed column', () => {
		const DATA = 'a,b\n1,2\n';
		const AUI = '{"a": {"mask": true}}';
		/** Shows a file with its aui file, and builds the save that renames `a` in both. */
		async function renaming(aui: string | Buffer = AUI) {
			const file = folder.write({
				'a.csv': DATA,
				'a.aui.json': aui,
				'aui.json': AUI
			});
			const files = shown();
			const { view, first } = await files.open(file);
			const edits = edit({ was: 'a', now: 'cost', start: 0, end: 1 });
			const renames: Save['renames'] = [
				{
					kind: 'column',
					table: [],
					names: [],
					others: false,
					taken: false,
					from: 'a',
					to: 'cost'
				}
			];
			const made = renames.map((r) => ({ ...r, kept: false }));
			const save: Save = {
				view,
				file: 'a.csv',
				of: first.version,
				edits,
				renames,
				changes: describedSave(edits, 'a.aui.json', made)
			};
			const beside = join(folder.dir, 'a.aui.json');
			return { files, file, save, beside };
		}

		it.each([
			['UTF-8', (text: string) => Buffer.from(text)] as const,
			...POWERSHELL
		])('is renamed in its own aui file too, kept in %s', async (_, bytes) => {
			const { files, file, save, beside } = await renaming(bytes(AUI));
			const now = AUI.replace('"a"', '"cost"');
			expect(files.save(save)).toMatchObject({ written: true, auiText: now });
			expect(readFileSync(file, 'utf8')).toBe('cost,b\n1,2\n');
			expect(readFileSync(beside)).toEqual(bytes(now));
			expect(readFileSync(join(folder.dir, 'aui.json'), 'utf8')).toBe(AUI);
		});

		it('is followed in the aui file as it is on disk by now', async () => {
			const { files, save, beside } = await renaming();
			writeFileSync(beside, '{"a": {"mask": true}, "b": {"label": "B"}}');
			expect(files.save(save)).toMatchObject({ written: true });
			expect(readFileSync(beside, 'utf8')).toBe(
				'{"cost": {"mask": true}, "b": {"label": "B"}}'
			);
		});

		it('writes neither file where the aui file no longer takes what was allowed', async () => {
			const { files, file, save, beside } = await renaming();
			writeFileSync(beside, '{}');
			expect(files.save(save)).toEqual({
				written: false,
				aui: { text: '{}' }
			});
			expect(readFileSync(file, 'utf8')).toBe(DATA);
			expect(readFileSync(beside, 'utf8')).toBe('{}');
		});

		it.each(['a.aui.json', 'a.csv'])(
			'writes neither file where %s can’t be written, and names it',
			async (name) => {
				const { files, file, save, beside } = await renaming();
				const path = join(folder.dir, name);
				chmodSync(path, 0o444);
				expect(files.save(save)).toEqual({ written: false, cannot: name });
				chmodSync(path, 0o666);
				expect(readFileSync(file, 'utf8')).toBe(DATA);
				expect(readFileSync(beside, 'utf8')).toBe(AUI);
			}
		);

		it('changes no aui file that is a link out of the folder', async (ctx) => {
			const { files, file, save, beside } = await renaming();
			const out = folder.write({ 'elsewhere/x.json': AUI });
			const inner = folder.write({ 'in/a.csv': DATA });
			try {
				symlinkSync(out, join(folder.dir, 'in/a.aui.json'));
			} catch {
				// Windows makes links for administrators alone.
				ctx.skip();
			}
			const { view } = await files.open(inner);
			expect(files.save({ ...save, view })).toEqual({
				written: false,
				cannot: 'a.aui.json'
			});
			expect(readFileSync(out, 'utf8')).toBe(AUI);
			expect([file, beside].every(existsSync)).toBe(true);
		});
	});

	it('reaches no file by a view that is none', async () => {
		folder.write({ 'a.json': '[1]', 'views/x': 'x' });
		const files = shown();
		for (const view of ['../a.json', 'x', crypto.randomUUID()])
			expect(await files.part({ view, part: 0 })).toEqual({
				refused: 'closed'
			});
	});

	describe('a file the document names', () => {
		/** Writes a repository with a document in `docs`, and shows it. */
		async function shownDocs() {
			const [file] = [
				folder.write({
					'repo/docs/guide.md': '![](../media/a.png)',
					'repo/media/a.png': 'image',
					'repo/docs/orders.csv': 'a\n1\n',
					'repo/docs/orders.aui.json': '{}',
					'repo/.git/config': 'token',
					'secret.txt': 'secret'
				})
			];
			const files = shown();
			return { files, ...(await files.open(file)) };
		}
		const textOf = (part: FilePart) =>
			'refused' in part
				? part.refused
				: gunzipSync(Buffer.from(part.chunk, 'base64')).toString();

		it('shows from anywhere in its repository, and nothing out of it', async () => {
			const { files, view } = await shownDocs();
			const read = async (file: string) =>
				textOf(await files.filePart({ view, file, part: 0 }));
			expect(await read('../media/a.png')).toBe('image');
			expect(await read('/media/a.png')).toBe('image');
			expect(await read('orders.csv')).toBe('a\n1\n');
			for (const file of [
				'../../secret.txt',
				'../.git/config',
				join(folder.dir, 'secret.txt'),
				'https://example.com/a.png',
				'../media',
				'../.GIT/config',
				'none.png'
			])
				expect(await read(file), file).toBe('missing');
		});

		it('is found in another letter case, on every disk', async () => {
			const { files, view } = await shownDocs();
			const read = async (file: string) =>
				textOf(await files.filePart({ view, file, part: 0 }));
			expect(await read('../Media/A.png')).toBe('image');
			expect(await read('Orders.csv')).toBe('a\n1\n');
			expect(await files.openLink(view, 'Orders.csv')).toMatchObject({
				first: { name: 'orders.csv' }
			});
		});

		it('is several where a link is in the letter case of none', async (ctx) => {
			const file = folder.write({ 'a.md': '', 'B.csv': 'a\n1\n', 'b.CSV': '' });
			// This disk doesn't tell case apart: one file is there.
			if (readdirSync(folder.dir).length < 3) ctx.skip();
			const files = shown();
			const { view } = await files.open(file);
			expect(await files.openLink(view, 'b.csv')).toEqual({
				several: ['B.csv', 'b.CSV']
			});
		});

		it('shows from its own folder alone where there is no repository', async () => {
			const file = folder.write({
				'docs/a.md': '',
				'docs/in/b.png': 'in',
				'c.png': 'out'
			});
			const files = shown();
			const { view } = await files.open(file);
			const read = async (file: string) =>
				textOf(await files.filePart({ view, file, part: 0 }));
			expect(await read('in/b.png')).toBe('in');
			expect(await read('../c.png')).toBe('missing');
		});

		it('opens from a link, in a view of its own that can be saved', async () => {
			const { files, view } = await shownDocs();
			const linked = await files.openLink(view, 'orders.csv?raw=1#top', true);
			if (!('view' in linked)) throw new Error('opened nothing');
			const { first } = linked;
			expect(linked.view).not.toBe(view);
			expect(first).toMatchObject({ name: 'orders.csv', parts: 1 });
			expect(
				files.save({
					view: linked.view,
					file: 'orders.csv',
					of: first.version,
					edits: edit({ line: 2, was: '1', now: '2', start: 2, end: 3 }),
					changes: 'line 2: 1 → 2',
					renames: []
				})
			).toMatchObject({ written: true });
		});

		it('opens from a link in its repository alone, and says why not', async () => {
			const { files, view } = await shownDocs();
			folder.write({ 'repo/a.zip': '' });
			for (const [href, why] of [
				['../../secret.txt', 'outside'],
				['../.git/config', 'missing'],
				['../.GIT/config', 'missing'],
				['none.md', 'missing'],
				['https://example.com/a.md', 'missing'],
				['../media', 'folder'],
				['/', 'folder'],
				['../a.zip', 'notShown']
			])
				expect(await files.openLink(view, href), href).toEqual({ [why]: true });
			expect(await files.openLink('none', 'orders.csv')).toEqual({
				refused: 'closed'
			});
		});

		it('comes with what says how it shows, asked for with others', async () => {
			const { files, view } = await shownDocs();
			const { files: found } = await files.filesNamed(view, [
				'orders.csv',
				'none.png'
			]);
			expect(
				Object.fromEntries(
					Object.entries(found).map(([k, v]) => [k, textOf(v)])
				)
			).toEqual({
				'orders.csv': 'a\n1\n',
				'none.png': 'missing',
				'orders.aui.json': '{}',
				'orders.css': 'missing',
				'orders.schema.json': 'missing',
				'aui.json': 'missing'
			});
		});
	});

	it('changes only UTF-8 text', async () => {
		const [latin, binary] = [
			folder.write({ 'latin.csv': new Uint8Array([0x61, 0x0a, 0xe9]) }),
			folder.write({ 'b.bin': new Uint8Array([1, 0, 2]) })
		];
		for (const file of [latin, binary])
			expect((await shown().open(file)).first.writes).toBe(false);
	});

	it('says what it can’t show', async () => {
		await expect(shown().open(join(folder.dir, 'no.json'))).rejects.toThrow(
			/There is no file/
		);
		await expect(shown().open(folder.dir)).rejects.toThrow(/There is no file/);
	});

	it('forgets views after a month', async () => {
		const file = folder.write({ 'a.json': '[1]' });
		const { view } = await shown().open(file);
		const path = join(folder.dir, 'views', view);
		const old = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
		utimesSync(path, old, old);
		await shown().open(file);
		expect(existsSync(path)).toBe(false);
	});
});

it('keeps the views in the user’s cache folder', () => {
	expect(viewsFolder({ LOCALAPPDATA: 'L' }, 'win32')).toBe(
		join('L', 'arbitrary-ui', 'chat-views')
	);
	expect(viewsFolder({ XDG_CACHE_HOME: 'X' }, 'linux')).toBe(
		join('X', 'arbitrary-ui', 'chat-views')
	);
	expect(viewsFolder({}, 'darwin')).toContain('Caches');
});
