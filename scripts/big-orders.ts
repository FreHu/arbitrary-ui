/**
 * Writes N orders (the 100k-row example repeated, each with its own id) as JSON and CSV into
 * .scratch/big-orders/, to open by hand. Prints each file's path and the dev server's link that
 * opens it. Row counts take k and m: 300k, 1m.
 *
 *   npm run big-orders -- [rows] [--json | --csv]     (default 1m, both formats; `npm run examples` first)
 */
import { existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseArgs } from 'node:util';
import { HUGE_TABLE, writeOrdersFile } from './lib/huge-table.ts';

const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: { json: { type: 'boolean' }, csv: { type: 'boolean' } }
});
const count = positionals[0] ?? '1m';
const m = /^(\d+(?:\.\d+)?)([km]?)$/i.exec(count);
if (!m) {
	console.error(`Not a row count: ${count}. Write it as 250000, 300k or 1m.`);
	process.exit(1);
}
const rows = Math.round(
	Number(m[1]) * { '': 1, k: 1e3, m: 1e6 }[m[2].toLowerCase() as '' | 'k' | 'm']
);
const BOTH = ['json', 'csv'] as const;
const asked = BOTH.filter((f) => values[f]);
const formats = asked.length ? asked : BOTH;

if (!existsSync(HUGE_TABLE)) {
	console.error(`${HUGE_TABLE} is missing: run \`npm run examples\` first.`);
	process.exit(1);
}

const dir = join('.scratch', 'big-orders');
for (const format of formats) {
	const started = performance.now();
	const file = writeOrdersFile(rows, format, dir);
	const mb = (statSync(file).size / 2 ** 20).toFixed(0);
	const s = ((performance.now() - started) / 1000).toFixed(1);
	const path = relative('.', file).replaceAll('\\', '/');
	console.log(`${path}  ${mb} MB, ${s} s`);
	console.log(
		`  http://localhost:5317/app?devfile=${encodeURIComponent(path)}`
	);
}
