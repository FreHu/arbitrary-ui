import { describe, expect, it } from 'vitest';
import { unusedFolderMaskNotes } from './folder-masks';

const enc = new TextEncoder();
/** Says which masks of `aui` hide nothing in the folder of `files`, with the first one open, and which files it read. */
async function notes(aui: object, files: Record<string, string>) {
	const read = new Set<string>();
	const all: Record<string, string> = {
		...files,
		'aui.json': JSON.stringify(aui)
	};
	const said = await unusedFolderMaskNotes(
		{ path: 'aui.json', text: all['aui.json'] },
		Object.keys(all),
		(path) => {
			if (all[path] === undefined) return Promise.resolve(undefined);
			read.add(path);
			return Promise.resolve(enc.encode(all[path]));
		},
		Object.keys(files)[0]
	);
	return { said, read };
}
const mask = { mask: 'redact' };
const PEOPLE = '[{"name":"Ann","email":"a@x.cz"}]';

describe('masks of a folder’s aui.json', () => {
	it('that no file there has a field for are named, with how many were checked', async () => {
		const { said } = await notes(
			{ emial: mask, email: mask, phone: mask },
			{ 'people.json': PEOPLE, 'phones.csv': 'id,phone\n1,123\n' }
		);
		expect(said).toEqual([
			'aui.json: the mask on “emial” hides nothing: none of the 2 files checked has anything of that name or place.'
		]);
	});

	it('that all hide something in the document open have no other file read', async () => {
		const { said, read } = await notes(
			{ email: mask },
			{ 'people.json': PEOPLE, 'big.json': '[]' }
		);
		expect(said).toEqual([]);
		expect(read.has('big.json')).toBe(false);
	});

	it('of an entry are looked for in the files it is for', async () => {
		const { said } = await notes(
			{ $: { files: [{ $: { match: 'o*.json' }, email: mask, total: mask }] } },
			{ 'people.json': PEOPLE, 'orders.json': '[{"total":1}]' }
		);
		expect(said).toEqual([
			'aui.json: the mask on “email” hides nothing: the one file checked has nothing of that name or place.'
		]);
	});

	it('are looked for in a page’s embeds: one it embeds from the folder leaves no doubt', async () => {
		const page = '[People](people.json "embed")\n';
		const { said } = await notes(
			{ email: mask, emial: mask },
			{ 'page.md': page, 'people.json': PEOPLE }
		);
		expect(said).toEqual([expect.stringContaining('“emial”')]);
	});

	it('are looked for in an embed however its path is written', async () => {
		const { said } = await notes(
			{ '$.blocks.p[].email': mask, '$.blocks.p[].phone': mask },
			{ 'page.md': '[P](d//p.json "embed")', 'd/p.json': PEOPLE }
		);
		expect(said).toEqual([expect.stringContaining('phone')]);
	});

	it('say nothing where no file reads', async () => {
		expect((await notes({ email: mask }, { 'a.json': '{' })).said).toEqual([]);
	});
});
