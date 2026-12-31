/**
 * Reads chardet's corpus (one short text in many encodings and languages, as a CSV cell might
 * hold) through decodeBytes and reports, per file, what it was read as and whether the text came
 * out right. Downloaded once into scripts/.cache, at a fixed commit.
 *
 *   node scripts/measure-encodings.ts
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { runnerImport } from 'vite';

/** Reads core through Vite: its imports leave out the `.ts`, which Node alone can't resolve. */
const { decodeBytes } = (
	await runnerImport<typeof import('../packages/core/src/input/text-in.ts')>(
		'./packages/core/src/input/text-in.ts',
		{
			configFile: false,
			plugins: [svelte({ compilerOptions: { runes: true } })]
		}
	)
).module;

const COMMIT = '21024eeaa85d8d54c33422995edd883aa5dec61f';
const RAW = `https://raw.githubusercontent.com/runk/node-chardet/${COMMIT}`;
const CACHE = join(import.meta.dirname, '.cache', 'chardet-corpus');

async function cached(path: string): Promise<Uint8Array> {
	const file = join(CACHE, path);
	if (!existsSync(file)) {
		const r = await fetch(`${RAW}/${path}`);
		if (!r.ok) throw new Error(`${path}: ${r.status}`);
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, new Uint8Array(await r.arrayBuffer()));
	}
	return new Uint8Array(readFileSync(file));
}

async function corpus(): Promise<string[]> {
	const list = join(CACHE, 'files.json');
	if (!existsSync(list)) {
		const r = await fetch(
			`https://api.github.com/repos/runk/node-chardet/git/trees/${COMMIT}?recursive=1`
		);
		const tree = (await r.json()) as { tree: { path: string }[] };
		const paths = tree.tree
			.map((t) => t.path)
			.filter((p) => p.startsWith('corpus/generated/') && p.endsWith('.bin'));
		mkdirSync(CACHE, { recursive: true });
		writeFileSync(list, JSON.stringify(paths));
	}
	return JSON.parse(readFileSync(list, 'utf8'));
}

/** Reads the text as its real encoding does; undefined where the browser can't decode that one. */
function truth(bytes: Uint8Array, label: string): string | undefined {
	try {
		return new TextDecoder(label).decode(bytes);
	} catch {
		return undefined;
	}
}

/** Counts, per part of the corpus, texts read right, of those the browser could read right at all. */
const tally = new Map<string, { right: number; possible: number }>();
const rows: string[] = [];
for (const path of await corpus()) {
	// corpus/generated/<encoding>/<language>/<train|validation|test>/<name>.bin
	const [, , expected, lang, part] = path.split('/');
	const bytes = await cached(path);
	const d = decodeBytes(bytes);
	const real = truth(bytes, expected);
	const ok = real !== undefined && d.text === real;
	// The detector was tuned on the training texts: they flatter it.
	const t = tally.get(part) ?? { right: 0, possible: 0 };
	if (real !== undefined) t.possible++;
	if (ok) t.right++;
	tally.set(part, t);
	const second = d.candidates?.[1];
	let verdict = real !== undefined ? 'MISS' : 'n/a ';
	if (ok) verdict = 'ok  ';
	rows.push(
		[
			verdict,
			`${expected}/${lang}/${part}`.padEnd(32),
			`${d.by} ${d.encoding}`.padEnd(22),
			d.candidates?.[0]
				? `${d.candidates[0].confidence}${d.candidates[0].lang ? ` ${d.candidates[0].lang}` : ''}`
				: '',
			second ? `then ${second.encoding} ${second.confidence}` : ''
		].join('  ')
	);
}
console.log(rows.sort().join('\n'));
console.log('\nRead right, of the texts in encodings the browser can decode:');
for (const [part, t] of tally)
	console.log(`  ${part}: ${t.right} of ${t.possible}`);
console.log(
	'n/a: an encoding the browser cannot decode, so no guess can be right'
);
