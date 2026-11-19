/**
 * Picks "The files, to keep working on" under Export for an example, saves the zip, unpacks it
 * with the system's own tool (tar on Windows and macOS, unzip elsewhere), and fails unless it
 * holds the example's files, no more and no fewer, each byte for byte as the example has it,
 * and its folders' labels.json laid together as one.
 *
 *   node scripts/check-export-files.ts [example id]
 */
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
import { isDeepStrictEqual } from 'node:util';
import { chromium } from 'playwright';
import { APP_URL, loadExample } from './lib/app.ts';

// Mirrors core's FOLDER_LABELS; sidecar.ts doesn't load in plain node (its imports name no .ts).
const FOLDER_LABELS = 'labels.json';

/** Describes a folder's labels.json: each field's wording by language. */
type Labels = Record<string, Record<string, unknown>>;

const example = process.argv[2] ?? '04-orders-with-hints-and-css';
const examples = join(import.meta.dirname, '..', 'packages/examples/src');
const dir = mkdtempSync(join(tmpdir(), 'au-export-files-'));

const browser = await chromium.launch();
try {
	const page = await browser.newPage({ acceptDownloads: true });
	await page.goto(APP_URL);
	await loadExample(page, example);
	await page.locator('.au-root').first().waitFor();
	// The example's sidecars arrive after its data.
	await page.waitForTimeout(1000);
	await page.getByRole('button', { name: 'Export as…' }).click();
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page
			.getByRole('menuitemradio', { name: /^The files, to keep working on/ })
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

	const names = readdirSync(out).sort();
	console.log(`${download.suggestedFilename()}: ${names.join(', ')}`);
	const category = readdirSync(examples).find((c) =>
		readdirSync(join(examples, c)).some((f) => f.startsWith(`${example}.`))
	)!;
	// The folders' labels.json, the category's then the examples', go as one: for each field
	// and language, the nearest folder's.
	const folderLabels = [join(examples, category), examples]
		.map((d) => join(d, FOLDER_LABELS))
		.filter((p) => existsSync(p))
		.map((p) => JSON.parse(readFileSync(p, 'utf8')) as Labels);
	const merged: Labels = {};
	for (const labels of [...folderLabels].reverse())
		for (const [field, byLang] of Object.entries(labels))
			merged[field] = { ...merged[field], ...byLang };
	for (const name of names) {
		const unpacked = readFileSync(join(out, name), 'utf8');
		if (name === FOLDER_LABELS) {
			if (!isDeepStrictEqual(JSON.parse(unpacked), merged))
				throw new Error(`${name} isn't the folders' labels laid together`);
			continue;
		}
		const original = readFileSync(join(examples, category, name), 'utf8');
		if (original !== unpacked)
			throw new Error(`${name} differs from the example's own file`);
	}
	const own = readdirSync(join(examples, category))
		.filter((f) => f.startsWith(`${example}.`))
		.concat(folderLabels.length ? [FOLDER_LABELS] : [])
		.sort();
	if (own.join() !== names.join())
		throw new Error(`the example has ${own.join(', ')}`);
	console.log("the example's files, each unpacked as the example has it");
} finally {
	await browser.close();
}
