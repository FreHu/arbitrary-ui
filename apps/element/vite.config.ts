// Builds <arbitrary-ui> into build/ as an ES module, arbitrary-ui.js (`<script type="module">`), its
// stylesheet and workers inside it, nothing fetched from elsewhere:
// - what only some documents need, such as the math renderer, loads when one does, from chunks/;
// - its fonts are files in assets/, which the browser fetches by the alphabets a page uses (their
//   `unicode-range`), and not at all for a page that sets fonts of its own.
// An app build, not library mode, which inlines every asset; `base: './'` makes each file's address
// relative to the script, wherever the folder is hosted. The demo page beside them (demo/) is copied
// in as it is.
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { appPlugins } from '../../scripts/vite-common.ts';

/**
 * Inlines the palette: the charts import palette.css for its colors, which a page build emits as a file of its own:
 * element.css holds it already, inside the shadow root, where a stylesheet beside the script
 * wouldn't reach.
 */
const paletteInSheet: Plugin = {
	name: 'palette-in-sheet',
	enforce: 'pre',
	transform: (_, id) => (/[\\/]palette\.css$/.test(id) ? '' : undefined)
};

// `--mode site` builds the script the web app's site serves (apps/web's build:tag): without the demo page.
export default defineConfig(({ mode }) => ({
	root: import.meta.dirname,
	base: './',
	publicDir: mode === 'site' ? false : join(import.meta.dirname, 'demo'),
	build: {
		outDir: join(import.meta.dirname, 'build'),
		emptyOutDir: true,
		// Fonts are files; everything else small enough stays inside.
		assetsInlineLimit: (file: string) => !file.endsWith('.woff2'),
		cssCodeSplit: false,
		rollupOptions: {
			input: join(import.meta.dirname, 'src/main.ts'),
			// Keeps the script's own side effect (defining the tag) with nothing exported.
			preserveEntrySignatures: 'strict',
			output: {
				entryFileNames: 'arbitrary-ui.js',
				chunkFileNames: 'chunks/[name]-[hash].js',
				assetFileNames: 'assets/[name]-[hash][extname]'
			}
		}
	},
	plugins: appPlugins({
		before: [paletteInSheet],
		// Components' own styles go where each is mounted, the shadow root, not into a file.
		compilerOptions: { css: 'injected' }
	})
}));
