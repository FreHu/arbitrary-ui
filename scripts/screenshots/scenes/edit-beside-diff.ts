// A CSV export changed since its last commit: Source Control's diff opened with Arbitrary UI shows
// the changes as one table, and an edit saved in the text beside it is marked there at once.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
	openFile,
	preview,
	runCommand
} from '../../../apps/vscode/ui-tests/harness.ts';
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

				// The text first, split: the diff then opens in the right half. The comparison's group
				// is locked for previews, so nothing opens beside it afterwards.
				await openFile(page, 'orders.csv');
				await runCommand(page, 'View: Split Editor Right');
				await page.keyboard.press('Control+Shift+G');
				const changed = page
					.locator('.scm-view .monaco-list-row', { hasText: 'orders.csv' })
					.first();
				await changed.waitFor({ timeout: 30_000 });
				await changed.click();
				const view = preview(page);
				await view.locator('.au-table').first().waitFor({ timeout: 20_000 });

				await runCommand(page, 'View: Close Primary Side Bar');
				await runCommand(page, 'View: Focus First Editor Group');
				// The text takes about a third: the table needs the room. The divider is dragged.
				const text = await page
					.locator('.editor-group-container')
					.first()
					.boundingBox();
				if (text) {
					const x = text.x + text.width;
					const y = text.y + text.height / 2;
					await page.mouse.move(x, y);
					await page.mouse.down();
					await page.mouse.move(x - 260, y, { steps: 10 });
					await page.mouse.up();
				}
				await page.waitForTimeout(1500);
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
				await page.keyboard.press('Home');
				const typed = await still(page);
				await page.keyboard.press('Control+S');
				const edited = view.locator('tr', { hasText: '#1201' }).first();
				await edited.waitFor({ timeout: 10_000 });
				await page.waitForTimeout(800);
				const after = await still(page, [
					{
						target: { locator: edited.locator('td').nth(1) },
						text: 'saved in the text, compared at once',
						below: 230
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
