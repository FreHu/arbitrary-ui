// Builds <arbitrary-ui> into build/: one script, its stylesheet and fonts inside it, nothing to
// fetch. The demo page beside it (demo/) is copied in as it is.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { shippedLicenses } from '../../scripts/licenses.ts';
import { join } from 'node:path';
import Icons from 'unplugin-icons/vite';
import { defineConfig, type Plugin } from 'vite';

/**
 * The charts import palette.css for its colours, which a page build emits as a file of its own:
 * element.css holds it already, inside the shadow root, where a stylesheet beside the script
 * wouldn't reach.
 */
const paletteInSheet: Plugin = {
	name: 'palette-in-sheet',
	enforce: 'pre',
	transform: (_, id) => (/[\\/]palette\.css$/.test(id) ? '' : undefined)
};

export default defineConfig({
	root: import.meta.dirname,
	publicDir: join(import.meta.dirname, 'demo'),
	plugins: [
		shippedLicenses(),
		paletteInSheet,
		Icons({ compiler: 'svelte' }),
		tailwindcss(),
		// Components' own styles go where each is mounted, the shadow root, not into a file.
		svelte({ compilerOptions: { runes: true, css: 'injected' } })
	],
	build: {
		outDir: join(import.meta.dirname, 'build'),
		emptyOutDir: true,
		assetsInlineLimit: Number.POSITIVE_INFINITY,
		lib: {
			entry: join(import.meta.dirname, 'src', 'main.ts'),
			// A classic script runs from a page opened as a file too, where a module is refused.
			formats: ['iife'],
			name: 'arbitraryUiElement',
			fileName: () => 'arbitrary-ui.js'
		}
	}
});
