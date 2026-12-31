// Covers: a column renamed while its data file is unsaved: the aui file follows with the save, or not at all
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import type { FrameLocator, Page } from 'playwright';
import {
	clickOpenPreview,
	closeAllEditors,
	fileHolds,
	jsonOnceHolding,
	openFile,
	openWithArbitraryUi,
	preview,
	previewShows,
	renameColumn,
	runCommand,
	saveView,
	session,
	setEdit
} from './harness.ts';

const DATA = 'email,n\nann@x.com,1\nbob@x.com,2\n';
const RENAMED = DATA.replace('email', 'mail');
const AUI = '{\n\t"email": { "mask": "redact", "label": "Contact" }\n}\n';
const FOLLOWED = AUI.replace('"email"', '"mail"');

const REPORT = `# One\n\n\`\`\`csv\n${DATA}\`\`\`\n\n# Two\n\n\`\`\`csv\n${DATA}\`\`\`\n`;

const files = (...names: string[]) =>
	Object.fromEntries(
		names.flatMap((n) => [
			[`${n}.csv`, DATA],
			[`${n}.aui.json`, AUI]
		])
	);

describe('a column renamed in an unsaved data file', () => {
	const vs = session('rename', {
		files: {
			...files('drop', 'keep', 'back', 'beside', 'twice', 'view'),
			'report.md': REPORT,
			'report.aui.json': AUI,
			'people.csv': 'name,first\nAnn Lee,Ann\nBo Ray,Bo\n',
			'people.aui.json':
				'{"name": {"mask": "redact", "label": "Whole"}, "first": {"label": "Given"}}'
		}
	});
	/** Finds the unsaved tab of `name`. */
	const unsaved = (page: Page, name: string) =>
		page.locator('.tab.dirty', { hasText: name });

	const shownText = (view: FrameLocator) => view.locator('body').innerText();

	/** Opens `name` in a tab of its own, and renames email to mail there. */
	async function renamed(page: Page, name: string): Promise<FrameLocator> {
		await openWithArbitraryUi(page, name);
		const view = preview(page);
		await previewShows(view, 'Contact');
		await setEdit(view);
		await renameColumn(view, 'Contact', 'mail');
		await unsaved(page, name).waitFor();
		// Its options show under the new name: the label, and the mask.
		await view.locator('.au-td[data-key="mail"]').first().waitFor();
		await previewShows(view, 'Contact');
		assert.ok(!(await shownText(view)).includes('ann@x.com'));
		return view;
	}
	const on = (folder: string, name: string) => ({
		data: join(folder, `${name}.csv`),
		aui: join(folder, `${name}.aui.json`)
	});

	test('closed with Don’t Save, neither file has the new name', () =>
		vs.run('rename-dropped', async ({ page, folder, step }) => {
			const { data, aui } = on(folder, 'drop');
			await step('rename email in a tab of its own: the aui file waits');
			await renamed(page, 'drop.csv');
			await page.waitForTimeout(500);
			assert.equal(readFileSync(aui, 'utf8'), AUI);

			await step('close the tab with Don’t Save');
			await closeAllEditors(page);
			await page
				.locator('.monaco-dialog-box')
				.getByRole('button', { name: "Don't Save" })
				.click();
			await unsaved(page, 'drop.csv').waitFor({ state: 'detached' });
			await page.waitForTimeout(500);
			assert.equal(readFileSync(data, 'utf8'), DATA);
			assert.equal(readFileSync(aui, 'utf8'), AUI);

			await step('opened again, the column is masked');
			await openWithArbitraryUi(page, 'drop.csv');
			await previewShows(preview(page), 'Contact');
			assert.ok(!(await shownText(preview(page))).includes('ann@x.com'));
		}));

	test('saved, both files have the new name', () =>
		vs.run('rename-saved', async ({ page, folder, step }) => {
			const { data, aui } = on(folder, 'keep');
			await step('rename email, Ctrl+S');
			const view = await renamed(page, 'keep.csv');
			await page.keyboard.press('Control+s');
			await fileHolds(data, RENAMED);
			await fileHolds(aui, FOLLOWED);
			await previewShows(view, 'Contact');
		}));

	test('undone past the save and saved again, both files go back; made again, both follow', () =>
		vs.run('rename-undone', async ({ page, folder, step }) => {
			const { data, aui } = on(folder, 'back');
			await step('rename email and save');
			const view = await renamed(page, 'back.csv');
			await page.keyboard.press('Control+s');
			await fileHolds(aui, FOLLOWED);

			await step('Ctrl+Z: masked as it was, the aui file as saved');
			await page.keyboard.press('Control+z');
			await view.locator('.au-td[data-key="email"]').first().waitFor();
			await previewShows(view, 'Contact');
			assert.ok(!(await shownText(view)).includes('ann@x.com'));
			assert.equal(readFileSync(aui, 'utf8'), FOLLOWED);

			await step('saved: both files have the old name');
			await page.keyboard.press('Control+s');
			await fileHolds(data, DATA);
			await fileHolds(aui, AUI);

			await step('Ctrl+Y and saved: the new one again');
			await page.keyboard.press('Control+y');
			await view.locator('.au-td[data-key="mail"]').first().waitFor();
			await page.keyboard.press('Control+s');
			await fileHolds(data, RENAMED);
			await fileHolds(aui, FOLLOWED);
		}));

	test('beside an editor with unsaved changes, it waits for the editor: reverted, saved by Save All', () =>
		vs.run('rename-beside', async ({ page, folder, step, replaceText }) => {
			const { data, aui } = on(folder, 'beside');
			const more = `${DATA}cy@x.com,3\n`;
			await step('type a row into the editor, and rename email beside it');
			await openFile(page, 'beside.csv');
			await clickOpenPreview(page);
			const view = preview(page);
			await previewShows(view, 'Contact');
			const tab = page.locator('.tab', { hasText: 'beside.csv' }).first();
			const typeRow = async () => {
				await tab.click();
				await replaceText(more);
				await view.locator('.au-td[data-key="email"]').nth(2).waitFor();
			};
			const rename = async () => {
				await renameColumn(view, 'Contact', 'mail');
				await view.locator('.au-td[data-key="mail"]').nth(2).waitFor();
				await previewShows(view, 'Contact');
				assert.ok(!(await shownText(view)).includes('ann@x.com'));
			};
			await typeRow();
			await setEdit(view);
			await rename();
			assert.equal(readFileSync(aui, 'utf8'), AUI);

			await step('Revert File: neither file changed, the column masked');
			await tab.click();
			await runCommand(page, 'File: Revert File');
			await view.locator('.au-td[data-key="email"]').first().waitFor();
			await previewShows(view, 'Contact');
			assert.equal(readFileSync(data, 'utf8'), DATA);
			assert.equal(readFileSync(aui, 'utf8'), AUI);

			await step('again, then typed on in the editor, and Save All');
			await typeRow();
			await rename();
			await tab.click();
			await replaceText(`${more.replace('email', 'mail')}di@x.com,4\n`);
			await runCommand(page, 'File: Save All');
			await fileHolds(aui, FOLLOWED);
			await previewShows(view, 'Contact');
			assert.ok(!(await shownText(view)).includes('di@x.com'));
		}));

	test('renamed twice before the save, the aui file gets the last name', () =>
		vs.run('rename-twice', async ({ page, folder, step }) => {
			const { data, aui } = on(folder, 'twice');
			await step('rename email to mail, then to post, and save');
			const view = await renamed(page, 'twice.csv');
			await renameColumn(view, 'Contact', 'post');
			await view.locator('.au-td[data-key="post"]').first().waitFor();
			await previewShows(view, 'Contact');
			await page.keyboard.press('Control+s');
			await fileHolds(data, DATA.replace('email', 'post'));
			await fileHolds(aui, AUI.replace('"email"', '"post"'));
		}));

	test('a view saved meanwhile leaves the options under both names', () =>
		vs.run('rename-view', async ({ page, folder, step }) => {
			const { data, aui } = on(folder, 'view');
			await step('rename email, sort by N, Save view');
			const view = await renamed(page, 'view.csv');
			await view.getByRole('button', { name: 'N', exact: true }).click();
			await saveView(view);
			const options = { mask: 'redact', label: 'Contact' };
			assert.deepEqual(await jsonOnceHolding(aui, '"sort"'), {
				$: { sort: [{ by: 'n', dir: 'asc' }] },
				email: options,
				mail: options
			});
			assert.equal(readFileSync(data, 'utf8'), DATA);

			await step('File: Revert File: the column is masked still');
			await runCommand(page, 'File: Revert File');
			await view.locator('.au-td[data-key="email"]').first().waitFor();
			await previewShows(view, 'Contact');
			assert.ok(!(await shownText(view)).includes('ann@x.com'));
		}));

	test('two tables of a report, and two columns that pass a name on, each keep their options', () =>
		vs.run('rename-several', async ({ page, folder, step }) => {
			const report = join(folder, 'report.md');
			await step('rename email in both tables of report.md, and save once');
			await openWithArbitraryUi(page, 'report.md');
			const view = preview(page);
			await previewShows(view, 'Contact');
			await setEdit(view);
			for (const name of ['buyer', 'seller']) {
				await renameColumn(view, 'Contact', name, name === 'seller' ? 1 : 0);
				await view.locator(`.au-td[data-key="${name}"]`).first().waitFor();
				await previewShows(view, 'Contact');
				assert.ok(!(await shownText(view)).includes('@x.com'));
			}
			await page.keyboard.press('Control+s');
			await fileHolds(
				report,
				REPORT.replace('email', 'buyer').replace('email', 'seller')
			);
			const options = { mask: 'redact', label: 'Contact' };
			assert.deepEqual(
				await jsonOnceHolding(join(folder, 'report.aui.json'), '"seller"'),
				{ seller: options, buyer: options }
			);

			await step('name to full_name, first to name, saved once');
			await openWithArbitraryUi(page, 'people.csv');
			const people = preview(page);
			await previewShows(people, 'Whole');
			await renameColumn(people, 'Whole', 'full_name');
			await people.locator('.au-td[data-key="full_name"]').first().waitFor();
			await renameColumn(people, 'Given', 'name');
			await people.locator('.au-td[data-key="name"]').first().waitFor();
			await previewShows(people, 'Given');
			await page.keyboard.press('Control+s');
			assert.deepEqual(
				await jsonOnceHolding(join(folder, 'people.aui.json'), '"full_name"'),
				{
					full_name: { mask: 'redact', label: 'Whole' },
					name: { label: 'Given' }
				}
			);
		}));
});
