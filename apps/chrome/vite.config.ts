// Builds the browser extension into build/extension: load that folder as an unpacked extension.
// `--mode devtools` builds the DevTools tab alone into build/extension-devtools.
// `npm run dev` here (`npm run dev:extension` from the repository's root) rebuilds on change, and
// the loaded extension reloads itself.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { shippedLicenses } from '../../scripts/licenses.ts';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import Icons from 'unplugin-icons/vite';
import { defineConfig, type Plugin } from 'vite';

const outDir = join(import.meta.dirname, 'build', 'extension');
const publicDir = join(import.meta.dirname, 'public');

/**
 * In watch mode, writes dev-build.txt after each build; the extension polls it and reloads when
 * it changes (see public/dev-reload.js). A normal build writes none, so nothing polls for long.
 */
function devReload(): Plugin {
	return {
		name: 'extension-dev-reload',
		buildStart() {
			// Rollup only watches imported modules; the copied scripts and manifest count too.
			if (this.meta.watchMode)
				for (const f of readdirSync(publicDir))
					this.addWatchFile(join(publicDir, f));
		},
		writeBundle() {
			if (!this.meta.watchMode) return;
			// Content scripts and the manifest need a full extension reload; the panel only its page.
			const scripts = createHash('sha1');
			for (const f of readdirSync(publicDir).sort())
				scripts.update(readFileSync(join(publicDir, f)));
			const stamp = { built: Date.now(), scripts: scripts.digest('hex') };
			writeFileSync(join(outDir, 'dev-build.txt'), JSON.stringify(stamp));
		}
	};
}

/** Lists what only the side panel needs: its page, and the scripts that read a page for it. */
const SIDE_PANEL_ONLY = ['hook.js', 'relay.js', 'background.js'];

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
			const { manifest_version, name, version, devtools_page } = JSON.parse(
				readFileSync(file, 'utf8')
			);
			const manifest = {
				manifest_version,
				name: `${name} (DevTools)`,
				version,
				description:
					'Shows the JSON a page loads as tables, lists and objects, in a DevTools tab.',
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
		plugins: [
			shippedLicenses(),
			// The panel renders the same components, so it resolves the same icons.
			Icons({ compiler: 'svelte' }),
			svelte({ compilerOptions: { runes: true } }),
			devtools ? devtoolsOnly(dir) : devReload()
		],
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
