/**
 * Picks "Data and settings, zipped" under Export for an example, saves the zip, unpacks it
 * with the system's own tool (tar on Windows and macOS, unzip elsewhere), and fails unless it
 * holds the example's files and its folders' aui.json, no more and no fewer, each byte for
 * byte as the examples folder has it and at the same path under it.
 *
 *   node scripts/check-export-files.ts [example id]
 */
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { execFileSync } from 'node:child_process';
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runnerImport } from 'vite';
import { loadExample, newAppPage, withBrowser } from './lib/app.ts';

// Core's names and export, through Vite: they run on Svelte's runes and import without `.ts`.
const load = async <T>(path: string) =>
	(
		await runnerImport<T>(path, {
			configFile: false,
			logLevel: 'silent',
			plugins: [svelte({ compilerOptions: { runes: true } })]
		})
	).module;
const { FOLDER_AUI } = await load<
	typeof import('../packages/core/src/input/sidecar.ts')
>('./packages/core/src/input/sidecar.ts');

const example = process.argv[2] ?? 'orders-with-options-and-css';
const examples = join(import.meta.dirname, '..', 'packages/examples/src');
const dir = mkdtempSync(join(tmpdir(), 'au-export-files-'));

await withBrowser(async (browser) => {
	const page = await newAppPage(browser, { acceptDownloads: true });
	await loadExample(page, example);
	await page.locator('.au-root').first().waitFor();
	// The example's sidecars arrive after its data.
	await page.waitForTimeout(1000);
	await page.getByRole('button', { name: 'Export as…' }).click();
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page
			.getByRole('menuitemradio', { name: /^Data and settings, zipped/ })
			.click()
	]);
	const file = join(dir, download.suggestedFilename());
	await download.saveAs(file);
	const out = join(dir, 'out');
	mkdirSync(out);
	if (process.platform === 'linux')
		execFileSync('unzip', ['-q', file, '-d', out]);
	else {
		// Windows' own bsdtar reads zips; a GNU tar earlier on the PATH (Git's) doesn't.
		const tar =
			process.platform === 'win32'
				? join(process.env.SystemRoot ?? 'C:/Windows', 'System32', 'tar.exe')
				: 'tar';
		execFileSync(tar, ['-xf', file, '-C', out]);
	}

	const names = readdirSync(out, { recursive: true, withFileTypes: true })
		.filter((e) => e.isFile())
		.map((e) =>
			join(e.parentPath, e.name)
				.slice(out.length + 1)
				.replaceAll('\\', '/')
		)
		.sort();
	console.log(`${download.suggestedFilename()}: ${names.join(', ')}`);
	const category = readdirSync(examples, { withFileTypes: true })
		.filter((e) => e.isDirectory())
		.map((e) => e.name)
		.find((c) =>
			readdirSync(join(examples, c)).some((f) => f.startsWith(`${example}.`))
		)!;
	// The folders' aui.json go as on disk, the examples' at the top and the category's in its
	// folder, with the example beside the nearest. Without them the example's files lie at the top.
	const folderAui = [`${category}/${FOLDER_AUI}`, FOLDER_AUI].filter((p) =>
		existsSync(join(examples, p))
	);
	const top = folderAui.at(-1)?.slice(0, -FOLDER_AUI.length) ?? `${category}/`;
	const dataFolder = `${category}/`.slice(top.length);
	for (const name of names) {
		const unpacked = readFileSync(join(out, name), 'utf8');
		const original = readFileSync(join(examples, top, name), 'utf8');
		if (original !== unpacked)
			throw new Error(`${name} differs from the examples' own file`);
	}
	const own = readdirSync(join(examples, category))
		.filter((f) => f.startsWith(`${example}.`))
		.map((f) => `${dataFolder}${f}`)
		.concat(folderAui.map((p) => p.slice(top.length)))
		.sort();
	if (own.join() !== names.join())
		throw new Error(`the example has ${own.join(', ')}`);
	console.log("the example's files, each unpacked as the example has it");
});
