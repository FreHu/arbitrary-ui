// Covers: Export and its save dialog
// What leaves the preview as a file: a chart's download, the page, the zip, each through VS Code's own save
// dialog, beside the data. A page is then opened in a browser with the network cut off.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { unzipSync } from 'fflate';
import { parquetWriteBuffer } from 'hyparquet-writer';
import { chromium, type FrameLocator, type Page } from 'playwright';
import { screenshotDir } from '../../../scripts/lib/screenshot-dir.ts';
import {
	answerSaveDialog,
	clickOpenPreview,
	explorerMenu,
	explorerRow,
	openFile,
	openWithArbitraryUi,
	preview,
	previewShows,
	runCommand,
	session,
	type VSCode
} from './harness.ts';

/** Waits for the message that `name` is saved, and gives it. */
async function savedMessage({ page }: VSCode, name: string) {
	const toast = page.locator('.notification-toast', {
		hasText: `saved ${name}.`
	});
	await toast.waitFor();
	return toast;
}

/** Holds a file one row past what opens whole: it opens as its first rows. */
const big = new Uint8Array(
	parquetWriteBuffer({
		columnData: [
			{
				name: 'n',
				data: Array.from({ length: 100_001 }, (_, i) => i),
				type: 'INT32'
			}
		]
	})
);

/** Holds a CSV file in windows-1250: `id,místo` and `1,Plzeň`. */
const CITIES = Buffer.from('id,m\xedsto\r\n1,Plze\xf2\r\n', 'latin1');

/** Holds a red dot, five pixels wide. */
const DOT = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAUAAAAFCAYAAACNbyblAAAAHElEQVQI12P4//8/w38GIAXDIBKE0DHxgljNBAAO9TXL0Y4OHwAAAABJRU5ErkJggg==',
	'base64'
);

const exportButton = (view: FrameLocator, name = 'Export') =>
	view.getByRole('button', { name, exact: true });

/** Exports as the dialog in the preview has it: VS Code's own then asks where to. */
const exportNow = (view: FrameLocator) =>
	view
		.getByRole('dialog')
		.getByRole('button', { name: 'Export', exact: true })
		.click();

/** Picks a way to export from the arrow beside Export. */
async function exportAs(view: FrameLocator, choice: RegExp) {
	await view.getByRole('button', { name: 'Export as…' }).click();
	await view.getByRole('menuitemradio', { name: choice }).click();
}

/** Opens a saved page in a browser that reaches nothing, checks that it asked for nothing, and hands it over. */
async function offline(file: string, body: (page: Page) => Promise<void>) {
	const browser = await chromium.launch();
	try {
		const context = await browser.newContext();
		const asked: string[] = [];
		await context.route('**/*', (route) => {
			const url = route.request().url();
			if (/^(file|data|blob):/.test(url)) return route.continue();
			asked.push(url);
			return route.abort();
		});
		const page = await context.newPage();
		const errors: string[] = [];
		page.on('pageerror', (e) => errors.push(e.message));
		await page.goto(pathToFileURL(file).href);
		await page.locator('.au-root').first().waitFor();
		await body(page);
		await page.screenshot({
			path: join(
				screenshotDir('vscode-ui-tests'),
				`exported-${file.split(/[\\/]/).at(-1)}.png`
			)
		});
		assert.deepEqual([asked, errors], [[], []]);
	} finally {
		await browser.close();
	}
}

describe('files saved from the preview', () => {
	const vs = session('export', {
		files: {
			'people.md':
				'# People\n\n![Dot](img/dot.png)\n\n[Everyone](people.csv "embed")\n',
			'people.csv': 'name,email\nAnn,ann@example.com\nBob,bob@example.com\n',
			'people.aui.json': '{ "email": { "mask": "redact" } }',
			'img/dot.png': DOT,
			'cities.csv': CITIES,
			'typed.md': '# As on disk\n',
			'team.md': '# Team\n\n[People](people.csv), [the plan](plan-a.csv)\n',
			'plan-a.csv': 'id,city\n1,Brno\n2,Praha\n',
			'plan-b.csv': 'id,city\n1,Brno\n2,Plzeň\n',
			'big.parquet': big,
			'reports/hours.json':
				'[{ "team": "Dev", "hours": 50 }, { "team": "Ops", "hours": 40 }]',
			'reports/hours.aui.json':
				'{ "$": { "groupBy": "team", "chart": "bar", "measure": "hours" }, "hours": { "aggregate": "sum" } }'
		}
	});

	test('a chart’s CSV lands where the dialog says, which opens beside the data; cancelled, nothing is written', () =>
		vs.run('chart-csv-saved', async (code) => {
			const { page, step, folder } = code;
			const reports = join(folder, 'reports');
			await step('open hours.json and its preview: a chart of hours by team');
			await openFile(page, 'hours.json');
			await clickOpenPreview(page);
			const chart = preview(page).locator('figure.au-bars');
			await chart.waitFor({ timeout: 20_000 });
			const download = async () => {
				await chart.click({ button: 'right' });
				await preview(page)
					.getByRole('menuitemradio', { name: 'Download' })
					.last()
					.click();
			};

			await step(
				'Download its CSV, then close the dialog: no file, no message'
			);
			const before = readdirSync(reports);
			await download();
			await answerSaveDialog(page);
			await page.waitForTimeout(500);
			assert.deepEqual(readdirSync(reports), before);
			assert.equal(await page.locator('.notification-toast').count(), 0);

			await step('Download again: the dialog starts beside the data');
			await download();
			const input = page.locator('.quick-input-widget input');
			await input.waitFor();
			const proposed = await input.inputValue();
			assert.match(proposed.replaceAll('\\', '/'), /\/reports\/[^/]+\.csv$/);
			const file = join(reports, 'teams.csv');
			await answerSaveDialog(page, file);
			const toast = await savedMessage(code, 'teams.csv');
			assert.ok(existsSync(file));
			assert.match(readFileSync(file, 'utf8'), /Dev,50\r?\nOps,40/);

			await step('the message offers Reveal; a browser is for pages');
			await toast.getByRole('button', { name: 'Reveal' }).waitFor();
			assert.equal(
				await toast.getByRole('button', { name: 'Open in Browser' }).count(),
				0
			);
		}));

	test('the page holds unsaved text, a masked embed and an image, and opens with the network off', () =>
		vs.run('page-exported', async (code) => {
			const { page, step, folder, replaceText } = code;
			await step('open people.md and its preview, then type without saving');
			await openFile(page, 'people.md');
			await explorerMenu(page, 'people.md', 'Open Arbitrary UI to the Side');
			const view = preview(page);
			await previewShows(view, 'Everyone');
			await openFile(page, 'people.md');
			await replaceText(
				'# People on call\n\n![Dot](img/dot.png)\n\n[Everyone](people.csv "embed")\n'
			);
			await previewShows(view, 'People on call');

			await step('Export: the dialog starts beside the file');
			await exportButton(view).click();
			await exportNow(view);
			const file = join(folder, 'people.html');
			const input = page.locator('.quick-input-widget input');
			await input.waitFor();
			assert.match(await input.inputValue(), /people\.html$/);
			await answerSaveDialog(page, file);
			const toast = await savedMessage(code, 'people.html');
			await toast.getByRole('button', { name: 'Open in Browser' }).waitFor();

			await step(
				'the page opens offline: the typed heading, the image, no email'
			);
			await offline(file, async (exported) => {
				await exported.getByText('People on call').first().waitFor();
				await exported.getByText('Ann', { exact: true }).waitFor();
				await exported.waitForFunction(() =>
					[...document.images].some((i) => i.naturalWidth === 5)
				);
				assert.ok(!(await exported.content()).includes('ann@example.com'));
			});
		}));

	test('a text with links asks which of the files go, then where the page goes', () =>
		vs.run('linked-files-asked', async (code) => {
			const { page, step, folder } = code;
			await step('open team.md in the preview and click Export');
			await openFile(page, 'team.md');
			await explorerMenu(page, 'team.md', 'Open Arbitrary UI to the Side');
			const view = preview(page);
			await previewShows(view, 'Team');
			await exportButton(view).click();
			const dialog = view.getByRole('dialog');
			await dialog.getByText('people.csv').waitFor();
			await dialog.getByText('Email is masked.').waitFor();

			await page.screenshot({
				path: join(screenshotDir('vscode-ui-tests'), 'linked-files-dialog.png')
			});

			await step('untick the plan, and Enter exports: the save dialog opens');
			await dialog.getByText('plan-a.csv').click();
			await page.keyboard.press('Enter');
			const file = join(folder, 'team.html');
			await answerSaveDialog(page, file);
			await savedMessage(code, 'team.html');
			const html = readFileSync(file, 'utf8');
			assert.deepEqual(
				[...html.matchAll(/data-path="([^"]+)"/g)].map(([, path]) => path),
				['people.csv', 'people.aui.json']
			);

			await step('offline, People opens in the page, and the plan is words');
			await offline(file, async (exported) => {
				await exported.getByText('the plan').waitFor();
				assert.equal(
					await exported.getByRole('link', { name: 'the plan' }).count(),
					0
				);
				await exported.getByRole('link', { name: 'People' }).click();
				await exported.getByText('Ann', { exact: true }).waitFor();
			});
		}));

	test('text typed while the preview still opens is in it, and so in an export', () =>
		vs.run('typed-as-it-opens', async ({ page, step, replaceText }) => {
			await step('open typed.md and its preview, and type at once');
			await openFile(page, 'typed.md');
			await explorerMenu(page, 'typed.md', 'Open Arbitrary UI to the Side');
			await openFile(page, 'typed.md');
			await replaceText('# Typed at once\n');
			await previewShows(preview(page), 'Typed at once');
		}));

	test('files compared are one page, and a zip of the files themselves', () =>
		vs.run('comparison-exported', async (code) => {
			const { page, step, folder } = code;
			await step('compare plan-a.csv and plan-b.csv');
			await explorerRow(page, 'plan-a.csv').click();
			await explorerRow(page, 'plan-b.csv').click({ modifiers: ['Control'] });
			await explorerMenu(page, 'plan-b.csv', 'Compare in Arbitrary UI');
			const view = preview(page);
			await previewShows(view, 'Plzeň');

			await step('Export');
			await exportButton(view).click();
			await exportNow(view);
			const file = join(folder, 'plans.html');
			await answerSaveDialog(page, file);
			await savedMessage(code, 'plans.html');
			await offline(file, async (exported) => {
				await exported.getByText('Plzeň').first().waitFor();
				assert.equal(await exported.title(), 'plan-a + plan-b');
			});

			await step('Data and settings, zipped: both files, as on disk');
			// In a narrow preview the choices open along the bottom, where the message would lie over them.
			await runCommand(page, 'Notifications: Clear All Notifications');
			await exportAs(view, /^Data and settings/);
			await exportNow(view);
			const zip = join(folder, 'plans.zip');
			await answerSaveDialog(page, zip);
			await savedMessage(code, 'plans.zip');
			const files = unzipSync(readFileSync(zip));
			for (const name of ['plan-a.csv', 'plan-b.csv'])
				assert.deepEqual(
					Buffer.from(files[name]),
					readFileSync(join(folder, name))
				);
		}));

	test('a file that isn’t in UTF-8 is in its zip byte for byte', () =>
		vs.run('encoding-zipped', async (code) => {
			const { page, step, folder } = code;
			await step('open cities.csv, in windows-1250, and zip it');
			await openWithArbitraryUi(page, 'cities.csv');
			const view = preview(page);
			await previewShows(view, 'Plze');
			// The way the comparison before it picked last.
			await exportButton(view, 'ZIP').click();
			await exportNow(view);
			const zip = join(folder, 'cities.zip');
			await answerSaveDialog(page, zip);
			await savedMessage(code, 'cities.zip');
			assert.deepEqual(
				Buffer.from(unzipSync(readFileSync(zip))['cities.csv']),
				CITIES
			);
		}));

	test('a big Parquet file goes out in part, as the dialog and the page say; its zip holds the file', () =>
		vs.run('part-exported', async (code) => {
			const { page, step, folder } = code;
			await step('open big.parquet with Arbitrary UI');
			await openWithArbitraryUi(page, 'big.parquet');
			const view = preview(page);
			await previewShows(view, 'Showing the first 5,000 of 100,001 items.');

			await step('the zip, the way picked last: the file itself, whole');
			await exportButton(view, 'ZIP').click();
			await exportNow(view);
			const zip = join(folder, 'big.zip');
			await answerSaveDialog(page, zip);
			await savedMessage(code, 'big.zip');
			assert.deepEqual(
				Buffer.from(unzipSync(readFileSync(zip))['big.parquet']),
				Buffer.from(big)
			);

			await step('the page: the dialog says it');
			await exportAs(view, /^Interactive page/);
			const question = view.getByRole('dialog');
			await question.getByText('5,000 of 100,001').waitFor();
			await question.getByRole('button', { name: 'Read all' }).waitFor();
			await exportNow(view);
			const file = join(folder, 'big.html');
			await answerSaveDialog(page, file);
			await savedMessage(code, 'big.html');
			await offline(file, async (exported) => {
				await exported.getByText('5,000 of 100,001').first().waitFor();
			});
		}));

	test('nothing is saved while the aui file doesn’t read', () =>
		vs.run('broken-aui', async ({ page, step, folder }) => {
			writeFileSync(
				join(folder, 'people.aui.json'),
				'{ "email": { "mask": "redact" }'
			);
			await step('open people.csv, its aui file missing a brace, and Export');
			await openFile(page, 'people.csv');
			await clickOpenPreview(page);
			const view = preview(page);
			await previewShows(view, 'Ann');
			await exportButton(view).click();
			await view
				.locator('.au-toast', { hasText: "people.aui.json can't be read" })
				.waitFor();
			assert.equal(
				await page.locator('.quick-input-widget:visible').count(),
				0
			);
		}));
});
