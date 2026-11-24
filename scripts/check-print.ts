/**
 * Prints examples to PDF as Chromium's print dialog would, from the running dev server, in a dark
 * colour scheme (print should come out light anyway), and writes each to
 * .scratch/frederik/print/<example>.pdf with its page count. For looking at, not a pass/fail:
 * what a printout leaves out or cuts is a judgement.
 *
 *   node scripts/check-print.ts [example id…]
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadExample, newAppPage, painted, withBrowser } from './lib/app.ts';

const examples = process.argv.slice(2).length
	? process.argv.slice(2)
	: [
			'06-large-table',
			'25-wide-export',
			'27-more-charts',
			'02-orders-with-nested-objects'
		];
const out = join(import.meta.dirname, '..', '.scratch/frederik/print');
mkdirSync(out, { recursive: true });

await withBrowser(async (browser) => {
	for (const id of examples) {
		const page = await newAppPage(browser, { colorScheme: 'dark' });
		await loadExample(page, id);
		// The example is current once the browser's title names it; then its rendering settles.
		await page.waitForLoadState('networkidle');
		await page.locator('.au-root').first().waitFor();
		await page.waitForTimeout(500);
		await painted(page);
		const file = join(out, `${id}.pdf`);
		// Chromium's print preview: the page's own @page size, A4 when it names none.
		const pdf = await page.pdf({
			path: file,
			preferCSSPageSize: true,
			printBackground: true
		});
		const pages = pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g)?.length;
		console.log(`${id}: ${pages} page(s) → ${file}`);
		await page.close();
	}
});
