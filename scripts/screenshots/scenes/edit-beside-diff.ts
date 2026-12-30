// A CSV export as a table beside its text, Source Control's diff of it along the bottom, opened with
// Arbitrary UI: an edit saved in the text shows in both tables at once.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openFile, runCommand } from '../../../apps/vscode/ui-tests/harness.ts';
import type { FrameLocator, Page } from 'playwright';
import { inVSCode, still, type Scene } from '../scene.ts';

const NAME = 'edit-beside-diff';

/** Finds the workspace the harness makes for this scene (`start` in the harness). */
const workspace = join(
	import.meta.dirname,
	'../../../.scratch/claude/vscode-ui-tests',
	`screenshots-${NAME}`,
	'workspace'
);

/** Rewrites the line of `order` with `edit`, or drops it when `edit` gives null. */
function changeOrder(
	lines: string[],
	order: string,
	edit: (fields: string[]) => string[] | null
) {
	const at = lines.findIndex((l) => l.startsWith(`${order},`));
	const fields = lines[at].split(',');
	const changed = edit(fields);
	if (changed) lines[at] = changed.join(',');
	else lines.splice(at, 1);
}

/**
 * Makes the version of the orders a week ago: two totals and a payment different, a tag not yet
 * set, an order since cancelled, and one not yet placed.
 */
function lastWeek(now: string) {
	const lines = now.split('\n');
	changeOrder(lines, '#1204', (f) => f.with(5, '198.00'));
	changeOrder(lines, '#1209', (f) => f.with(5, '212.40'));
	changeOrder(lines, '#1206', (f) => f.with(7, 'false'));
	changeOrder(lines, '#1215', (f) => f.with(8, 'repeat'));
	changeOrder(lines, '#1219', () => null);
	lines.splice(
		1,
		0,
		'#1200,2026-06-30T09:12:00Z,Eva Kral,eva.kral@example.com,10115,64.20,EUR,true,,'
	);
	return lines.join('\n');
}

/** Reads a table example as last committed: the working copy may hold someone's unfinished edit. */
const committed = (name: string) =>
	execFileSync('git', ['show', `HEAD:packages/examples/src/tables/${name}`], {
		cwd: join(import.meta.dirname, '../../..'),
		encoding: 'utf8'
	});

/** Hides `columns` in an aui file's text, so the changed ones fit beside the text editor. */
function withHidden(aui: string, columns: string[]) {
	const options = JSON.parse(aui) as Record<string, Record<string, unknown>>;
	for (const c of columns) options[c] = { ...options[c], hidden: true };
	return JSON.stringify(options, null, '\t');
}

/**
 * Finds the viewer in the webview highest or lowest in the window: the editor opened with Arbitrary
 * UI above, the comparison below.
 */
async function webview(
	page: Page,
	where: 'top' | 'bottom'
): Promise<FrameLocator> {
	const frames = page.locator('iframe.webview.ready').filter({ visible: true });
	const tops = await frames.evaluateAll((els) =>
		els.map((e) => e.getBoundingClientRect().top)
	);
	return frames
		.nth(tops.indexOf((where === 'top' ? Math.min : Math.max)(...tops)))
		.contentFrame()
		.locator('iframe#active-frame')
		.contentFrame();
}

const git = (...args: string[]) =>
	execFileSync('git', args, { cwd: workspace, stdio: 'ignore' });

export default {
	output: 'apps/vscode/media/edit-beside-diff.gif',
	record: () =>
		inVSCode(
			NAME,
			{
				files: {
					'orders.csv': committed('csv-export.csv'),
					'orders.aui.json': withHidden(committed('csv-export.aui.json'), [
						'Placed',
						'Email',
						'Zip',
						'Metadata'
					])
				},
				settings: {
					// `#1201` reads as a color to VS Code, which would draw a swatch before every order.
					'editor.colorDecorators': false,
					// Small enough for an order's line to show up to its total beside the table.
					'editor.fontSize': 12,
					'git.enabled': true,
					'git.openRepositoryInParentFolders': 'never',
					'scm.diffDecorations': 'none',
					// A CSV file's diff opens with Arbitrary UI, as an image's does by the extension's default.
					'workbench.diffEditorAssociations': { '*.csv': 'arbitraryUi.file' }
				}
			},
			async (page) => {
				// The repository is made once VS Code runs: the harness writes the folder just before.
				const now = readFileSync(join(workspace, 'orders.csv'), 'utf8');
				writeFileSync(join(workspace, 'orders.csv'), lastWeek(now));
				git('init', '-q', '-b', 'main');
				git(
					'-c',
					'user.name=Shop',
					'-c',
					'user.email=shop@example.com',
					'add',
					'.'
				);
				git(
					'-c',
					'user.name=Shop',
					'-c',
					'user.email=shop@example.com',
					'commit',
					'-q',
					'-m',
					'Orders as of last week'
				);
				writeFileSync(join(workspace, 'orders.csv'), now);

				// The file as a table top left, its text top right, the comparison along the bottom.
				// Split down first, so the lower group spans the window; then the upper one splits.
				await openFile(page, 'orders.csv');
				await runCommand(page, 'View: Split Editor Down');
				await page.keyboard.press('Control+Shift+G');
				const changed = page
					.locator('.scm-view .monaco-list-row', { hasText: 'orders.csv' })
					.first();
				await changed.waitFor({ timeout: 30_000 });
				await changed.click();
				await (
					await webview(page, 'bottom')
				)
					.getByText(/\d+ changed/)
					.first()
					.waitFor({ timeout: 20_000 });
				await runCommand(page, 'View: Close Other Editors in Group');
				await runCommand(page, 'View: Close Primary Side Bar');
				await runCommand(page, 'View: Focus Editor Group Above');
				await runCommand(page, 'View: Split Editor Right');
				await runCommand(page, 'View: Focus Left Editor Group');
				await runCommand(page, 'View: Reopen Editor With...');
				await page
					.locator('.quick-input-list .monaco-list-row', {
						has: page.getByText('Arbitrary UI', { exact: true })
					})
					.first()
					.click();
				const table = await webview(page, 'top');
				await table.locator('.au-table').first().waitFor({ timeout: 20_000 });
				// The table's webview keeps the keyboard from the command palette: a click into the text.
				await page.waitForTimeout(1500);
				const texts = page
					.locator('.monaco-editor .view-lines')
					.filter({ visible: true });
				const boxes = await texts.evaluateAll((els) =>
					els.map((e) => e.getBoundingClientRect().top)
				);
				// Near its start: the lines are wider than the group, and a click in their middle scrolls sideways.
				await texts
					.nth(boxes.indexOf(Math.min(...boxes)))
					.click({ position: { x: 40, y: 8 } });
				await page.keyboard.press('Control+Home');
				await page.waitForTimeout(500);
				const view = await webview(page, 'bottom');
				const summary = view.getByText(/\d+ changed/).first();
				const before = await still(page, [
					{
						target: { locator: summary },
						text: 'changes since the last commit',
						below: 60
					}
				]);

				// The edit: one order's total, saved.
				await page.keyboard.press('Control+H');
				await page.keyboard.type('20.61');
				await page.keyboard.press('Tab');
				await page.keyboard.type('24.61');
				await page.keyboard.press('Control+Alt+Enter');
				await page.keyboard.press('Escape');
				await page.keyboard.press('Control+Home');
				await page.waitForTimeout(300);
				const typed = await still(page);
				await page.keyboard.press('Control+S');
				const edited = view.locator('tr', { hasText: '#1201' }).first();
				await edited.waitFor({ timeout: 10_000 });
				const editor = await webview(page, 'top');
				await page.waitForTimeout(800);
				const after = await still(page, [
					{
						target: { locator: edited.locator('.au-td', { hasText: '24.61' }) },
						text: 'saved in the text, compared at once',
						box: true
					},
					{
						target: {
							locator: editor
								.locator('tr', { hasText: '#1201' })
								.first()
								.locator('.au-td', { hasText: '24.61' })
						},
						text: 'the table too',
						box: true
					}
				]);
				return [
					{ png: before, holdMs: 3000 },
					{ png: typed, holdMs: 1200 },
					{ png: after, holdMs: 3500 }
				];
			}
		)
} satisfies Scene;
