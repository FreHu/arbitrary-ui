// Builds what runs inside the preview webview into build/webview: one script and one stylesheet.
// The bundled fonts are left out (the preview reads in VS Code's). The extension host's own code is
// vite.host.config.ts.
import { join } from 'node:path';
import { defineConfig } from 'vite';
import { appPlugins, iifeBundle } from '../../scripts/vite-common.ts';

export default defineConfig({
	...iifeBundle({
		dir: import.meta.dirname,
		entry: 'src/webview/main.ts',
		name: 'arbitraryUi',
		fileName: 'webview.js',
		cssFileName: 'webview',
		outDir: 'build/webview'
	}),
	plugins: appPlugins(),
	resolve: {
		alias: [
			{
				find: /^@fontsource-variable\/(inter|jetbrains-mono)$/,
				replacement: join(import.meta.dirname, 'src', 'webview', 'no-fonts.css')
			}
		]
	}
});
