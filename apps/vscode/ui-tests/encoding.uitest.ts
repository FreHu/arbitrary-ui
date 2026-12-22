// Changing values in files VS Code has open in an encoding that isn't Unicode: VS Code writes the file,
// with a question mark for a character the encoding lacks, so none may reach it from the preview.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import {
	openFile,
	preview,
	previewShows,
	runCommand,
	session
} from './harness.ts';

const LATIN_JSON = '[{"name":"Zoë","id":1},{"name":"François","id":2}]\n';
const LATIN_CSV = 'name,id\nNoël,1\nBjørn,2\n';

describe('values in a windows-1252 file', () => {
	const vs = session('encoding', {
		settings: { 'files.encoding': 'windows1252' },
		files: { 'latin.json': '', 'latin.csv': '', 'typed.csv': '' }
	});

	test('a character the encoding lacks goes as JSON’s escape; in a CSV the change is refused, and says why', () =>
		vs.run('edit-encoding', async ({ page, folder, step }) => {
			const latin = (name: string) =>
				readFileSync(join(folder, name), 'latin1');
			writeFileSync(join(folder, 'latin.json'), LATIN_JSON, 'latin1');
			writeFileSync(join(folder, 'latin.csv'), LATIN_CSV, 'latin1');
			/** Changes the first name in the preview of `file`, which shows `held`, with Edit values on. */
			const change = async (file: string, held: string, to: string) => {
				await openFile(page, file);
				await runCommand(page, 'Open Arbitrary UI to the Side');
				const view = preview(page);
				await previewShows(view, held);
				const edit = view.getByRole('button', { name: 'Edit values' });
				if ((await edit.getAttribute('aria-pressed')) !== 'true')
					await edit.click();
				await view.locator('td[data-key="name"]').first().click();
				const field = view.getByRole('textbox', {
					name: 'Name, as written in the file'
				});
				await field.fill(to);
				await field.press('Enter');
				return view;
			};

			await step('latin.json: ř is written as \\u0159, the rest as it was');
			await change('latin.json', 'François', 'Zoë ř');
			for (let i = 0; i < 50 && !latin('latin.json').includes('u0159'); i++)
				await page.waitForTimeout(100);
			assert.equal(
				latin('latin.json'),
				LATIN_JSON.replace('Zoë', 'Zoë \\u0159')
			);

			await step('latin.csv: nothing is written, and the preview says why');
			const view = await change('latin.csv', 'Bjørn', 'Noël ř');
			await previewShows(view, 'which has no “ř”');
			assert.equal(latin('latin.csv'), LATIN_CSV);
		}));

	// What VS Code does on its own, which docs say: were it to change, they and the refusal go.
	test('typed into VS Code’s own editor, such a character is saved as a question mark', () =>
		vs.run('typed-encoding', async ({ page, folder, step }) => {
			writeFileSync(join(folder, 'typed.csv'), LATIN_CSV, 'latin1');
			await step('type ř at the start of typed.csv and save');
			await openFile(page, 'typed.csv');
			await page.locator('.monaco-editor .view-line').first().click();
			await page.keyboard.press('Control+Home');
			await page.keyboard.type('ř');
			await page.keyboard.press('Control+s');
			const file = join(folder, 'typed.csv');
			for (let i = 0; i < 50 && readFileSync(file, 'latin1') === LATIN_CSV; i++)
				await page.waitForTimeout(100);
			assert.equal(readFileSync(file, 'latin1'), `?${LATIN_CSV}`);
		}));
});
