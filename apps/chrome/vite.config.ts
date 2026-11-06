// Builds the browser extension into build/extension: load that folder as an unpacked extension.
// `npm run dev:extension` rebuilds on change, and the loaded extension reloads itself.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { shippedLicenses } from '../../scripts/licenses.ts';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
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

export default defineConfig({
	root: import.meta.dirname,
	// Extension pages load files relative to themselves.
	base: './',
	plugins: [
		shippedLicenses(),
		// The panel renders the same components, so it resolves the same icons.
		Icons({ compiler: 'svelte' }),
		tailwindcss(),
		svelte({ compilerOptions: { runes: true } }),
		devReload()
	],
	build: {
		outDir,
		emptyOutDir: true,
		rollupOptions: {
			input: [
				join(import.meta.dirname, 'sidepanel.html'),
				join(import.meta.dirname, 'devtools.html'),
				join(import.meta.dirname, 'panel.html')
			]
		}
	}
});
