/**
 * Puts together what the iPhone check opens: pages exported by the command line, and the web app.
 * Both come from the checkout at `app`, already built, which may be another commit than this script's.
 *
 *   node scripts/iphone/pages.ts <app checkout> <out folder>
 */
import { execFileSync } from 'node:child_process';
import {
	cpSync,
	existsSync,
	mkdirSync,
	readFileSync,
	writeFileSync
} from 'node:fs';
import { join } from 'node:path';
import { PAGES } from './checks.ts';
import { CLIPBOARD_PAGE, NOSCRIPT_PAGE, plainPage, writeData } from './data.ts';

const [app, out] = process.argv.slice(2);
if (!out)
	throw new Error('usage: node scripts/iphone/pages.ts <app checkout> <out>');

const data = join(out, 'data');
const pages = join(out, 'pages');
writeData(data, app);
mkdirSync(pages, { recursive: true });
for (const [name, ext] of Object.entries(PAGES)) {
	const language = ['--lang', 'en', '--locale', 'en-GB'];
	execFileSync(
		process.execPath,
		[join(app, 'apps/cli/build/cli.mjs'), 'export']
			.concat(join(data, `${name}.${ext}`), '-o', join(pages, `${name}.html`))
			.concat(language),
		{ stdio: 'inherit' }
	);
}
// As a mail or a download may leave it.
const whole = readFileSync(join(pages, 'prices.html'), 'utf8');
writeFileSync(join(pages, 'damaged.html'), whole.slice(0, whole.length >> 1));
writeFileSync(join(pages, 'plain.html'), plainPage(join(data, 'light.png')));
writeFileSync(join(pages, 'clipboard.html'), CLIPBOARD_PAGE);
writeFileSync(join(pages, 'noscript.html'), NOSCRIPT_PAGE);
// Whether Home has a Paste tile, by its source: a version that has it and doesn't show it fails.
const canPaste = existsSync(
	join(app, 'apps/web/src/routes/app/PasteDialog.svelte')
);
writeFileSync(join(out, 'site.json'), JSON.stringify({ canPaste }));
cpSync(join(app, 'apps/web/build'), join(out, 'app'), { recursive: true });
