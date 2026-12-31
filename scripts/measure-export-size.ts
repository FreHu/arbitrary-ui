/**
 * Builds the renderer an exported page carries (apps/web/vite.export.config.ts) into a temporary
 * folder and says where its bytes go: the script by package and by largest module, the
 * stylesheet split into inlined fonts and images versus rules.
 *
 *   node scripts/measure-export-size.ts
 *
 * Given data files, exports each with the built command line instead and says what its page holds, in
 * bytes: `CLI=` names another build to compare with, `--` passes the rest on to `export`.
 *
 *   npm run build:cli
 *   node scripts/measure-export-size.ts orders.csv report.md [-- --fonts system]
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { minifySync } from 'rolldown/utils';
import { build, type Plugin } from 'vite';
import { RUNTIME_FILES } from '../apps/web/src/export/runtime-files.ts';
import { repoRoot } from './lib/run.ts';

/** Prints the bytes of each file's exported page, as CSV: all of it, then by the element that holds them. */
function pageSizes(files: string[], flags: string[]) {
	const cli = process.env.CLI ?? join(repoRoot, 'apps/cli/build/cli.mjs');
	console.log('file,page,code,styles,fonts,document,rest');
	for (const file of files) {
		const html = execFileSync(
			process.execPath,
			[cli, 'export', file, '-o', '-', ...flags],
			{ encoding: 'utf8', maxBuffer: 1e9, stdio: ['ignore', 'pipe', 'inherit'] }
		);
		const inside = (id: string) =>
			Buffer.byteLength(
				new RegExp(`<(style|script)[^>]* id="${id}">([^]*?)</\\1`).exec(
					html
				)?.[2] ?? ''
			);
		const page = Buffer.byteLength(html);
		const parts = ['au-code', 'au-css', 'au-fonts', 'au-doc'].map(inside);
		const rest = parts.reduce((n, part) => n - part, page);
		console.log([basename(file), page, ...parts, rest].join(','));
	}
}

const args = process.argv.slice(2);
const end = args.includes('--') ? args.indexOf('--') : args.length;
if (end > 0) {
	pageSizes(args.slice(0, end), args.slice(end + 1));
	process.exit();
}

const config = join(repoRoot, 'apps', 'web', 'vite.export.config.ts');
const outDir = mkdtempSync(join(tmpdir(), 'arbitrary-ui-export-size-'));

/** Holds each module's size in the bundle, minified on its own: close to its share of runtime.js. */
const modules: [string, number][] = [];
const measure: Plugin = {
	name: 'measure-modules',
	generateBundle(_, bundle) {
		for (const out of Object.values(bundle))
			if (out.type === 'chunk')
				for (const [id, m] of Object.entries(out.modules))
					if (m.code)
						modules.push([id, minifySync('m.js', m.code).code.length]);
	}
};

await build({
	configFile: config,
	logLevel: 'warn',
	plugins: [measure],
	build: { outDir, emptyOutDir: true }
});

const kb = (n: number) => `${(n / 1024).toFixed(1).padStart(7)} KB`;
/** Names the owner of a module: `node_modules/@scope/name/…` → `@scope/name`; our own files by their workspace folder. */
function owner(id: string): string {
	const path = id.replaceAll('\\', '/').replace(/^\0/, '');
	const dep = /node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(path);
	if (dep) return dep[1];
	const own = /(packages\/[^/]+|apps\/[^/]+)\/src\/([^/]+)/.exec(path);
	return own ? `${own[1]}/${own[2]}` : path.slice(-60);
}

const js = readFileSync(join(outDir, RUNTIME_FILES.js), 'utf8');
const css = readFileSync(join(outDir, RUNTIME_FILES.css), 'utf8');
const total = modules.reduce((n, [, size]) => n + size, 0);
console.log(
	`runtime.js  ${kb(js.length)}  (modules minified one by one: ${kb(total).trim()})`
);
const byOwner = new Map<string, number>();
for (const [id, size] of modules)
	byOwner.set(owner(id), (byOwner.get(owner(id)) ?? 0) + size);
for (const [name, size] of [...byOwner]
	.sort((a, b) => b[1] - a[1])
	.slice(0, 20))
	console.log(
		`  ${kb(size)}  ${((size / total) * 100).toFixed(0).padStart(3)}%  ${name}`
	);
console.log('\n  largest modules:');
for (const [id, size] of modules.sort((a, b) => b[1] - a[1]).slice(0, 15))
	console.log(
		`  ${kb(size)}  ${id.replaceAll('\\', '/').split('/').slice(-3).join('/')}`
	);

const dataUris = [...css.matchAll(/url\((["']?)data:([^;,]+)[^)]*\)/g)];
const inlined = new Map<string, number>();
for (const m of dataUris)
	inlined.set(m[2], (inlined.get(m[2]) ?? 0) + m[0].length);
const inlinedTotal = [...inlined.values()].reduce((a, b) => a + b, 0);
console.log(`\nruntime.css ${kb(css.length)}`);
for (const [type, size] of inlined)
	console.log(
		`  ${kb(size)}  ${type} (${dataUris.filter((m) => m[2] === type).length} inlined)`
	);
console.log(`  ${kb(css.length - inlinedTotal)}  rules`);
console.log('\n  fonts:');
for (const face of css.matchAll(/@font-face\{[^}]*\}/g)) {
	const family = /font-family:([^;]+)/.exec(face[0])?.[1];
	const range = /unicode-range:([^;}]+)/.exec(face[0])?.[1] ?? '';
	console.log(`  ${kb(face[0].length)}  ${family}  ${range.slice(0, 50)}`);
}

rmSync(outDir, { recursive: true, force: true });
