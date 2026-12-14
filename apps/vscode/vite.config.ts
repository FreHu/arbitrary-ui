// Builds what runs inside the preview webview into build/webview: an ES module, the code it loads only
// when needed (markdown's live editing, CodeMirror) split into chunks/, and one stylesheet. The
// bundled fonts are left out (the preview reads in VS Code's). The extension host's own code is
// vite.host.config.ts.
import { join } from 'node:path';
import { defineConfig } from 'vite';
import { appPlugins } from '../../scripts/vite-common.ts';

const dir = import.meta.dirname;

export default defineConfig({
	root: dir,
	plugins: appPlugins(),
	resolve: {
		alias: [
			{
				find: /^@fontsource-variable\/(inter|jetbrains-mono)$/,
				replacement: join(dir, 'src', 'webview', 'no-fonts.css')
			}
		]
	},
	build: {
		outDir: join(dir, 'build', 'webview'),
		emptyOutDir: true,
		assetsInlineLimit: Number.POSITIVE_INFINITY,
		cssCodeSplit: false,
		modulePreload: false,
		rollupOptions: {
			input: join(dir, 'src', 'webview', 'main.ts'),
			preserveEntrySignatures: false,
			output: {
				format: 'es',
				entryFileNames: 'webview.js',
				chunkFileNames: 'chunks/[name]-[hash].js',
				assetFileNames: (asset) =>
					asset.names.some((n) => n.endsWith('.css'))
						? 'webview.css'
						: 'assets/[name]-[hash][extname]'
			}
		}
	}
});
