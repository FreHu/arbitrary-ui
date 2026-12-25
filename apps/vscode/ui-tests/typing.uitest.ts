// Typing in a file's own tab (Open With… → Arbitrary UI): what is typed goes into the document as in a text editor,
// so the tab is unsaved, Ctrl+S saves and undo takes it back, and the file never holds a character nobody typed.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EOL } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import type { Page } from 'playwright';
import {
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

	/** Waits until the file at `path` holds `text`, and fails saying what it holds instead. */
	async function fileHolds(path: string, text: string) {
		let held = '';
		for (let i = 0; i < 50; i++) {
			held = readFileSync(path, 'utf8');
			if (held === text) return;
			await wait(100);
		}
		assert.equal(held, text);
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
