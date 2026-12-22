// A catalog message that no code reads is a dead key: it sits in every language's catalog, its
// JSON and message-args, and every translator has to keep it in step for nothing. The scan below
// finds every key written out as a literal in the source; keys that are only built at run time
// from a variable (a row's status, a schema keyword, a quality finding) go in UNUSED_ALLOWLIST,
// each with the code that builds it.
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '../..');

/** Holds every key the UI may show: the English catalogs, one per package that has one. */
const defined = new Set<string>();
for (const file of globSync('packages/*/src/i18n/en.json', { cwd: root })) {
	for (const key of Object.keys(
		JSON.parse(readFileSync(path.join(root, file), 'utf8'))
	))
		defined.add(key);
}

const slash = (f: string) => f.replaceAll('\\', '/');

/** Lists the code that reads the keys: every package's and app's source, and this repository's scripts. */
const sourceFiles = [
	...globSync('packages/*/src/**/*.{ts,svelte,js,mjs}', { cwd: root }),
	...globSync('apps/*/src/**/*.{ts,svelte,js,mjs}', { cwd: root }),
	...globSync('scripts/**/*.{ts,js,mjs}', { cwd: root })
]
	.map(slash)
	// The catalogs hold every key as data: reading them would make every key look used.
	.filter(
		(f) => !/(^|\/)i18n\/([a-z]{2}\.(ya?ml|json)|message-args\.ts)$/.test(f)
	);

/** Matches a key written out as a literal: `t('app.exportPageTitle')`, a PlainKey lookup, a spec's text. */
const KEY = /(['"`])([A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)+)\1/g;
const used = new Set<string>();
for (const file of sourceFiles) {
	const text = readFileSync(path.join(root, file), 'utf8');
	for (const m of text.matchAll(KEY)) if (defined.has(m[2])) used.add(m[2]);
}

const unused = [...defined].filter((k) => !used.has(k)).sort();

/**
 * Lists keys that only a run-time value can name, so no literal in the source names them. Each group
 * lists the keys and the code that builds them, so the next reader can check it still does.
 */
const UNUSED_ALLOWLIST: ReadonlyArray<{ keys: string[]; reason: string }> = [
	{
		keys: [
			'diff.added',
			'diff.changed',
			'diff.expected',
			'diff.removed',
			'diff.same',
			'diff.count.added',
			'diff.count.changed',
			'diff.count.removed',
			'diff.count.same'
		],
		reason:
			"a row's status, built as `diff.${status}` in viewer/src/render/DiffView.svelte"
	},
	{
		keys: [
			'schemaError.exclusiveMaximum',
			'schemaError.exclusiveMinimum',
			'schemaError.maxItems',
			'schemaError.maxLength',
			'schemaError.maxProperties',
			'schemaError.maximum',
			'schemaError.minItems',
			'schemaError.minLength',
			'schemaError.minProperties',
			'schemaError.minimum'
		],
		reason:
			'a numeric limit, built as `schemaError.${keyword}` in core/src/infer/schema-errors.ts'
	},
	{
		keys: ['music.quality.good', 'music.quality.doubtful', 'music.quality.bad'],
		reason:
			'a verdict, built as `music.quality.${level}` in music/src/render/QualityBadge.svelte'
	},
	{
		keys: [
			'music.quality.lossless',
			'music.quality.fromLossy',
			'music.quality.maybeFromLossy',
			'music.quality.lossy',
			'music.quality.reencoded'
		],
		reason:
			'a finding, built as `music.quality.${kind}` in music/src/render/quality-words.ts'
	},
	{
		keys: ['table.firstPage', 'table.lastPage'],
		reason:
			"the pager's first and last page buttons, left out of viewer/src/render/table/Pager.svelte as a trial; kept to bring back, deleted if the trial stays"
	},
	{
		keys: ['carried.format', 'carried.settings', 'carried.unreadable'],
		reason:
			'why a carried file was left out, built as `carried.${why}` in core/src/input/carried-files.ts'
	}
];

const allowlisted = new Set(UNUSED_ALLOWLIST.flatMap(({ keys }) => keys));

describe('catalogs', () => {
	it('define no key that code never reads', () => {
		const surprising = unused.filter((k) => !allowlisted.has(k));
		expect(
			Object.fromEntries(
				surprising.map((k) => [
					k,
					'no literal names it; allowlist it if built at run time'
				])
			)
		).toEqual({});
	});

	it('allowlist names only keys that exist', () => {
		const stale = [...allowlisted].filter((k) => !defined.has(k));
		expect(stale).toEqual([]);
	});
});
