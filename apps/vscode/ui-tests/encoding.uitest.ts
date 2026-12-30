// Covers: files not in UTF-8, the aui files beside the data among them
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
	saveView,
	session,
	setEdit,
	unsavedViewButton,
	utf16
} from './harness.ts';

const LATIN_JSON = '[{"name":"Zoë","id":1},{"name":"François","id":2}]\n';
const LATIN_CSV = 'name,id\nNoël,1\nBjørn,2\n';

describe('values in a windows-1252 file', () => {
	const vs = session('encoding', {
		settings: { 'files.encoding': 'windows1252' },
		files: { 'latin.json': '', 'latin.csv': '' }
	});

	test('a character the encoding lacks goes as JSON’s escape; in a CSV the change is refused, and says why', () =>
		vs.run('edit-encoding', async ({ page, folder, step }) => {
			const latin = (name: string) =>
				readFileSync(join(folder, name), 'latin1');
			writeFileSync(join(folder, 'latin.json'), LATIN_JSON, 'latin1');
			writeFileSync(join(folder, 'latin.csv'), LATIN_CSV, 'latin1');
			/** Changes the first name in the preview of `file`, which shows `held`, with Edit on. */
			const change = async (file: string, held: string, to: string) => {
				await openFile(page, file);
				await runCommand(page, 'Open Arbitrary UI to the Side');
				const view = preview(page);
				await previewShows(view, held);
				await setEdit(view);
				await view.locator('.au-td[data-key="name"]').first().click();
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
});

describe('an aui file that isn’t in UTF-8', () => {
	const vs = session('aui-encoding', {
		files: {
			'towns.json':
				'[{ "town": "Plzeň", "size": 2 }, { "town": "Aš", "size": 1 }]',
			'towns.aui.json': utf16('{ "town": { "label": "Město" } }'),
			'rivers.json':
				'[{ "river": "Berounka", "size": 2 }, { "river": "Úhlava", "size": 1 }]',
			// VS Code itself opens it as UTF-8, by its settings.
			'rivers.aui.json': new Uint8Array(
				Buffer.from('{ "river": { "label": "Flüsse für Gäste" } }', 'latin1')
			)
		}
	});

	test('applies in the preview, and Save view writes it whole, in its encoding', () =>
		vs.run('aui-encoding', async ({ page, folder, step }) => {
			const cases = [
				{ name: 'towns', label: 'Město', encoding: 'utf-16le' },
				{ name: 'rivers', label: 'Flüsse für Gäste', encoding: 'windows-1252' }
			];
			for (const { name, label, encoding } of cases) {
				await step(`${name}.json: the label shows`);
				await openFile(page, `${name}.json`);
				await runCommand(page, 'Open Arbitrary UI to the Side');
				const view = preview(page);
				await previewShows(view, label);

				await step('a sort is saved beside the label');
				await view
					.locator('th', { hasText: label })
					.locator('button')
					.first()
					.click();
				await unsavedViewButton(view).waitFor();
				await saveView(view);
				const saved = new TextDecoder(encoding).decode(
					readFileSync(join(folder, `${name}.aui.json`))
				);
				const by = name === 'towns' ? 'town' : 'river';
				assert.partialDeepStrictEqual(JSON.parse(saved), {
					$: { sort: [{ by, dir: 'asc' }] },
					[by]: { label }
				});
			}
		}));
});
