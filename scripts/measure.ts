/**
 * Measures a reader's visit to a large table in the web app: each step's time until the next painted
 * frame, the longest freeze meanwhile, and the heap after it. Repeats the visit and prints one table,
 * `median (min–max)` per step; writes every run to `.scratch/claude/measure/<scenario>/` as NDJSON,
 * which `aui diff` compares with an earlier run.
 *
 *   node scripts/measure.ts <scenario> [--rows 100000] [--format json|csv] [--runs 3] [--cpu 1,4] [--snapshot]
 *
 * Scenarios: `open` (open the file, then left idle), `visit` (open, search, sort, group, left idle),
 * `page` (open, then Next page 20 times), `scroll` (open unpaged, then scroll 40 screens down). The
 * last two report the main thread's busy time: a pass paced by frames takes the same wall time.
 * `--snapshot` runs once and writes a heap snapshot where the scenario holds the most, then prints
 * what holds the heap; a million rows' snapshot is several GB, so take it at 100k and check the heap
 * grows in step. Needs the dev server (URL= for another) and `npm run examples` once.
 */
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { APP_URL, DEV_APP_URL } from './lib/app.ts';
import { measureInWebApp, outputFile, table } from './lib/measure.ts';
import { scenarios } from './lib/measure-scenarios.ts';

const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		rows: { type: 'string', default: '100000' },
		format: { type: 'string', default: 'json' },
		runs: { type: 'string', default: '3' },
		cpu: { type: 'string', default: '1' },
		snapshot: { type: 'boolean', default: false }
	}
});
const { snapshot } = values;
const runs = snapshot ? 1 : Number(values.runs);
const make = scenarios[positionals[0] as keyof typeof scenarios];
if (!make)
	throw new Error(`Name a scenario: ${Object.keys(scenarios).join(', ')}.`);
const format = values.format as 'json' | 'csv';
if (format !== 'json' && format !== 'csv')
	throw new Error('--format takes json or csv.');

const scenario = make({ rows: Number(values.rows), format, snapshot });
const out = outputFile(scenario.name, 'web');
const browser = await chromium.launch();
try {
	const records = await measureInWebApp(browser, scenario, {
		runs,
		cpu: values.cpu.split(',').map(Number),
		out
	});
	// The dev server runs dev-mode Svelte and the DevTools plugin on every node drawn: a number meant
	// to stand alone needs a build (URL=), and the table says which it measured.
	const target =
		APP_URL === DEV_APP_URL ? `the dev server, ${APP_URL}` : APP_URL;
	console.log(`${scenario.name}, web, ${runs} runs, on ${target}\n`);
	console.log(table(records));
	console.log(`\n${out}`);
} finally {
	await browser.close();
}
