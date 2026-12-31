import { EDITING_KEY } from '@arbitrary-ui/viewer/render/edit-mode.svelte.ts';
import { rightClick } from '@arbitrary-ui/viewer/render/table-testing';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { EditorView } from '@codemirror/view';
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { writeFile } from '#web/workspace/opfs-testing.ts';
import { KEPT_WRITTEN } from './kept-text';
import {
	NOTHING_KEPT,
	openApp,
	pasteText,
	refreshApp,
	rememberFolder
} from './page-testing';

/*
 * Columns renamed in the app's preview: their options follow in the aui file with the save of the data.
 */

const MASK = { mask: 'redact' };
const PEOPLE = 'email,n\nann@example.com,1\nbob@example.com,2\n';
const EDITING = { ...NOTHING_KEPT, [EDITING_KEY]: 'on' };
const LAYOUT = { layout: 'side', panes: 'editor,preview' };

const folder = async () =>
	(await navigator.storage.getDirectory()).getDirectoryHandle('page-spec');
const held = async (name: string) =>
	(await (await (await folder()).getFileHandle(name)).getFile()).text();
const heldAui = async (name = 'people.aui.json') =>
	JSON.parse(await held(name)) as unknown;

/** Opens `name` from its folder with `aui` beside it, Edit on. */
async function openWith(aui: object, text = PEOPLE, name = 'people.csv') {
	await rememberFolder({
		[name]: text,
		[name.replace(/\.\w+$/, '.aui.json')]: JSON.stringify(aui)
	});
	await openApp({ folder: 'page-spec', file: name, ...LAYOUT }, EDITING);
}

/** Finds the first cell of the `nth` column with the key `key`. */
const cell = (key: string, nth = 0) =>
	[...document.querySelectorAll<HTMLElement>('.au-table')]
		.flatMap((table) => [
			...[
				...table.querySelectorAll<HTMLElement>(
					`tbody .au-td[data-key="${key}"]`
				)
			].slice(0, 1)
		])
		.at(nth);

/** Renames a column of the `nth` table that has it, as the reader does. */
async function rename(from: string, to: string, nth = 0) {
	await expect.poll(() => cell(from, nth)).toBeTruthy();
	await rightClick(cell(from, nth)!);
	await page
		.getByRole('menuitemradio', { name: t('table.renameColumn') })
		.click();
	const field = page.getByRole('textbox', { name: t('formula.nameLabel') });
	await expect.element(field).toHaveFocus();
	await userEvent.fill(field, to);
	await userEvent.keyboard('{Enter}');
	await expect.poll(() => cell(to)).toBeTruthy();
}

/** Finds the editor whose text holds `part`. */
const editorOf = (part: string) =>
	[...document.querySelectorAll<HTMLElement>('.cm-editor')]
		.map((e) => EditorView.findFromDOM(e)!)
		.find((v) => v.state.doc.toString().includes(part))!;

/** Reads the options' tab. */
const tabAui = () =>
	JSON.parse(editorOf('"mask"').state.doc.toString()) as unknown;

/** Types `to` over the first heading, `from`, in the data editor, which shows a change of the preview a moment later. */
async function retype(from: string, to: string) {
	const data = editorOf('ann@');
	await expect.poll(() => data.state.doc.line(1).text).toBe(`${from},n`);
	data.dispatch({ changes: { from: 0, to: from.length, insert: to } });
}

const masked = (key: string, nth = 0) => {
	const at = cell(key, nth);
	return !!at && !at.textContent.includes('@');
};
const save = () => userEvent.keyboard('{Control>}s{/Control}');
/** Waits past the pause after which the tabs beside the data are written. */
const pause = () => new Promise((r) => setTimeout(r, 400));

describe('a column renamed in a file on disk', () => {
	it('takes its options along with the save of the data, not before', async () => {
		await openWith({ email: MASK });
		await rename('email', 'mail');
		await expect.poll(() => masked('mail')).toBe(true);
		await pause();
		expect(masked('mail')).toBe(true);
		expect(await heldAui()).toEqual({ email: MASK });
		// The tab holds the file as it is.
		await expect.poll(tabAui).toEqual({ email: MASK });
		await save();
		await expect.poll(() => heldAui()).toEqual({ mail: MASK });
		expect(await held('people.csv')).toBe(PEOPLE.replace('email', 'mail'));
		expect(masked('mail')).toBe(true);
		await expect.poll(tabAui).toEqual({ mail: MASK });
	});

	it('leaves the aui file alone where the change is dropped for another document', async () => {
		await openWith({ email: MASK });
		await rename('email', 'mail');
		await pause();
		pasteText('[{"city":"Brno"}]');
		await page
			.getByRole('dialog')
			.getByRole('button', { name: t('app.saveFirstNot'), exact: true })
			.click();
		await expect.element(page.getByText('Brno').last()).toBeVisible();
		await pause();
		expect(await held('people.csv')).toBe(PEOPLE);
		expect(await heldAui()).toEqual({ email: MASK });
	});

	it('is saved with its options where the question on leaving is answered so', async () => {
		await openWith({ email: MASK });
		await rename('email', 'mail');
		pasteText('[{"city":"Brno"}]');
		await page
			.getByRole('dialog')
			.getByRole('button', { name: t('common.save'), exact: true })
			.click();
		await expect.element(page.getByText('Brno').last()).toBeVisible();
		await expect.poll(() => heldAui()).toEqual({ mail: MASK });
		expect(await held('people.csv')).toBe(PEOPLE.replace('email', 'mail'));
	});

	it('is undone and made again in the data editor, before the save and past it', async () => {
		await openWith({ email: MASK });
		await rename('email', 'mail');
		await retype('mail', 'email');
		await expect.poll(() => masked('email')).toBe(true);
		await retype('email', 'mail');
		await expect.poll(() => masked('mail')).toBe(true);
		await save();
		await expect.poll(() => heldAui()).toEqual({ mail: MASK });
		await retype('mail', 'email');
		await expect.poll(() => masked('email')).toBe(true);
		await pause();
		expect(await heldAui()).toEqual({ mail: MASK });
		await save();
		await expect.poll(() => heldAui()).toEqual({ email: MASK });
	});

	it.each<[string, [string, string][], object]>([
		[
			'the name of another one before',
			[
				['email', 'mail'],
				['n', 'email']
			],
			{ mail: MASK, email: { label: 'N' } }
		],
		[
			'each other’s names, by a third',
			[
				['email', 'x'],
				['n', 'email'],
				['x', 'n']
			],
			{ n: MASK, email: { label: 'N' } }
		]
	])('goes with others given %s', async (_, renames, after) => {
		await openWith({ email: MASK, n: { label: 'N' } });
		for (const [from, to] of renames) await rename(from, to);
		await expect.poll(() => masked(renames.at(-1)![1])).toBe(true);
		await save();
		await expect.poll(() => heldAui()).toEqual(after);
	});

	it.each([['seller'], ['buyer']])(
		'keeps the mask in both tables of a page, the second given the name %s',
		async (second) => {
			const table = '| email | n |\n| --- | --- |\n| ann@example.com | 1 |\n';
			await openWith(
				{ email: MASK },
				`# A\n\n${table}\n# B\n\n${table}`,
				'a.md'
			);
			await rename('email', 'buyer');
			await rename('email', second);
			const last = () => masked(second, second === 'buyer' ? 1 : 0);
			await expect.poll(() => masked('buyer') && last()).toBe(true);
			await save();
			await expect.poll(() => heldAui('a.aui.json')).toHaveProperty('buyer');
			expect(masked('buyer') && last()).toBe(true);
		}
	);

	it('keeps its options where a column is added after, and leaves the aui file alone', async () => {
		await openWith({ email: MASK });
		await rename('email', 'mail');
		await save();
		await expect.poll(() => heldAui()).toEqual({ mail: MASK });
		const data = editorOf('ann@');
		data.dispatch({
			changes: {
				from: 0,
				to: data.state.doc.length,
				insert: 'mail,n,more\nann@example.com,1,x\nbob@example.com,2,y\n'
			}
		});
		await expect.poll(() => cell('more')).toBeTruthy();
		expect(masked('mail')).toBe(true);
		await save();
		await expect.poll(() => held('people.csv')).toContain('more');
		await pause();
		expect(await heldAui()).toEqual({ mail: MASK });
	});

	it('keeps what is typed in its options meanwhile', async () => {
		await openWith({ email: MASK });
		await rename('email', 'mail');
		const tab = editorOf('"mask"');
		tab.dispatch({ changes: { from: 1, insert: '"n":{"label":"Count"},' } });
		await expect
			.poll(() => heldAui())
			.toEqual({ n: { label: 'Count' }, email: MASK });
		expect(masked('mail')).toBe(true);
		await save();
		await expect
			.poll(() => heldAui())
			.toEqual({ n: { label: 'Count' }, mail: MASK });
	});

	it('has the options under both names where the view is saved meanwhile', async () => {
		await openWith({ email: MASK });
		await rename('email', 'mail');
		[...document.querySelectorAll('.au-table thead th')]
			.find((th) => th.textContent.trim().startsWith('N'))!
			.querySelector('button')!
			.click();
		await page
			.getByRole('button', { name: t('app.saveViewUnsaved'), exact: true })
			.click();
		await expect
			.poll(() => heldAui())
			.toMatchObject({ email: MASK, mail: MASK });
		await save();
		await expect
			.poll(() => held('people.csv'))
			.toBe(PEOPLE.replace('email', 'mail'));
		expect(await heldAui()).toMatchObject({ mail: MASK });
		expect(masked('mail')).toBe(true);
	});
});

it('a column of a pasted text takes its options along at once, back with an undo, and over a reload', async () => {
	await openApp(LAYOUT, EDITING);
	pasteText(PEOPLE);
	await expect.poll(() => cell('email')).toBeTruthy();
	// The editors' key: pasting shows the preview beside Files.
	await userEvent.keyboard('{Alt>}2{/Alt}');
	// The aui file's tab comes after the data's.
	const tab = document.querySelectorAll<HTMLElement>('.cm-editor')[1];
	const options = JSON.stringify({ email: MASK });
	EditorView.findFromDOM(tab)!.dispatch({
		changes: { from: 0, insert: options }
	});
	await expect.poll(() => masked('email')).toBe(true);
	await rename('email', 'mail');
	await expect.poll(() => masked('mail')).toBe(true);
	await expect.poll(tabAui).toEqual({ mail: MASK });
	await retype('mail', 'email');
	await expect.poll(() => masked('email')).toBe(true);
	await rename('email', 'post');
	// No wait: both texts are kept as the column is renamed.
	await refreshApp(1400);
	await expect.poll(() => cell('post')).toBeTruthy();
	expect(masked('post')).toBe(true);
	const { written } = JSON.parse(localStorage.getItem(KEPT_WRITTEN)!) as {
		written: { aui: string };
	};
	expect(JSON.parse(written.aui)).toEqual({ post: MASK });
});

it('another program changing the file: its text is taken, and the options stay with it', async () => {
	await openWith({ email: MASK });
	await rename('email', 'mail');
	await writeFile(
		await folder(),
		'people.csv',
		'email,k\ncat@example.com,22\ndan@example.com,33\n'
	);
	await page
		.getByRole('button', { name: t('app.loadFromDisk'), exact: true })
		.click();
	await expect.poll(() => cell('k')).toBeTruthy();
	expect(masked('email')).toBe(true);
	await pause();
	expect(await heldAui()).toEqual({ email: MASK });
});
