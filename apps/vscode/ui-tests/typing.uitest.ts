// Typing in a file's own tab (Open With… → Arbitrary UI): what is typed goes into the document as in a text editor,
// so the tab is unsaved, Ctrl+S saves and undo takes it back, and the file never holds a character nobody typed.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EOL } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import type { FrameLocator, Locator, Page } from 'playwright';
import {
	explorerRow,
	fileHolds,
	openWithArbitraryUi,
	preview,
	previewShows,
	runCommand,
	session,
	setEdit
} from './harness.ts';

const PARTY = '🎉 Party at noon.\n\nBring cake.\n';
const STOCK = 'sku,price,note\r\nA-1,10.50,"big, red"\r\nB-2,20.00,\r\n';

/** Lists files whose start is easy to damage, each with the text of an element in it. */
const STARTS = {
	'emoji.md': { text: PARTY, at: 'Bring cake.' },
	'line.md': {
		text: '\r\nParty at noon.\r\n\r\nBring cake.\r\n',
		at: 'Bring cake.'
	},
	'bom.md': { text: `\uFEFF${PARTY}`, at: 'Party at noon.' },
	'start.md': { text: PARTY, at: 'Party at noon.' },
	'empty.md': { text: '', at: undefined }
};

/** Sets how long (ms) Ctrl+S comes after the letter: before it is written, as it is, and after. */
const DELAYS = [0, 40, 120, 200, 320, 700];

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('typing in a file opened with Arbitrary UI', () => {
	const vs = session('typing', {
		files: {
			...Object.fromEntries(
				Object.entries(STARTS).map(([name, { text }]) => [name, text])
			),
			'delays.md': PARTY,
			'late.csv': STOCK
		}
	});

	const dirty = (page: Page, name: string) =>
		page.locator('.tab.dirty', { hasText: name });

	/** Opens the element that reads `at` in a tab of its own, or a new one in an empty file, the cursor at its end. */
	async function openText(page: Page, name: string, at: string | undefined) {
		await openWithArbitraryUi(page, name);
		const view = preview(page);
		if (at) await previewShows(view, at);
		await setEdit(view);
		if (at) await view.getByText(at).click();
		else await view.locator('.au-prose-insert button').first().click();
		const field = view.locator('.au-prose-field .cm-content');
		await field.waitFor();
		await page.keyboard.press('Control+End');
		return field;
	}

	for (const [name, { text, at }] of Object.entries(STARTS))
		test(`${name}: a letter taken back leaves the file and its undo history alone, one saved is all that is added`, () =>
			vs.run(`typing-${name}`, async ({ page, folder, step }) => {
				const file = join(folder, name);
				const field = await openText(page, name, at);

				await step('a letter typed: unsaved; deleted, Esc: as it was');
				await page.keyboard.type('Z');
				await dirty(page, name).waitFor();
				await wait(600);
				await page.keyboard.press('Backspace');
				await dirty(page, name).waitFor({ state: 'detached' });
				await page.keyboard.press('Escape');
				await field.waitFor({ state: 'detached' });
				await wait(300);
				assert.equal(await dirty(page, name).count(), 0);

				await step(
					'Undo finds nothing to take back, and a save writes the same'
				);
				await runCommand(page, 'Undo');
				await wait(300);
				assert.equal(await dirty(page, name).count(), 0);
				await page.keyboard.press('Control+s');
				await wait(300);
				assert.equal(readFileSync(file, 'utf8'), text);

				await step('letters typed with a pause, Ctrl+S: they alone are new');
				const view = preview(page);
				if (at) await view.getByText(at).click();
				else await view.locator('.au-prose-insert button').first().click();
				await field.waitFor();
				await page.keyboard.press('Control+End');
				await page.keyboard.type('Y');
				await wait(500);
				await page.keyboard.type('X');
				await dirty(page, name).waitFor();
				await page.keyboard.press('Control+s');
				const now = at ? text.replace(at, `${at}YX`) : `YX${EOL}`;
				await fileHolds(file, now);

				await step('typing goes on, and Esc writes it: one undo takes it back');
				await page.keyboard.type('W');
				await wait(500);
				await page.keyboard.type('V');
				await page.keyboard.press('Escape');
				await field.waitFor({ state: 'detached' });
				await dirty(page, name).waitFor();
				await runCommand(page, 'Undo');
				await dirty(page, name).waitFor({ state: 'detached' });
				await fileHolds(file, now);
			}));

	test('Ctrl+S soon after a letter saves it, and what is typed before the save is in stays', () =>
		vs.run('typing-delays', async ({ page, folder, step }) => {
			const file = join(folder, 'delays.md');
			const field = await openText(page, 'delays.md', 'Bring cake.');
			let typed = '';
			for (const [i, delay] of [...DELAYS, ...DELAYS].entries()) {
				const [first, more] = [`${i % 10}`, String.fromCharCode(65 + i)];
				await step(`${first}, Ctrl+S after ${delay} ms, ${more} at once`);
				await page.keyboard.type(first);
				await wait(delay);
				await page.keyboard.press('Control+s');
				await page.keyboard.type(more);
				typed += first + more;
				await wait(500);
				assert.equal(await field.textContent(), `Bring cake.${typed}`);
				const held = readFileSync(file, 'utf8');
				assert.ok(
					held.includes(typed.slice(0, -1)),
					`${JSON.stringify(held)} lacks ${typed.slice(0, -1)}`
				);
			}
			await page.keyboard.press('Control+s');
			await fileHolds(file, PARTY.replace('cake.', `cake.${typed}`));
		}));

	test('a cell typed on while Ctrl+S saves keeps what was typed, and Esc goes back to what was saved', () =>
		vs.run('typing-cell', async ({ page, folder, step }) => {
			const file = join(folder, 'late.csv');
			await openWithArbitraryUi(page, 'late.csv');
			const view = preview(page);
			await previewShows(view, '20.00');
			await setEdit(view);
			await view.locator('td[data-key="note"]').first().click();
			const field = view.locator('.rename .field');
			await field.waitFor();
			await step('typed, Ctrl+S, typed on at once');
			await page.keyboard.type('blue');
			await page.keyboard.press('Control+s');
			await page.keyboard.type('ish');
			await wait(600);
			assert.equal(await field.inputValue(), 'blueish');
			const held = readFileSync(file, 'utf8');
			assert.match(held, /10\.50,"blue/);
			await page.keyboard.press('Control+s');
			await fileHolds(file, STOCK.replace('big, red', 'blueish'));

			await step('typed on, Esc: what was saved is there');
			await page.keyboard.type('!!');
			await dirty(page, 'late.csv').waitFor();
			await page.keyboard.press('Escape');
			await dirty(page, 'late.csv').waitFor({ state: 'detached' });
			await previewShows(view, 'blueish');
		}));
});

describe('leaving a field for another part of VS Code', () => {
	const vs = session('typing-left', {
		settings: { 'git.enabled': true },
		files: {
			// Enough for Git to show its commit message.
			'.git/HEAD': 'ref: refs/heads/main\n',
			'.git/config': '[core]\n\trepositoryformatversion = 0\n\tbare = false\n',
			'.git/objects/keep': '',
			'.git/refs/keep': '',
			'commit-cell.csv': STOCK,
			'commit-text.md': PARTY,
			'search-cell.csv': STOCK,
			'search-text.md': PARTY
		}
	});

	/** Opens a view of the side bar by its icon: F1 may go to the preview, which has the keyboard. */
	const showView = (page: Page, name: string) =>
		page
			// Not the icon in it, which a badge may cover.
			.locator('.activitybar .action-item', {
				has: page.locator(`.action-label[aria-label^="${name}"]`)
			})
			.first()
			.click();

	const BOXES = {
		commit: {
			text: 'Fix the totals of the monthly report',
			show: 'Source Control',
			at: '.scm-editor .view-lines',
			reads: (box: Locator) => box.innerText()
		},
		search: {
			text: 'hello',
			show: 'Search',
			at: '.search-view .search-widget .search-container textarea',
			reads: (box: Locator) => box.inputValue()
		}
	};

	const FIELDS = {
		cell: {
			file: 'cell.csv',
			shows: '20.00',
			opens: (view: FrameLocator) =>
				view.locator('td[data-key="note"]').first(),
			field: '.rename .field',
			written: STOCK.replace('big, red', 'onetwo')
		},
		text: {
			file: 'text.md',
			shows: 'Bring cake.',
			opens: (view: FrameLocator) => view.getByText('Bring cake.'),
			field: '.au-prose-field .cm-content',
			written: PARTY.replace('cake.', 'cake.onetwo')
		}
	};

	for (const [boxName, box] of Object.entries(BOXES))
		for (const [fieldName, f] of Object.entries(FIELDS))
			test(`${boxName}: its text stays whole as a ${fieldName} is left for it`, () =>
				vs.run(
					`typing-left-${boxName}-${fieldName}`,
					async ({ page, folder, step }) => {
						const name = `${boxName}-${f.file}`;
						// The test before left another view in its place.
						if (!(await explorerRow(page, name).isVisible()))
							await showView(page, 'Explorer');
						await openWithArbitraryUi(page, name);
						const view = preview(page);
						await previewShows(view, f.shows);
						await setEdit(view);

						await step(`${box.text} typed in the ${boxName} box`);
						await showView(page, box.show);
						const other = page.locator(box.at).first();
						await other.click();
						await page.keyboard.press('Control+A');
						await page.keyboard.type(box.text);

						await step('typed in the field, then left at once');
						await f.opens(view).click();
						await view.locator(f.field).waitFor();
						if (fieldName === 'text') await page.keyboard.press('Control+End');
						await page.keyboard.type('one');
						await wait(700);
						await page.keyboard.type('two');
						await other.click();
						await wait(800);
						assert.equal(
							await view.locator('body').evaluate(() => document.hasFocus()),
							false,
							'the preview knows that the keyboard left it'
						);
						// Monaco draws spaces as no-break ones.
						assert.equal(
							(await box.reads(other)).replaceAll('\u00a0', ' '),
							box.text
						);

						await step('saved, the file has all that was typed');
						await page.locator('.tab.active').click();
						await page.keyboard.press('Control+s');
						await fileHolds(join(folder, name), f.written);
					}
				));
});
