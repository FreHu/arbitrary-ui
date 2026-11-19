// Walks through links to look at, not as a test: every link from the markdown trial folder's
// docs/links.md to another file, clicked in a real VS Code, one screenshot each, into
// .scratch/frederik/markdown-links-walkthrough/. After `npm run build:vscode`, from apps/vscode:
//   node ui-tests/markdown-links-walkthrough.ts
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
	closeAllEditors,
	explorerRow,
	fixture,
	openWithArbitraryUi,
	preview,
	previewShows,
	withVSCode
} from './harness.ts';

const shots = join(
	import.meta.dirname,
	'..',
	'..',
	'..',
	'..',
	'.scratch',
	'frederik',
	'markdown-links-walkthrough'
);

/** Reads every file under `dir`, by its path from it: the folder is the workspace itself. */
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

await withVSCode(
	'markdown-links-walkthrough',
	{ files: filesIn(fixture('markdown-folder')) },
	async ({ page, step }) => {
		mkdirSync(shots, { recursive: true });
		const links = () =>
			preview(page)
				.locator('h2', { hasText: 'To other files' })
				.locator('xpath=following-sibling::ul[1]//a');
		await step('open docs/links.md with Arbitrary UI');
		await explorerRow(page, 'docs').click();
		await openWithArbitraryUi(page, 'links.md');
		await previewShows(preview(page), 'To other files');
		const names = await links().allInnerTexts();
		for (const [i, name] of names.entries()) {
			await step(`click “${name}”`);
			// Each link from links.md alone, whatever the last one opened.
			await closeAllEditors(page);
			await openWithArbitraryUi(page, 'links.md');
			await previewShows(preview(page), 'To other files');
			await links().nth(i).click();
			await page.waitForTimeout(1500);
			const file = `${String(i + 1).padStart(2, '0')}-${name.replace(/[^\w.-]+/g, '-')}.png`;
			await page.screenshot({ path: join(shots, file) });
		}
	}
);
console.log(`Screenshots in ${shots}`);
