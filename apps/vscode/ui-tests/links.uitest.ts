// Links in markdown to other files of the workspace, followed from the preview: a file opens in
// its own tab, at the heading the link names; a folder shows in the Explorer; a missing file is
// said in the preview and made on the reader's click. Letter case counts only between files that
// differ in nothing else.
import assert from 'node:assert/strict';
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import type { FrameLocator, Page } from 'playwright';
import {
	runCommand,
	escape,
	explorerMenu,
	explorerRow,
	preview,
	previewShows,
	withVSCode
} from './harness.ts';

/** Opens `name` (in the Explorer's visible rows) with Arbitrary UI's editor, from Open With…. */
async function openWithArbitraryUi(page: Page, name: string) {
	await explorerMenu(page, name, 'Open With...');
	await page
		.locator('.quick-input-list .monaco-list-row', {
			has: page.getByText('Arbitrary UI', { exact: true })
		})
		.first()
		.click();
	await page.locator('.tab.active', { hasText: name }).waitFor();
}

/** Clicks the preview's link called `name`, from the tab `from`. */
async function follow(page: Page, from: string, name: string) {
	await page.locator('.tab', { hasText: from }).first().click();
	await preview(page).getByRole('link', { name, exact: true }).first().click();
}

/** Closes every editor. F1 reaches VS Code from its own parts, not from inside a webview. */
async function closeAllEditors(page: Page) {
	await page.locator('.part.statusbar').click({ position: { x: 600, y: 10 } });
	await runCommand(page, 'View: Close All Editors');
}

/** Whether the disk under `dir` tells `a` from `A`, as Linux's do and Windows' don't. */
function tellsCaseApart(dir: string): boolean {
	const probe = join(dir, `case-probe-${process.pid}`);
	mkdirSync(probe, { recursive: true });
	writeFileSync(join(probe, 'a'), '');
	const apart = !existsSync(join(probe, 'A'));
	rmSync(probe, { recursive: true });
	return apart;
}

/** Waits until the active tab is `name`. */
const tabIs = (page: Page, name: string) =>
	page
		.locator('.tab.active .label-name', {
			hasText: new RegExp(`^${escape(name)}$`)
		})
		.waitFor({ timeout: 20_000 });

/** Whether `el`'s top lies in the preview's window. */
const inView = (view: FrameLocator, name: string) =>
	view.getByRole('heading', { name, exact: true }).evaluate((el) => {
		const top = el.getBoundingClientRect().top;
		return top >= 0 && top < innerHeight - 40;
	});

const filler = 'A paragraph to scroll past.\n\n'.repeat(60);

test('a link opens the file it names, at its heading; a folder shows in the Explorer; a missing file is made on a click', () =>
	withVSCode(
		'markdown-links',
		{
			files: {
				'docs/links.md':
					'# Links\n\n[setup](setup.md) [install](setup.md#install) [data](../data.json) [assets](../assets/) [missing](nowhere.md) [lost heading](setup.md#no-such-heading) [upper case](../DOCS/SETUP.md)\n',
				'docs/setup.md': `# Setup\n\n${filler}## Install\n\nRun it.\n`,
				'data.json': '[{"sku":"A-1","qty":3},{"sku":"B-2","qty":5}]',
				'assets/logo.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>'
			}
		},
		async ({ page, step, folder }) => {
			await step('open docs/links.md with Arbitrary UI');
			await explorerRow(page, 'docs').click();
			await openWithArbitraryUi(page, 'links.md');
			await previewShows(preview(page), 'lost heading');

			await step('click “install”: setup.md opens at its Install heading');
			await follow(page, 'links.md', 'install');
			await tabIs(page, 'setup.md');
			const setup = preview(page);
			await previewShows(setup, 'Run it.');
			await setup
				.getByRole('heading', { name: 'Install', exact: true })
				.waitFor();
			for (let i = 0; !(await inView(setup, 'Install')); i++) {
				if (i > 40) assert.fail('Install never came into view');
				await page.waitForTimeout(250);
			}

			await step(
				'click “lost heading”: setup.md opens and says no such heading'
			);
			await follow(page, 'links.md', 'lost heading');
			await tabIs(page, 'setup.md');
			await previewShows(preview(page), 'No heading “no-such-heading”');

			await step(
				'click “upper case”: docs/setup.md opens, named as the folder writes it'
			);
			await closeAllEditors(page);
			await openWithArbitraryUi(page, 'links.md');
			await previewShows(preview(page), 'lost heading');
			await follow(page, 'links.md', 'upper case');
			await tabIs(page, 'setup.md');
			await previewShows(preview(page), 'Run it.');

			await step('click “data”: data.json opens as a table');
			await follow(page, 'links.md', 'data');
			await tabIs(page, 'data.json');
			await previewShows(preview(page), 'B-2');

			await step('click “assets”: the Explorer selects the folder');
			await follow(page, 'links.md', 'assets');
			await explorerRow(page, 'assets')
				.and(page.locator('.selected'))
				.waitFor({ timeout: 10_000 });

			await step(
				'click “missing”: the preview says so and offers to create it'
			);
			await follow(page, 'links.md', 'missing');
			const view = preview(page);
			await previewShows(view, "“nowhere.md” isn't in the opened folder");
			assert.equal(existsSync(join(folder, 'docs', 'nowhere.md')), false);

			await step('click Create it: docs/nowhere.md is made and opens');
			await view.getByRole('button', { name: 'Create it' }).click();
			await tabIs(page, 'nowhere.md');
			assert.equal(existsSync(join(folder, 'docs', 'nowhere.md')), true);
		}
	));

const repoRoot = join(import.meta.dirname, '..', '..', '..');
const trialFolder = join(
	repoRoot,
	'..',
	'research',
	'trials',
	'markdown-folder'
);
const shots = join(
	repoRoot,
	'..',
	'.scratch',
	'frederik',
	'markdown-links-fix',
	'vscode'
);

const scratch = join(repoRoot, '.scratch', 'claude');
mkdirSync(scratch, { recursive: true });

test(
	'a link that matches several files in other letter case opens none and offers each',
	{
		skip: tellsCaseApart(scratch)
			? false
			: 'the disk ignores letter case, so it holds only one of them'
	},
	() =>
		withVSCode(
			'markdown-links-case',
			{
				files: {
					'links.md': '# Links\n\n[readme](Readme.md)\n',
					'README.md': '# Upper\n',
					'readme.md': '# Lower\n'
				}
			},
			async ({ page, step }) => {
				await step('open links.md with Arbitrary UI');
				await openWithArbitraryUi(page, 'links.md');
				const view = preview(page);
				await previewShows(view, 'readme');

				await step('click “readme”: the preview names both, and opens neither');
				await follow(page, 'links.md', 'readme');
				await previewShows(view, 'in other letter case');
				await tabIs(page, 'links.md');

				await step('pick readme.md: it opens');
				await view
					.getByRole('button', { name: 'readme.md', exact: true })
					.click();
				await tabIs(page, 'readme.md');
				await previewShows(preview(page), 'Lower');
			}
		)
);

/** Every file under `dir`, by its path from it. */
function filesIn(dir: string): Record<string, Uint8Array> {
	return Object.fromEntries(
		readdirSync(dir, { recursive: true, withFileTypes: true })
			.filter((e) => e.isFile())
			.map((e) => {
				const path = join(e.parentPath, e.name);
				return [relative(dir, path).replaceAll('\\', '/'), readFileSync(path)];
			})
	);
}

test(
	'the trial folder: every link to another file, clicked, as a screenshot',
	{
		skip: !existsSync(trialFolder)
	},
	() =>
		withVSCode(
			'markdown-links-trial',
			{ files: filesIn(trialFolder) },
			async ({ page, step }) => {
				mkdirSync(shots, { recursive: true });
				await step('open docs/links.md with Arbitrary UI');
				await explorerRow(page, 'docs').click();
				await openWithArbitraryUi(page, 'links.md');
				await previewShows(preview(page), 'To other files');
				const links = await preview(page)
					.locator('h2', { hasText: 'To other files' })
					.locator('xpath=following-sibling::ul[1]//a')
					.all();
				const names = await Promise.all(links.map((l) => l.innerText()));
				for (const [i, name] of names.entries()) {
					await step(`click “${name}”`);
					// Each link from links.md alone, whatever the last one opened.
					await closeAllEditors(page);
					await openWithArbitraryUi(page, 'links.md');
					await previewShows(preview(page), 'To other files');
					await preview(page)
						.locator('h2', { hasText: 'To other files' })
						.locator('xpath=following-sibling::ul[1]//a')
						.nth(i)
						.click();
					await page.waitForTimeout(1500);
					const file = `${String(i + 1).padStart(2, '0')}-${name.replace(/[^\w.-]+/g, '-')}.png`;
					await page.screenshot({ path: join(shots, file) });
				}
			}
		)
);
