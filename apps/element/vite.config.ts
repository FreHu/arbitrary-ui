// Builds <arbitrary-ui> into build/ as an ES module, arbitrary-ui.js (`<script type="module">`), its
// stylesheet, fonts and workers inside it, nothing fetched from elsewhere. What only some documents
// need, such as the math renderer, loads when one does, from chunks/ beside it. The demo page beside
// them (demo/) is copied in as it is.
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
	publicDir: mode === 'site' ? false : join(import.meta.dirname, 'demo'),
	build: {
		outDir: join(import.meta.dirname, 'build'),
		emptyOutDir: true,
		assetsInlineLimit: Number.POSITIVE_INFINITY,
		cssCodeSplit: false,
		lib: {
			entry: join(import.meta.dirname, 'src/main.ts'),
			formats: ['es'],
			fileName: () => 'arbitrary-ui.js'
		},
		rollupOptions: {
			// Library mode leaves an ES build's whitespace for a bundler to minify; this one ships to pages as it is.
			output: { chunkFileNames: 'chunks/[name]-[hash].js', minify: true }
		}
	},
	plugins: appPlugins({
		before: [paletteInSheet],
		// Components' own styles go where each is mounted, the shadow root, not into a file.
		compilerOptions: { css: 'injected' }
	})
}));
