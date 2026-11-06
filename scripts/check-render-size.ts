/**
 * What rendering a document to HTML on the server weighs: builds scripts/lib/render-html.ts into
 * one self-contained bundle (Svelte's server renderer and every dependency inlined, minified),
 * renders examples with it and says where the HTML's bytes go, and how much CSS that page needs
 * (Tailwind compiled for its classes only).
 *
 *   node scripts/check-render-size.ts [example under packages/examples/src …]
 */
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { compile } from '@tailwindcss/node';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import Icons from 'unplugin-icons/vite';
import { build } from 'vite';

const root = join(import.meta.dirname, '..');
const examples = process.argv.slice(2);
if (!examples.length)
	examples.push('01-tables/01-orders.json', '01-tables/06-large-table.json');
const outDir = mkdtempSync(join(tmpdir(), 'arbitrary-ui-render-size-'));
const kb = (n: number) => `${(n / 1024).toFixed(1).padStart(6)} KB`;

await build({
	root,
	configFile: false,
	logLevel: 'error',
	plugins: [
		Icons({ compiler: 'svelte' }),
		svelte({ compilerOptions: { runes: true } })
	],
	ssr: { noExternal: true },
	build: {
		ssr: join(import.meta.dirname, 'lib', 'render-html.ts'),
		outDir,
		emptyOutDir: true,
		minify: true,
		rollupOptions: { output: { entryFileNames: 'render.js' } }
	}
});
const bundle = join(outDir, 'render.js');
console.log(`server bundle ${kb(statSync(bundle).size)}`);
const { renderHtml } = (await import(pathToFileURL(bundle).href)) as {
	renderHtml: (value: unknown, settings: unknown) => string;
};

const layout = join(root, 'packages', 'viewer', 'src', 'render', 'layout.css');
const tailwind = await compile(readFileSync(layout, 'utf8'), {
	base: join(root, 'packages', 'viewer', 'src', 'render'),
	onDependency: () => {}
});

for (const example of examples) {
	const text = readFileSync(
		join(root, 'packages', 'examples', 'src', example),
		'utf8'
	);
	const html = renderHtml(JSON.parse(text), {
		hints: {},
		format: { locale: 'en', timeZone: 'UTC' },
		theme: '',
		css: '',
		language: 'en'
	});
	const rows = html.match(/<tr\b/g)?.length ?? 0;
	console.log(
		`\n${example}: data ${kb(text.length).trim()}, html ${kb(html.length).trim()} (gzip ${kb(gzipSync(html).length).trim()}), ${rows} table rows`
	);
	const sum = (re: RegExp) =>
		[...html.matchAll(re)].reduce((n, m) => n + m[0].length, 0);
	for (const [name, n] of [
		['class="…"', sum(/ class="[^"]*"/g)],
		['<!--…-->', sum(/<!--[\s\S]*?-->/g)],
		['<svg>…</svg>', sum(/<svg[\s\S]*?<\/svg>/g)],
		['style="…"', sum(/ style="[^"]*"/g)],
		['data-*="…"', sum(/ data-[\w-]+="[^"]*"/g)],
		['text', sum(/>[^<]+</g)]
	] as const)
		console.log(
			`  ${kb(n)}  ${((n / html.length) * 100).toFixed(0).padStart(3)}%  ${name}`
		);
	const classes = new Set(
		[...html.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/))
	);
	const css = tailwind.build([...classes]);
	console.log(
		`  css for this page ${kb(css.length).trim()}, ${classes.size} classes`
	);
	// The class lists that cost the most over the page: what repeats per row, cell or field.
	const lists = new Map<string, number>();
	for (const m of html.matchAll(/ class="([^"]*)"/g))
		lists.set(m[1], (lists.get(m[1]) ?? 0) + m[0].length);
	for (const [list, n] of [...lists].sort((a, b) => b[1] - a[1]).slice(0, 8))
		console.log(`  ${kb(n)}  ${list.slice(0, 110)}`);
}

rmSync(outDir, { recursive: true, force: true });
