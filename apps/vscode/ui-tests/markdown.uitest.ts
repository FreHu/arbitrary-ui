// Markdown files opened from the Explorer: front matter and tables, the images beside them, and
// links to other files of the workspace, followed from the preview: a file opens in its own tab, at
// the heading the link names; a folder shows in the Explorer; a missing file is said in the preview
// and made on the reader's click. Letter case counts only between files that differ in nothing
// else.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import type { FrameLocator, Page } from 'playwright';
import {
	closeAllEditors,
	escape,
	explorerMenu,
	explorerRow,
	headings,
	openFile,
	openWithArbitraryUi,
	preview,
	previewShows,
	session,
	withVSCode
} from './harness.ts';

/** Clicks the preview's link called `name`, from the tab `from`. */
async function follow(page: Page, from: string, name: string) {
	await page.locator('.tab', { hasText: from }).first().click();
	await preview(page).getByRole('link', { name, exact: true }).first().click();
}

/** Checks whether the disk under `dir` tells `a` from `A`, as Linux's do and Windows' don't. */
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

/** Tells whether `el`'s top lies in the preview's window. */
const inView = (view: FrameLocator, name: string) =>
	view.getByRole('heading', { name, exact: true }).evaluate((el) => {
		const top = el.getBoundingClientRect().top;
		return top >= 0 && top < innerHeight - 40;
	});

const notes = `---
title: Release notes
version: 2.4.0
---

# What changed

| Area   | Change              |
| ------ | ------------------- |
| Export | Pages open offline  |
| Tables | Columns pin to edge |
`;

const square = (fill: string) =>
	`<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="${fill}"/></svg>`;

const filler = 'A paragraph to scroll past.\n\n'.repeat(60);

describe('markdown files', () => {
	const vs = session('markdown', {
		files: {
			'notes.md': notes,
			'contents.md': `# First part\n\n${filler}# Second part\n\nThe end.\n\n# Third part\n\nMore.\n`,
			'contents.aui.json': '{}',
			'docs/guide.md':
				'# Guide\n\n![Beside](img/flow.svg) ![Up](../assets/logo.svg) ![Root](/assets/my%20logo.svg) ![Gone](none.svg)\n',
			'docs/img/flow.svg': square('green'),
			'assets/logo.svg': square('orange'),
			'assets/my logo.svg': square('purple'),
			'docs/links.md':
				'# Links\n\n[setup](setup.md) [install](setup.md#install) [data](../data.json) [assets](../assets/) [missing](nowhere.md) [lost heading](setup.md#no-such-heading) [upper case](../DOCS/SETUP.md)\n',
			'docs/setup.md': `# Setup\n\n${filler}## Install\n\nRun it.\n`,
			'data.json': '[{"sku":"A-1","qty":3},{"sku":"B-2","qty":5}]'
		}
	});

	test('a markdown file opens from the Explorer: front matter as fields, its table as a table', () =>
		vs.run('markdown', async ({ page, step }) => {
			await step('right-click notes.md → Open Arbitrary UI to the Side');
			await explorerMenu(page, 'notes.md', 'Open Arbitrary UI to the Side');

			await step('the front matter, the heading, and the table');
			const view = preview(page);
			await previewShows(view, 'Release notes');
			await previewShows(view, 'What changed');
			assert.deepEqual(await headings(view), ['Area', 'Change']);
		}));

	test("a markdown file opens with Arbitrary UI from Open With…, beside VS Code's preview", () =>
		vs.run('markdown-editor', async ({ page, step }) => {
			await step('right-click notes.md → Open With… → Arbitrary UI');
			await openWithArbitraryUi(page, 'notes.md');

			await step('the front matter, the heading, and the table');
			const view = preview(page);
			await previewShows(view, 'Release notes');
			assert.deepEqual(await headings(view), ['Area', 'Change']);
		}));

	test("a markdown file's images in the workspace folder show: beside it, up with .., from the root with /", () =>
		vs.run('markdown-images', async ({ page, step }) => {
			await step('right-click guide.md → Open Arbitrary UI to the Side');
			await explorerRow(page, 'docs').click();
			await explorerMenu(page, 'guide.md', 'Open Arbitrary UI to the Side');

			await step('three images read from the folder; the missing one says so');
			const view = preview(page);
			await previewShows(view, 'Missing image: Gone');
			for (const name of ['Beside', 'Up', 'Root']) {
				const image = view
					.getByRole('img', { name, exact: true })
					.and(view.locator('[src^="blob:"]'));
				await image.waitFor({ timeout: 20_000 });
				// An address alone says nothing: a picture the browser can't draw has one too.
				await image.evaluate((img: HTMLImageElement) => img.decode());
			}
		}));

	test("the outline's rail runs under none of the top line's buttons, Save view's split button among them", () =>
		vs.run('markdown-contents-row', async ({ page, step }) => {
			await step(
				'beside data.json, open contents.md, with an aui file beside it: a narrow page'
			);
			// Not notes.md: an earlier test opened it with Arbitrary UI, and VS Code opens it so again,
			// a second webview that preview(page) would pick first.
			await openFile(page, 'data.json');
			await explorerMenu(page, 'contents.md', 'Open Arbitrary UI to the Side');
			const view = preview(page);
			await previewShows(view, 'Second part');
			await view.locator('.view-menu').waitFor({ timeout: 20_000 });

			await step('the rail overlaps no button');
			const rail = await view.locator('.au-heading-rail').evaluate((el) => {
				const r = el.getBoundingClientRect();
				return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
			});
			const hits = await view
				.locator('.webview-top-line button, .au-doc-tools button')
				.evaluateAll(
					(els, r) =>
						els
							.map((e) => e.getBoundingClientRect())
							.filter(
								(b) =>
									b.width
									&& b.left < r.right
									&& b.right > r.left
									&& b.top < r.bottom
									&& b.bottom > r.top
							).length,
					rail
				);
			assert.equal(
				hits,
				0,
				`the rail at ${JSON.stringify(rail)} lies under ${hits} buttons`
			);
		}));

	// Last: it makes docs/nowhere.md.
	test('a link opens the file it names, at its heading; a folder shows in the Explorer; a missing file is made on a click', () =>
		vs.run('markdown-links', async ({ page, step, folder }) => {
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
		}));
});

const scratch = join(
	import.meta.dirname,
	'..',
	'..',
	'..',
	'.scratch',
	'claude'
);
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
