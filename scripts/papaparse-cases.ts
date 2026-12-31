/**
 * Writes core's `vendor/papaparse/upstream-cases.json`: PapaParse's own test cases (CORE_PARSER_TESTS
 * and PARSE_TESTS of `tests/test-cases.js` at a release tag) for the options the vendored parser
 * keeps, which `papaparse.spec.ts` runs. Run it when upstream releases a fix to the parse path, then
 * port the fix and see the new cases pass. Prints how many cases it kept and why it left the others.
 *
 *   node scripts/papaparse-cases.ts [tag]     (default 5.7.2; fetches from GitHub)
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { repoRoot } from './lib/run.ts';

interface Case {
	description: string;
	input: unknown;
	config?: Record<string, unknown>;
	disabled?: boolean;
	expected: { data: unknown; errors: unknown; meta?: unknown };
}

const tag = process.argv[2] ?? '5.7.2';
const url = `https://raw.githubusercontent.com/mholt/PapaParse/${tag}/tests/test-cases.js`;
const response = await fetch(url);
if (!response.ok) throw new Error(`${url}: ${response.status}`);
const code = await response.text();

// The file defines its cases as plain arrays, then hands them to mocha: run it with mocha and chai
// stubbed out, and read the arrays.
const noop = () => {};
const sandbox: Record<string, unknown> = {
	describe: noop,
	it: Object.assign(noop, { skip: noop }),
	chai: { assert: {} },
	Papa: {
		BYTE_ORDER_MARK: '﻿',
		RECORD_SEP: String.fromCharCode(30),
		UNIT_SEP: String.fromCharCode(31)
	},
	setTimeout,
	console
};
vm.createContext(sandbox);
vm.runInContext(
	`${code}\n;globalThis.__cases = { core: CORE_PARSER_TESTS, parse: PARSE_TESTS };`,
	sandbox
);
const all = sandbox.__cases as { core: Case[]; parse: Case[] };

/** Lists the options the vendored parser reads; a case with any other is left out. */
const KEPT = new Set(['delimiter', 'newline', 'skipEmptyLines', 'preview']);
const left: Record<string, number> = {};

/** Tells whether the vendored parser can run a case, counting why not in `left`. */
function runs(kind: 'core' | 'parse', test: Case): boolean {
	const config = test.config ?? {};
	const reasons: string[] = [];
	if (test.disabled) reasons.push('disabled upstream');
	for (const [k, v] of Object.entries(config)) {
		if ((k === 'quoteChar' || k === 'escapeChar') && v === '"') continue;
		if (k === 'fastMode' && v === false) continue;
		if (!KEPT.has(k) || typeof v === 'function') reasons.push(`option ${k}`);
	}
	if (typeof test.input !== 'string') reasons.push('input not a string');
	else if (kind === 'core' && test.input.charCodeAt(0) === 0xfeff)
		reasons.push('the core parser keeps a byte order mark');
	if (kind === 'core' && config.skipEmptyLines)
		reasons.push('the core parser ignores skipEmptyLines');
	for (const r of reasons) left[r] = (left[r] ?? 0) + 1;
	return reasons.length === 0;
}

/** Gives a case as the spec reads it; a core-parser case pins that parser's delimiter and line ending. */
const shaped = (kind: 'core' | 'parse') => (test: Case) => ({
	description: test.description,
	input: test.input,
	config: {
		...(kind === 'core' ? { delimiter: ',', newline: '\n' } : {}),
		...Object.fromEntries(
			Object.entries(test.config ?? {}).filter(([k]) => KEPT.has(k))
		)
	},
	expected: {
		data: test.expected.data,
		errors: test.expected.errors,
		...(test.expected.meta ? { meta: test.expected.meta } : {})
	}
});

const out = {
	source: `PapaParse ${tag}, tests/test-cases.js (MIT, https://github.com/mholt/PapaParse): CORE_PARSER_TESTS and PARSE_TESTS for the options the vendored parser keeps, written by scripts/papaparse-cases.ts. Core-parser cases pin the delimiter and line ending to that parser's defaults.`,
	core: all.core.filter((t) => runs('core', t)).map(shaped('core')),
	parse: all.parse.filter((t) => runs('parse', t)).map(shaped('parse'))
};
const file = join(
	repoRoot,
	'packages/core/src/vendor/papaparse/upstream-cases.json'
);
writeFileSync(file, `${JSON.stringify(out, null, '\t')}\n`);
console.log(
	`kept ${out.core.length} of ${all.core.length} core-parser cases, ${out.parse.length} of ${all.parse.length} Papa.parse cases`
);
console.log(
	`left out: ${Object.entries(left)
		.map(([r, n]) => `${r} ${n}`)
		.join(', ')}`
);
