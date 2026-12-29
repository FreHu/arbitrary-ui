// Builds the browser extension into build/extension: load that folder as an unpacked extension.
// `--mode devtools` builds the DevTools tab alone into build/extension-devtools.
// `npm run dev` here (`npm run dev:extension` from the repository's root) rebuilds on change, and
// the loaded extension reloads itself.
import { createHash } from 'node:crypto';
import {
	copyFileSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { basename, join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { appPlugins } from '../../scripts/vite-common.ts';

const outDir = join(import.meta.dirname, 'build', 'extension');
const publicDir = join(import.meta.dirname, 'public');
const reloader = join(import.meta.dirname, 'dev-reload.js');

/**
 * In watch mode alone, puts the reloader (dev-reload.js) in the build and has the worker and both
 * panel pages load it, then writes dev-build.txt after each build: the extension polls that and
 * reloads when it changes. No other build holds any of it.
 */
function devReload(): Plugin {
	// Files alone: `public/icons` is a folder.
	const sources = () => [
		reloader,
		...readdirSync(publicDir, { recursive: true, withFileTypes: true })
			.filter((e) => e.isFile())
			.map((e) => join(e.parentPath, e.name))
			.sort()
	];
	return {
		name: 'extension-dev-reload',
		apply: (config) => !!config.build?.watch,
		buildStart() {
			// Rollup only watches imported modules; the copied scripts and manifest count too.
			for (const f of sources()) this.addWatchFile(f);
		},
		transformIndexHtml: {
			order: 'post',
			handler: (_, { filename }) =>
				basename(filename) === 'devtools.html'
					? []
					: [
							{
								tag: 'script',
								attrs: { src: './dev-reload.js' },
								injectTo: 'body'
							}
						]
		},
		writeBundle() {
			copyFileSync(reloader, join(outDir, 'dev-reload.js'));
			// The worker sleeps when idle, so the side panel polls too (it loads the same script).
			// Written from the source each time: a rebuild adds the line once.
			const worker = readFileSync(join(publicDir, 'background.js'), 'utf8');
			writeFileSync(
				join(outDir, 'background.js'),
				`${worker}\nimportScripts('dev-reload.js');\n`
			);
			// Content scripts and the manifest need a full extension reload; the panel only its page.
			const scripts = createHash('sha1');
			for (const f of sources()) scripts.update(readFileSync(f));
			const stamp = { built: Date.now(), scripts: scripts.digest('hex') };
			writeFileSync(join(outDir, 'dev-build.txt'), JSON.stringify(stamp));
		}
	};
}

/** Lists what only the side panel needs: its page, and the scripts that read a page for it. */
const SIDE_PANEL_ONLY = ['hook.js', 'relay.js', 'pick.js', 'background.js'];

/**
 * Builds the DevTools tab alone (`vite build --mode devtools`), for a company whose review allows no
 * extension that can read a page. No side panel, no toolbar button, no script that could go into
 * a page, and a manifest that asks for nothing: the tab reads DevTools' own network log.
 */
function devtoolsOnly(dir: string): Plugin {
	return {
		name: 'extension-devtools-only',
		closeBundle() {
			for (const f of SIDE_PANEL_ONLY) rmSync(join(dir, f), { force: true });
			const file = join(dir, 'manifest.json');
			const { manifest_version, name, version, icons, devtools_page } =
				JSON.parse(readFileSync(file, 'utf8'));
			const manifest = {
				manifest_version,
				name: `${name} (DevTools)`,
				version,
				description:
					'Shows the data a page loads as tables, lists and objects, in a DevTools tab.',
				icons,
				devtools_page
			};
			writeFileSync(file, `${JSON.stringify(manifest, null, '\t')}\n`);
		}
	};
}

export default defineConfig(({ mode }) => {
	const devtools = mode === 'devtools';
	const dir = devtools ? `${outDir}-devtools` : outDir;
	const page = (name: string) => join(import.meta.dirname, name);
	return {
		root: import.meta.dirname,
		// Extension pages load files relative to themselves.
		base: './',
		// The panel renders the same components, so it resolves the same icons.
		plugins: [...appPlugins(), devtools ? devtoolsOnly(dir) : devReload()],
		build: {
			outDir: dir,
			emptyOutDir: true,
			rollupOptions: {
				input: [
					...(devtools ? [] : [page('sidepanel.html')]),
					page('devtools.html'),
					page('panel.html')
				]
			}
		}
	};
});
