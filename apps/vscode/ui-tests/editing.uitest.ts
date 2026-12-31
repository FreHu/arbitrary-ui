// Covers: how a change reaches the file: saving, undo, unsaved tabs, views saved to the aui file
// Editing the data and its options: what the reader sets in the preview's tables saved into the options
// file beside the data; the preview following saves, unsaved editors and the aui file's own
// checking.
import assert from 'node:assert/strict';
import {
	appendFileSync,
	existsSync,
	readFileSync,
	writeFileSync
} from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import type { Page } from 'playwright';
import {
	answerSaveDialog,
	clickOpenPreview,
	fileHolds,
	headings,
	jsonOnceHolding,
	openFile,
	openWithArbitraryUi,
	preview,
	previewShows,
	renameColumn,
	runCommand,
	saveView,
	session,
	unsavedViewButton,
	setEdit
} from './harness.ts';

const json = (value: unknown) => JSON.stringify(value, null, 2);

const STOCK = 'sku,price,note\r\nA-1,10.50,"big, red"\r\nB-2,20.00,\r\n';

/** Holds a table whose lines end in two ways: VS Code holds it with one of them. */
const MIXED = 'id,a,b\n1,5,5\n2,5,5\r\n3,5,5\r\n4,5,5\r\n';

const RUNS = '{"id":1,"city":"Oslo"}\n\n{"id": 2, "city": "Brno"}\n{"id":3}\n';

const COUNT =
	'# Count\n\nCount every shelf **today**.\n\n- [ ] Shelf 1\n- [ ] Shelf 2\n';

const TABLE =
	'# Left\n\nCounted today.\n\n| Sku | Qty | Note |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n';

const PRICES_AUI = `{
	"$": { "sort": [{ "by": "price", "dir": "desc" }], "compute": { "total": "price * qty" } },
	"price": { "label": "Unit price" }
}
`;

describe('editing the data and its options', () => {
	const vs = session('editing', {
		// VS Code guesses a new editor's language a moment after text is pasted: JSON pasted as
		// plain text turns JSON, the preview reads it again under another name, and a sort set
		// before that is dropped. The tests pick the language where it matters.
		settings: { 'workbench.editor.languageDetection': false },
		files: {
			'people.json': JSON.stringify([
				{ name: 'Cleo', age: 41 },
				{ name: 'Ann', age: 29 },
				{ name: 'Bob', age: 35 }
			]),
			'team.json': json([
				{ name: 'Ann Berg', city: 'Vienna' },
				{ name: 'Jan Svoboda', city: 'Brno' }
			]),
			'crew.json': '[{"name":"Ann"}]',
			'stock.csv': STOCK,
			'goods.csv': STOCK,
			'runs.ndjson': RUNS,
			'double.csv': STOCK,
			'mixed.csv': MIXED,
			'prices.csv': 'sku,price,qty\nA-1,10,2\nB-2,20,1\n',
			'prices.aui.json': PRICES_AUI,
			'crew.aui.json': '{}',
			'sales.csv': 'sku,price,qty\nA-1,10,2\nB-2,20,1\n',
			'sales.aui.json': json({ price: { label: 'Unit price' } }),
			'review.md':
				'# Review\n\n| Key | Current | Proposed |\n|---|---|---|\n| `app.a` | one | two |\n| `app.b` | three | four |\n',
			'count.md': COUNT,
			'embed.md': COUNT,
			'table.md': TABLE,
			'notes.md': COUNT,
			'typed.csv': STOCK,
			'todo.md': COUNT.replaceAll('\n', '\r\n')
		}
	});

	test('a todo list is added to, nested, moved, ticked and cleared by its keys, not VS Code’s', () =>
		vs.run('edit-list', async ({ page, folder, step, copy }) => {
			await step('open todo.md, with Windows line ends, and its preview');
			await openFile(page, 'todo.md');
			await runCommand(page, 'Open Arbitrary UI to the Side');
			const view = preview(page);
			await previewShows(view, 'Count every shelf');
			await setEdit(view);
			const file = join(folder, 'todo.md');
			const field = view.getByRole('textbox', {
				name: 'Markdown of this part'
			});
			/** Gives the file with these items for a list. */
			const held = (...items: string[]) =>
				['# Count', '', 'Count every shelf **today**.', '', ...items, ''].join(
					'\r\n'
				);

			await step('Add item opens the list; Tab nests what is typed');
			await view.getByRole('button', { name: 'Add item' }).click();
			await field.waitFor();
			await page.keyboard.type('Left half');
			await page.keyboard.press('Tab');
			await page.keyboard.press('Enter');
			await page.keyboard.type('Right half');

			await step(
				'Ctrl+Shift+9 ticks it, Alt+Up moves it: VS Code takes neither'
			);
			await page.keyboard.press('Control+Shift+9');
			await page.keyboard.press('Alt+ArrowUp');
			await page.keyboard.press('Escape');
			await fileHolds(
				file,
				held(
					'- [ ] Shelf 1',
					'- [ ] Shelf 2',
					'  - [x] Right half',
					'  - [ ] Left half'
				)
			);

			await step('the list has the keyboard: Enter opens it at its end');
			// Once the preview shows what was written: until then the list on show is the one before.
			await view
				.locator('.au-prose-editable:focus', {
					hasText: /Right half[^]*Left half/
				})
				.waitFor();
			await page.keyboard.press('Enter');
			await field.waitFor();
			await page.keyboard.press('Shift+Tab');
			await page.keyboard.press('Control+Enter');
			await fileHolds(
				file,
				held(
					'- [ ] Shelf 1',
					'- [ ] Shelf 2',
					'  - [x] Right half',
					'- [ ] Left half'
				)
			);

			await step('Delete done items, and Ctrl+Z brings them back');
			// Shown first: a click on the list as it was before writes that one back.
			await view
				.locator('li:not(li li)', { hasText: /^\s*Left half\s*$/ })
				.waitFor();
			const cleared = held('- [ ] Shelf 1', '- [ ] Shelf 2', '- [ ] Left half');
			await view.getByRole('button', { name: 'Delete done items' }).click();
			await fileHolds(file, cleared);
			const done = view.locator('li li', { hasText: 'Right half' });
			await done.waitFor({ state: 'detached' });
			await page.keyboard.press('Control+z');
			await fileHolds(
				file,
				held(
					'- [ ] Shelf 1',
					'- [ ] Shelf 2',
					'  - [x] Right half',
					'- [ ] Left half'
				)
			);

			await step('Ctrl+Shift+V pastes lines as they are, not as items');
			await done.waitFor();
			await view.getByRole('button', { name: 'Add item' }).click();
			await field.waitFor();
			await copy('Alpha\nBeta');
			await page.keyboard.press('Control+Shift+V');
			await view.getByText('Beta').waitFor();
			await page.keyboard.press('Control+Enter');
			await fileHolds(
				file,
				held(
					'- [ ] Shelf 1',
					'- [ ] Shelf 2',
					'  - [x] Right half',
					'- [ ] Left half',
					'- [ ] Alpha',
					'Beta'
				)
			);
		}));

	test('a paragraph and a task changed in the preview are written into the markdown file at once', () =>
		vs.run('edit-prose', async ({ page, folder, step }) => {
			await step('open count.md and its preview, editing on');
			await openFile(page, 'count.md');
			// Markdown's editor title has VS Code's own preview button, not this one.
			await runCommand(page, 'Open Arbitrary UI to the Side');
			const view = preview(page);
			await previewShows(view, 'Count every shelf');
			await setEdit(view);
			const file = join(folder, 'count.md');

			await step('click the paragraph: its markdown opens in its place');
			await view.locator('p', { hasText: 'Count every shelf' }).click();
			const field = view.getByRole('textbox', {
				name: 'Markdown of this part'
			});
			assert.equal(
				(await field.innerText()).trimEnd(),
				'Count every shelf **today**.'
			);

			await step(
				'Ctrl+I and Ctrl+B on the first word: the field takes them, not VS Code'
			);
			await field.fill('Count every shelf before noon.');
			await field.press('Control+Home');
			await field.press('Control+i');
			await field.press('Control+b');
			// One Ctrl+Z takes one step back: VS Code doesn't undo in the webview a second time.
			await field.press('Control+z');
			assert.equal(
				(await field.innerText()).trimEnd(),
				'*Count* every shelf before noon.'
			);
			await field.press('Control+b');

			await step(
				'Ctrl+K on the word "noon" makes it a link: VS Code takes no chord'
			);
			await field.press('Control+End');
			await field.press('ArrowLeft');
			await field.press('Control+k');
			await page.keyboard.type('https://example.com');

			await step('Ctrl+Enter writes it into the file, saved');
			await field.press('Control+Enter');
			const counted = COUNT.replace(
				'Count every shelf **today**.',
				'***Count*** every shelf before [noon](https://example.com).'
			);
			await fileHolds(file, counted);
			await previewShows(view, 'before noon');

			await step('tick the first task: the file holds [x]');
			await view.locator('input[type="checkbox"]').first().click();
			const ticked = counted.replace('- [ ] Shelf 1', '- [x] Shelf 1');
			await fileHolds(file, ticked);

			await step('Ctrl+Z in the preview clears it again');
			await page.keyboard.press('Control+z');
			await fileHolds(file, counted);
		}));

	test('typing goes on from cell to cell of a row, and on into a paragraph, each change saved', () =>
		vs.run('edit-on', async ({ page, folder, step }) => {
			await step('open table.md and its preview, editing on');
			await openFile(page, 'table.md');
			await runCommand(page, 'Open Arbitrary UI to the Side');
			const view = preview(page);
			await previewShows(view, 'Counted today');
			await setEdit(view);
			const file = join(folder, 'table.md');

			await step('fill the first row with Tab');
			await view.locator('.au-table tbody .au-td').first().click();
			for (const [column, word] of [
				['Sku', 'one'],
				['Qty', 'two'],
				['Note', 'three']
			]) {
				const field = view.getByRole('textbox', { name: column });
				await field.waitFor();
				await page.keyboard.type(word, { delay: 30 });
				await page.keyboard.press('Tab');
			}
			await step('type into the next cell, then click the paragraph and type');
			await view.getByRole('textbox', { name: 'Sku' }).waitFor();
			await page.keyboard.type('four', { delay: 30 });
			await view.locator('p', { hasText: 'Counted today' }).click();
			await view
				.getByRole('textbox', { name: 'Markdown of this part' })
				.waitFor();
			await page.keyboard.press('Control+End');
			await page.keyboard.type(' ee', { delay: 120 });
			await page.keyboard.press('Control+Enter');
			await fileHolds(
				file,
				TABLE.replace('today.', 'today. ee')
					.replace('|  |  |  |', '| one | two | three |')
					.replace('|  |  |  |', '| four |  |  |')
			);
		}));

	test('/embed in a new field offers the files beside the markdown file, and writes the link to one', () =>
		vs.run('embed-files', async ({ page, folder, step }) => {
			await step('open embed.md and its preview, editing on');
			await openFile(page, 'embed.md');
			await runCommand(page, 'Open Arbitrary UI to the Side');
			const view = preview(page);
			await previewShows(view, 'Count every shelf');
			await setEdit(view);

			await step('a new field after the list: /embed st lists stock.csv');
			await view.getByRole('button', { name: 'Add text here' }).last().click();
			const field = view.getByRole('textbox', {
				name: 'Markdown of this part'
			});
			await field.pressSequentially('/embed st');
			const option = view.locator('.cm-tooltip-autocomplete li', {
				hasText: 'stock.csv'
			});
			await option.first().waitFor();

			await step('picked, and written: the file shows in place of the link');
			// CodeMirror takes Enter as a pick only a moment after its list opens.
			await page.waitForTimeout(150);
			await field.press('Enter');
			await field.press('Control+Enter');
			await fileHolds(
				join(folder, 'embed.md'),
				`${COUNT}\n[stock](stock.csv "embed")\n`
			);
		}));

	test('a list changed in a markdown file opened with Arbitrary UI leaves its tab unsaved until Ctrl+S', () =>
		vs.run('edit-prose-unsaved', async ({ page, folder, step }) => {
			await step('Open With… → Arbitrary UI on notes.md, editing on');
			await openWithArbitraryUi(page, 'notes.md');
			const view = preview(page);
			await previewShows(view, 'Shelf 2');
			await setEdit(view);
			const file = join(folder, 'notes.md');

			await step('click an item: the whole list opens');
			await view.locator('li', { hasText: 'Shelf 2' }).click();
			const field = view.getByRole('textbox', {
				name: 'Markdown of this part'
			});
			// The tasks' boxes drawn in the field as on the page.
			await field.waitFor();
			assert.equal(
				await view.locator('.au-prose-field input[type="checkbox"]').count(),
				2
			);

			await step(
				'add an item: the tab shows unsaved changes, the file on disk is as it was'
			);
			await field.fill('- [ ] Shelf 1\n- [ ] Shelf 2\n- [ ] Shelf 3');
			await field.press('Control+Enter');
			await previewShows(view, 'Shelf 3');
			await page.locator('.tab.dirty', { hasText: 'notes.md' }).waitFor();
			assert.equal(readFileSync(file, 'utf8'), COUNT);

			await step('Ctrl+S writes it');
			await page.keyboard.press('Control+s');
			await fileHolds(
				file,
				COUNT.replace('- [ ] Shelf 2', '- [ ] Shelf 2\n- [ ] Shelf 3')
			);
		}));

	/** Opens the first price of typed.csv for typing, in a tab from Open With…. */
	async function openPrice(page: Page) {
		await openWithArbitraryUi(page, 'typed.csv');
		const view = preview(page);
		await previewShows(view, '20.00');
		await setEdit(view);
		await view.locator('.au-td[data-key="price"]').first().click();
		await view.getByRole('textbox', { name: /^Price/ }).waitFor();
		return {
			view,
			dirty: page.locator('.tab.dirty', { hasText: 'typed.csv' }),
			dialog: page.locator('.monaco-dialog-box')
		};
	}

	test('text typed in an open field leaves the tab of a CSV unsaved: Ctrl+S saves it, closing asks', () =>
		vs.run('edit-typed-unsaved', async ({ page, folder, step }) => {
			await step('Open With… → Arbitrary UI on typed.csv, a price typed');
			const { view, dirty, dialog } = await openPrice(page);
			const file = join(folder, 'typed.csv');
			await page.keyboard.type('11.25');
			await dirty.waitFor();
			assert.equal(readFileSync(file, 'utf8'), STOCK);

			await step('Esc: nothing came of it, the tab is as saved');
			await page.keyboard.press('Escape');
			await dirty.waitFor({ state: 'detached' });

			await step('typed again, Ctrl+S in the field');
			await page.keyboard.press('Enter');
			await page.keyboard.type('11.25');
			await dirty.waitFor();
			await page.keyboard.press('Control+s');
			await fileHolds(file, STOCK.replace('10.50', '11.25'));
			await dirty.waitFor({ state: 'detached' });

			await step(
				'Esc, another price typed, the tab closed: VS Code asks, Cancel'
			);
			await page.keyboard.press('Escape');
			await view.locator('.au-td[data-key="price"]').first().click();
			await page.keyboard.type('12.50');
			await dirty.waitFor();
			const tab = page.locator('.tab', { hasText: 'typed.csv' });
			await tab.click({ button: 'middle' });
			await dialog.getByRole('button', { name: 'Cancel' }).click();

			await step('closed again, Save: the file holds what was typed');
			await tab.click({ button: 'middle' });
			await dialog.getByRole('button', { name: 'Save', exact: true }).click();
			await fileHolds(file, STOCK.replace('10.50', '12.50'));
			await tab.waitFor({ state: 'detached' });
		}));

	test('a preview closed over typed text offers it to copy', () =>
		vs.run('edit-preview-closed', async ({ page, step }) => {
			await step('the preview beside people.json, an age typed');
			await openFile(page, 'people.json');
			await clickOpenPreview(page);
			const view = preview(page);
			await setEdit(view);
			await view.locator('.au-td[data-key="age"]').first().click();
			await page.keyboard.type('99');

			await step('the preview closed: a message offers what was typed');
			await page
				.locator('.tab', { hasText: 'Preview people' })
				.click({ button: 'middle' });
			await page.getByRole('button', { name: 'Copy what I typed' }).waitFor();
		}));

	test('a sort set in the preview is saved into the aui file, which then opens sorted', () =>
		vs.run('save-view', async ({ page, folder, step }) => {
			await step('open people.json and its preview');
			await openFile(page, 'people.json');
			await clickOpenPreview(page);
			const view = preview(page);

			await step('sort by Age: the strip offers to save it');
			await view
				.locator('th', { hasText: 'Age' })
				.locator('button')
				.first()
				.click();
			await unsavedViewButton(view).waitFor();

			await step('Save view: people.aui.json is written');
			await saveView(view);
			const auiOptions = JSON.parse(
				readFileSync(join(folder, 'people.aui.json'), 'utf8')
			) as unknown;
			assert.deepEqual(auiOptions, {
				$: { sort: [{ by: 'age', dir: 'asc' }] }
			});

			await step('the preview keeps it sorted, now from the aui file');
			assert.equal(
				await view.locator('th', { hasText: 'Age' }).getAttribute('aria-sort'),
				'ascending'
			);
		}));

	test('a cell changed in the preview is written into the CSV file, and Ctrl+Z takes it back', () =>
		vs.run('edit-cell', async ({ page, folder, step }) => {
			await step('open stock.csv and its preview');
			await openFile(page, 'stock.csv');
			await clickOpenPreview(page);
			const view = preview(page);
			await previewShows(view, 'A-1');

			await step('turn editing on and click the first price');
			await setEdit(view);
			await view.locator('.au-td[data-key="price"]').first().click();
			const field = view.getByRole('textbox', {
				name: 'Price, as written in the file'
			});
			assert.equal(await field.inputValue(), '10.50');

			await step(
				'type a new price: the file holds it, its quotes and line ends as they were'
			);
			await field.fill('11.25');
			await field.press('Enter');
			const file = join(folder, 'stock.csv');
			await fileHolds(file, STOCK.replace('10.50', '11.25'));
			await previewShows(view, '11.25');

			await step('Ctrl+Z in the preview puts the old price back');
			// Enter left the keyboard on the table, in the webview: no focus() to lose it.
			await page.keyboard.press('Control+z');
			await fileHolds(file, STOCK);
		}));

	test('an item is added to a JSON list and another deleted from it in the preview, and Ctrl+Z takes both back', () =>
		vs.run('edit-json-items', async ({ page, folder, step }) => {
			await step('open team.json and its preview');
			await openFile(page, 'team.json');
			await clickOpenPreview(page);
			const view = preview(page);
			await previewShows(view, 'Vienna');
			const file = join(folder, 'team.json');
			const was = readFileSync(file, 'utf8');

			await step('add an item, and go on in its next cell');
			await setEdit(view);
			await view.getByRole('button', { name: 'Add item' }).click();
			await page.keyboard.type('Eva Dvořáková');
			await page.keyboard.press('Enter');
			await view.getByRole('textbox', { name: /^City/ }).fill('Oslo');
			await page.keyboard.press('Enter');
			const more = was.replace(
				'"Brno"\n  }',
				'"Brno"\n  },\n  {\n    "name": "Eva Dvořáková",\n    "city": "Oslo"\n  }'
			);
			await fileHolds(file, more);

			await step('delete the first item from its menu');
			await view
				.locator('.au-td[data-key="name"]')
				.first()
				.click({ button: 'right' });
			await view.getByRole('menuitemradio', { name: 'Delete item' }).click();
			await fileHolds(
				file,
				more.replace(/\{\n {4}"name": "Ann[^}]*\},\n {2}/, '')
			);

			await step('Ctrl+Z puts it back, then takes the new one out');
			await page.keyboard.press('Control+z');
			await fileHolds(file, more);
			await page.keyboard.press('Control+z');
			await page.keyboard.press('Control+z');
			await fileHolds(file, was);
		}));

	test('a cell changed in a file with mixed line ends is that cell, and Ctrl+Z puts it back', () =>
		vs.run('mixed-line-ends', async ({ page, folder, step }) => {
			await step('open mixed.csv and its preview');
			await openFile(page, 'mixed.csv');
			await clickOpenPreview(page);
			const view = preview(page);
			await previewShows(view, '4');

			await step('change the second number of row 3: the first is the same');
			await setEdit(view);
			await view.locator('.au-td[data-key="b"]').nth(2).click();
			const field = view.getByRole('textbox', { name: /^B/ });
			await field.fill('77');
			await field.press('Enter');
			// VS Code saves a file with one kind of line end.
			const file = join(folder, 'mixed.csv');
			const saved = MIXED.replace(/\r?\n/g, '\r\n');
			await fileHolds(file, saved.replace('3,5,5', '3,5,77'));
			// The field closes once the page hears of the save: until then, Ctrl+Z is the field's own.
			await field.waitFor({ state: 'detached' });

			await step('Ctrl+Z in the preview puts it back');
			await page.keyboard.press('Control+z');
			await fileHolds(file, saved);
		}));

	test('nothing changes the file with Edit off: a double-click selects a word, F2 and Ctrl+Z do nothing', () =>
		vs.run('double-click-cell', async ({ page, folder, step }) => {
			await step('open double.csv and its preview, Edit off');
			await openFile(page, 'double.csv');
			await clickOpenPreview(page);
			const view = preview(page);
			await previewShows(view, 'A-1');
			const file = join(folder, 'double.csv');
			const edit = await setEdit(view, false);
			const cell = view.locator('.au-td[data-key="price"]').first();

			await step('double-click the price: no field opens');
			await cell.dblclick();
			await page.waitForTimeout(300);
			assert.equal(await view.locator('.rename').count(), 0);

			await step('change it with Edit on, and turn that off again');
			await edit.click();
			await cell.click();
			await view.getByRole('textbox', { name: /^Price/ }).waitFor();
			await page.keyboard.type('16.50');
			await page.keyboard.press('Enter');
			const changed = STOCK.replace('10.50', '16.50');
			await fileHolds(file, changed);
			await edit.click();

			await step('F2 and Ctrl+Z leave the file as it is');
			await page.keyboard.press('F2');
			await page.keyboard.press('Control+z');
			await page.waitForTimeout(500);
			assert.equal(readFileSync(file, 'utf8'), changed);

			await step('Ctrl+Z takes it back once Edit is on again');
			await edit.click();
			await page.keyboard.press('Control+z');
			await fileHolds(file, STOCK);
		}));

	test('Open With… opens a CSV file as its table in a tab of its own, with its cells to change', () =>
		vs.run('open-with-csv', async ({ page, step }) => {
			await step('Open With… → Arbitrary UI on stock.csv');
			await openWithArbitraryUi(page, 'stock.csv');
			const view = preview(page);
			await previewShows(view, 'B-2');

			await step('E turns Edit on: a click on a cell opens its field');
			await setEdit(view, false);
			// A click, not focus(): VS Code takes the keyboard back to the workbench as the editor
			// opens, and only a click puts it in the webview for good.
			await view.locator('.au-td[data-key="sku"]').first().click();
			await page.keyboard.press('e');
			await view
				.getByRole('button', { name: 'Edit', exact: true, pressed: true })
				.waitFor();
			await view.locator('.au-td[data-key="sku"]').nth(1).click();
			await view
				.getByRole('textbox', { name: 'SKU, as written in the file' })
				.waitFor();
			await page.keyboard.press('Escape');
		}));

	test('Edit is one mode: the next file opens with it, and a tab already open follows', () =>
		vs.run('one-mode', async ({ page, step }) => {
			await step('turn Edit on in stock.csv');
			await openWithArbitraryUi(page, 'stock.csv');
			await previewShows(preview(page), 'B-2');
			await setEdit(preview(page), false);
			await setEdit(preview(page));
			// Else the next file takes its tab.
			await runCommand(page, 'View: Keep Editor');

			await step('goods.csv opens with it on; turn it off there');
			await openWithArbitraryUi(page, 'goods.csv');
			const goods = preview(page);
			await previewShows(goods, 'B-2');
			await goods
				.getByRole('button', { name: 'Edit', exact: true, pressed: true })
				.waitFor();
			await setEdit(goods, false);

			await step('back in stock.csv, it is off too');
			await page
				.getByRole('tab', { name: /stock\.csv/ })
				.first()
				.click();
			await previewShows(preview(page), 'B-2');
			await preview(page)
				.getByRole('button', { name: 'Edit', exact: true, pressed: false })
				.waitFor();
		}));

	test('a cell changed in a CSV file opened with Arbitrary UI leaves its tab unsaved until Ctrl+S', () =>
		vs.run('open-with-unsaved', async ({ page, folder, step }) => {
			await step('Open With… → Arbitrary UI on goods.csv, editing on');
			await openWithArbitraryUi(page, 'goods.csv');
			const view = preview(page);
			await previewShows(view, 'B-2');
			await setEdit(view);
			const file = join(folder, 'goods.csv');

			/** Changes the price of the item in row `row` to `to`. */
			async function price(row: number, to: string) {
				await view.locator('.au-td[data-key="price"]').nth(row).click();
				const field = view.getByRole('textbox', {
					name: 'Price, as written in the file'
				});
				await field.fill(to);
				await field.press('Enter');
				await previewShows(view, to);
			}

			await step(
				'change both prices: the tab shows unsaved changes, the file on disk is as it was'
			);
			await price(0, '11.25');
			await price(1, '21.00');
			await page.locator('.tab.dirty', { hasText: 'goods.csv' }).waitFor();
			assert.equal(readFileSync(file, 'utf8'), STOCK);

			await step('Ctrl+Z takes back the second price only');
			await page.keyboard.press('Control+z');
			await previewShows(view, '20.00');
			await previewShows(view, '11.25');

			await step('Ctrl+S writes the first price into the file');
			await page.keyboard.press('Control+s');
			await fileHolds(file, STOCK.replace('10.50', '11.25'));
			await page
				.locator('.tab.dirty', { hasText: 'goods.csv' })
				.waitFor({ state: 'detached' });
		}));

	test('a value of JSON lines is changed, and lines another program adds are never saved over', () =>
		vs.run('json-lines', async ({ page, folder, step, replaceText }) => {
			const file = join(folder, 'runs.ndjson');
			await step('open runs.ndjson and its preview, editing on');
			await openFile(page, 'runs.ndjson');
			await runCommand(page, 'Open Arbitrary UI to the Side');
			const view = preview(page);
			await previewShows(view, 'Brno');
			await setEdit(view);

			/** Writes `to` as the city of the item in row `row`. */
			async function city(row: number, to: string) {
				await view.locator('.au-td[data-key="city"]').nth(row).click();
				const field = view.getByRole('textbox', {
					name: 'City, as written in the file'
				});
				await field.fill(to);
				await field.press('Enter');
				await previewShows(view, to);
			}

			await step('fill in the city the last line leaves out: saved at once');
			await city(2, 'Graz');
			const filled = RUNS.replace('{"id":3}', '{"id":3, "city":"Graz"}');
			await fileHolds(file, filled);

			await step('a line added by another program shows; a change keeps it');
			appendFileSync(file, '{"id":4,"city":"Wien"}\n');
			await previewShows(view, 'Wien');
			await city(1, 'Praha');
			const changed = `${filled.replace('Brno', 'Praha')}{"id":4,"city":"Wien"}\n`;
			await fileHolds(file, changed);

			await step(
				'type in the editor, unsaved: a change in the preview joins it'
			);
			const tab = page.locator('.tab', { hasText: 'runs.ndjson' }).first();
			await tab.click();
			await replaceText(`${changed}{"id":9,"city":"Kyiv"}\n`);
			await previewShows(view, 'Kyiv');
			const unsaved = page.locator('.tab.dirty', { hasText: 'runs.ndjson' });
			await unsaved.waitFor();
			await city(0, 'Lima');

			await step(
				'a line is added meanwhile: Ctrl+S is refused, the line stays'
			);
			appendFileSync(file, '{"id":5,"city":"Rome"}\n');
			await tab.click();
			await page.keyboard.press('Control+s');
			await page
				.getByText(/content of the file is newer/)
				.first()
				.waitFor();
			assert.equal(
				readFileSync(file, 'utf8'),
				`${changed}{"id":5,"city":"Rome"}\n`
			);
			await unsaved.waitFor();
			await runCommand(page, 'File: Revert File');
			await previewShows(view, 'Rome');
		}));

	test('a column renamed in the preview keeps its options: the aui file names it by its new name', () =>
		vs.run('rename-column', async ({ page, folder, step }) => {
			await step(
				'open prices.csv and its preview: the column reads Unit price, from the aui file'
			);
			await openFile(page, 'prices.csv');
			await clickOpenPreview(page);
			const view = preview(page);
			await previewShows(view, 'Unit price');

			await step('turn editing on, rename the column in the file to cost');
			await setEdit(view);
			await renameColumn(view, 'Unit price', 'cost');

			await step(
				'the CSV has the new heading, and the aui file follows: key, sort and formula'
			);
			await fileHolds(
				join(folder, 'prices.csv'),
				'sku,cost,qty\nA-1,10,2\nB-2,20,1\n'
			);
			await fileHolds(
				join(folder, 'prices.aui.json'),
				PRICES_AUI.replace('"by": "price"', '"by": "cost"')
					.replace('price * qty', 'cost * qty')
					.replace('"price": {', '"cost": {')
			);

			await step(
				'the column still reads Unit price, and the total is still worked out'
			);
			await previewShows(view, 'Unit price');
			await previewShows(view, 'Total');
		}));

	test('an aui file open with unsaved changes takes a rename and a saved view among them, and is saved', () =>
		vs.run('aui-unsaved', async ({ page, folder, step, replaceText }) => {
			const csv = join(folder, 'sales.csv');
			const aui = join(folder, 'sales.aui.json');
			const tab = page.locator('.tab', { hasText: 'sales.aui.json' });
			const unsaved = page.locator('.tab.dirty', { hasText: 'sales.aui.json' });
			const price = { label: 'Unit price' };
			/** Types `text` into the aui file's editor, and leaves it unsaved. */
			const typeInAui = async (text: string) => {
				await tab.click();
				await replaceText(text);
				await unsaved.waitFor();
			};

			await step('open sales.aui.json and give it a heading, unsaved');
			await openFile(page, 'sales.aui.json');
			await typeInAui(json({ $: { heading: 'Sales' }, price }));

			await step('open sales.csv and its preview, rename price to cost');
			await openFile(page, 'sales.csv');
			await clickOpenPreview(page);
			const view = preview(page);
			await previewShows(view, 'Unit price');
			await setEdit(view);
			await renameColumn(view, 'Unit price', 'cost');

			await step('the aui file is saved: what was typed, and the new name');
			assert.deepEqual(await jsonOnceHolding(aui, '"cost"'), {
				$: { heading: 'Sales' },
				cost: price
			});
			await unsaved.waitFor({ state: 'detached' });
			await previewShows(view, 'Sales');

			await step('a new heading typed, unsaved; sort by Qty, Save view');
			await typeInAui(json({ $: { heading: 'Sales 2026' }, cost: price }));
			await view.getByRole('button', { name: 'Qty', exact: true }).click();
			await saveView(view);
			assert.deepEqual(await jsonOnceHolding(aui, '"sort"'), {
				$: { heading: 'Sales 2026', sort: [{ by: 'qty', dir: 'asc' }] },
				cost: price
			});
			await unsaved.waitFor({ state: 'detached' });
			await previewShows(view, 'Sales 2026');

			await step('the aui file broken, unsaved: a rename says so, writes none');
			const saved = readFileSync(aui, 'utf8');
			await typeInAui('{ "$": ');
			await renameColumn(view, 'Unit price', 'amount');
			await fileHolds(csv, 'sku,amount,qty\nA-1,10,2\nB-2,20,1\n');
			await page
				.locator('.notification-toast', {
					hasText: 'its options for “cost” no longer apply'
				})
				.filter({ hasText: 'invalid JSON on line 1' })
				.waitFor();
			assert.equal(readFileSync(aui, 'utf8'), saved);

			await step(
				'the file changed on disk too: Save view overwrites nothing, and says so'
			);
			await typeInAui(json({ $: { heading: 'Typed here' }, amount: price }));
			const elsewhere = json({ $: { heading: 'Written by another program' } });
			writeFileSync(aui, elsewhere);
			await previewShows(view, 'Written by another program');
			await view.getByRole('button', { name: 'SKU', exact: true }).click();
			await unsavedViewButton(view).click();
			await page
				.locator('.notification-toast', {
					hasText: "couldn't write the view into sales.aui.json"
				})
				.waitFor();
			assert.equal(readFileSync(aui, 'utf8'), elsewhere);
			await unsaved.waitFor();

			await step('a rename then says which options wait for the aui file');
			await renameColumn(view, 'Amount', 'fee');
			await fileHolds(csv, 'sku,fee,qty\nA-1,10,2\nB-2,20,1\n');
			// VS Code shows a few messages at a time, and keeps the rest in its list.
			await runCommand(page, 'Notifications: Show Notifications');
			await page
				.locator('.notifications-center .notification-list-item', {
					hasText:
						"sales.aui.json couldn't be saved, so its options for “amount” don't apply until it is"
				})
				.waitFor();
			assert.equal(readFileSync(aui, 'utf8'), elsewhere);
		}));

	test('a note added in the view is saved into the aui file', () =>
		vs.run('save-note', async ({ page, folder, step }) => {
			await step('open review.md with Arbitrary UI');
			await openWithArbitraryUi(page, 'review.md');
			const view = preview(page);

			await step('add a note on the first item: the strip offers to save it');
			await view
				.locator('.au-td[data-key="Current"]')
				.first()
				.click({ button: 'right' });
			await view.getByRole('menuitemradio', { name: 'This item…' }).click();
			await view.getByRole('dialog').getByRole('textbox').fill('Keep it.');
			await page.keyboard.press('Enter');
			await unsavedViewButton(view).waitFor();

			await step('Save view: review.aui.json holds the note');
			await saveView(view);
			const auiOptions = JSON.parse(
				readFileSync(join(folder, 'review.aui.json'), 'utf8')
			) as unknown;
			assert.deepEqual(auiOptions, {
				'$.blocks["#review"]': { notes: { 'app.a': 'Keep it.' } }
			});
		}));

	test('the preview follows what is typed, saved or not, and a change in it joins the unsaved ones', () =>
		vs.run('follows-unsaved', async ({ page, folder, step, replaceText }) => {
			await step('open team.json and its preview');
			await openFile(page, 'team.json');
			await clickOpenPreview(page);
			const view = preview(page);
			await previewShows(view, 'Ann Berg');

			await step('rename Ann to Anna in the editor, unsaved');
			await page.locator('.tab', { hasText: 'team.json' }).click();
			await replaceText(
				json([
					{ name: 'Anna Berg', city: 'Vienna' },
					{ name: 'Jan Svoboda', city: 'Brno' }
				])
			);
			await step('the preview shows Anna before it is saved');
			await previewShows(view, 'Anna Berg');

			await step(
				'change Brno to Praha in the preview: the editor holds both, still unsaved'
			);
			await setEdit(view);
			await view.locator('.au-td[data-key="city"]').nth(1).click();
			const city = view.getByRole('textbox', {
				name: 'City, as written in the file'
			});
			await city.fill('Praha');
			await city.press('Enter');
			await page.locator('.tab.dirty', { hasText: 'team.json' }).waitFor();
			assert.equal(
				readFileSync(join(folder, 'team.json'), 'utf8'),
				json([
					{ name: 'Ann Berg', city: 'Vienna' },
					{ name: 'Jan Svoboda', city: 'Brno' }
				]),
				'the file on disk is as it was'
			);

			await step('save: the file holds both changes');
			await page.locator('.tab', { hasText: 'team.json' }).click();
			await page.keyboard.press('Control+S');
			await fileHolds(
				join(folder, 'team.json'),
				json([
					{ name: 'Anna Berg', city: 'Vienna' },
					{ name: 'Jan Svoboda', city: 'Praha' }
				])
			);
			await setEdit(view);
		}));

	test('*.aui.json files get completion and checking', () =>
		vs.run('aui-schema', async ({ page, step, replaceText }) => {
			await step('open crew.aui.json, write an option that does not exist');
			await openFile(page, 'crew.aui.json');
			await replaceText('{ "name": { "color": "red" } }');

			await step('VS Code marks it');
			await page
				.locator(
					'.monaco-editor .squiggly-warning, .monaco-editor .squiggly-error'
				)
				.first()
				.waitFor({ timeout: 15_000 });
		}));

	test('JSON pasted into a new, unsaved editor previews, as pasting into the web app does', () =>
		vs.run('untitled', async ({ page, step, replaceText }) => {
			await step('a new editor (Ctrl+N), JSON pasted in');
			await page.keyboard.press('Control+N');
			await page.locator('.tab.active', { hasText: 'Untitled-1' }).waitFor();
			await replaceText(
				JSON.stringify([
					{ sku: 'A-1', price: 10 },
					{ sku: 'B-2', price: 20 }
				])
			);

			await step('Open Arbitrary UI to the Side from the Command Palette');
			await runCommand(page, 'Open Arbitrary UI to the Side');

			await step('a table of the pasted rows');
			const view = preview(page);
			assert.deepEqual(await headings(view), ['SKU', 'Price']);
			await previewShows(view, 'B-2');

			// It has no saved text to wait for: the preview follows what's typed.
			await step('paste other rows: the preview follows, with nothing to save');
			await page
				.locator('.editor-group-container')
				.first()
				.locator('.tab')
				.click();
			await replaceText(JSON.stringify([{ sku: 'C-3', price: 30 }]));
			await previewShows(view, 'C-3');

			// Its name says nothing: its language mode says how it reads.
			await step('YAML typed in, then Change Language Mode to YAML');
			await replaceText('shop: Northwind\nopened: 2021\n');
			// As plain text, YAML is never guessed: it shows as written.
			await previewShows(view, 'opened: 2021');
			await runCommand(page, 'Change Language Mode');
			await page.keyboard.type('YAML');
			await page
				.locator('.quick-input-list .monaco-list-row', { hasText: /^YAML/ })
				.first()
				.click();
			await previewShows(view, 'Opened');
		}));

	test('Save view on a new, unsaved file saves the file first, then writes the view beside it', () =>
		vs.run(
			'untitled-save-view',
			async ({ page, folder, step, replaceText }) => {
				await step('a new editor, JSON pasted in, its preview');
				await page.keyboard.press('Control+N');
				await replaceText(
					JSON.stringify([
						{ sku: 'B-2', price: 20 },
						{ sku: 'A-1', price: 10 }
					])
				);
				await runCommand(page, 'Open Arbitrary UI to the Side');
				const view = preview(page);
				await previewShows(view, 'B-2');

				await step('sort by Price: the strip offers to save it');
				// A number column's filter comes first in its heading: the sort is the heading's name.
				await view.getByRole('button', { name: 'Price', exact: true }).click();
				await unsavedViewButton(view).waitFor();

				await step('Save view, then cancel Save As: nothing is written');
				await unsavedViewButton(view).click();
				await answerSaveDialog(page);
				assert.equal(existsSync(join(folder, 'stock.aui.json')), false);

				await step(
					'Save view, saved as stock.json: stock.aui.json is written beside it'
				);
				await unsavedViewButton(view).click();
				await answerSaveDialog(page, join(folder, 'stock.json'));
				assert.deepEqual(
					await jsonOnceHolding(join(folder, 'stock.aui.json'), 'sort'),
					{
						$: { sort: [{ by: 'price', dir: 'asc' }] }
					}
				);
				assert.ok(existsSync(join(folder, 'stock.json')));

				await step('the preview shows stock.json, sorted from its aui file');
				await unsavedViewButton(view).waitFor({ state: 'detached' });
				assert.equal(
					await view
						.locator('th', { hasText: 'Price' })
						.getAttribute('aria-sort'),
					'ascending'
				);
			}
		));
});
