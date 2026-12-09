// App build (not library mode) for <arbitrary-ui>: bundles styles/workers, lazy-loads chunks/ and unicode-range fonts.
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
