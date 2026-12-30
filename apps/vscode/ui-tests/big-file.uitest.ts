// Covers: files over 50 MB
// A CSV file past VS Code's 50 MB limit, which hides a text document that big from extensions: the
// text editor can't open it, so Open With… offers the editor that reads the file's bytes itself.
import assert from 'node:assert/strict';
import { open, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import {
	explorerMenu,
	openWithArbitraryUi,
	preview,
	previewShows,
	session,
	setEdit
} from './harness.ts';

/** Writes orders with a quoted comma in every row until the text is past `mb` megabytes. */
function orders(mb: number) {
	const lines = ['order_id,customer,city,amount,note'];
	let size = 0;
	for (let i = 1; size < mb * 1024 * 1024; i++) {
		const line = `${i},Customer ${i % 9973},${['Praha', 'Brno', 'Wien'][i % 3]},${(i % 10000) / 100},"note, with comma ${i}"`;
		size += line.length + 1;
		lines.push(line);
	}
	return `${lines.join('\n')}\n`;
}

/** Reads the first `n` bytes of `file`, as text. */
async function head(file: string, n: number) {
	const handle = await open(file);
	try {
		const { buffer, bytesRead } = await handle.read(Buffer.alloc(n), 0, n, 0);
		return buffer.subarray(0, bytesRead).toString('utf8');
	} finally {
		await handle.close();
	}
}

/** Waits until `file` starts with `text`. */
async function startsWith(file: string, text: string) {
	const until = Date.now() + 20_000;
	while (Date.now() < until) {
		if ((await head(file, text.length)) === text) return;
		await new Promise((r) => setTimeout(r, 200));
	}
	assert.equal(await head(file, text.length), text);
}

const CSV = orders(60);
const RUN =
	'{"id":1,"city":"Oslo","note":"a line as a program adds it to its log"}\n';
const RUNS = RUN.repeat(Math.ceil((60 * 1024 * 1024) / RUN.length));
const LARGE = 'Arbitrary UI (large files, saves each change at once)';

describe('A file past VS Code’s 50 MB limit', () => {
	const vs = session('big-file', {
		files: { 'orders-60mb.csv': CSV, 'runs-60mb.ndjson': RUNS }
	});

	test('a 60 MB CSV opens from Open With… in the editor for large files, and a cell changed there is saved at once', () =>
		vs.run('big-csv', async ({ page, folder, step }) => {
			await step('open orders-60mb.csv with Arbitrary UI for large files');
			await openWithArbitraryUi(page, 'orders-60mb.csv', LARGE);
			const view = preview(page);
			await previewShows(view, 'note, with comma 1');

			await step('turn editing on and change the first amount');
			const file = join(folder, 'orders-60mb.csv');
			const size = (await stat(file)).size;
			await setEdit(view);
			await view.locator('.au-td[data-key="amount"]').first().click();
			const field = view.getByRole('textbox', {
				name: 'Amount, as written in the file'
			});
			assert.equal(await field.inputValue(), '0.01');
			await field.fill('9.99');
			await field.press('Enter');

			await step(
				'the file holds it at once, every other row as it was: no tab left unsaved'
			);
			await startsWith(
				file,
				'order_id,customer,city,amount,note\n1,Customer 1,Brno,9.99,"note, with comma 1"\n2,'
			);
			assert.equal((await stat(file)).size, size);
			const tab = page.locator('.tab.active', { hasText: 'orders-60mb.csv' });
			assert.equal(
				await tab.evaluate((t) => t.classList.contains('dirty')),
				false
			);

			await step(
				'a longer amount: the 60 MB after it move on by two bytes, its last row as it was'
			);
			await view.locator('.au-td[data-key="amount"]').first().click();
			await field.fill('123.45');
			await field.press('Enter');
			await startsWith(
				file,
				'order_id,customer,city,amount,note\n1,Customer 1,Brno,123.45,"note, with comma 1"\n2,'
			);
			assert.equal((await stat(file)).size, size + 2);
			const end = CSV.slice(-200);
			const last = await open(file);
			try {
				const buf = Buffer.alloc(200);
				await last.read(buf, 0, 200, size + 2 - 200);
				assert.equal(buf.toString('utf8'), end);
			} finally {
				await last.close();
			}
		}));

	test('60 MB of JSON lines can’t be changed: a program may add lines while the file is written', () =>
		vs.run('big-json-lines', async ({ page, step }) => {
			await step('open runs-60mb.ndjson, editing on, and click a city');
			await explorerMenu(
				page,
				'runs-60mb.ndjson',
				'Open Arbitrary UI to the Side'
			);
			const view = preview(page);
			await previewShows(view, 'Oslo');
			await setEdit(view);
			await view.locator('.au-td[data-key="city"]').first().click();
			await previewShows(
				view,
				"Values in a file of this format can't be changed here yet."
			);
			assert.equal(await view.locator('.rename .field').count(), 0);
		}));
});
