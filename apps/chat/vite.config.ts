// Builds the page a chat shows a data file in: one script and one stylesheet, which `arbitrary-ui mcp` carries
// (page.ts). Left out, as in the Orca plugin, for the page to stay under the size a chat app takes: the bundled fonts,
// and exifr, which reads photos.
import { join } from 'node:path';
import { defineConfig } from 'vite';
import { appPlugins, iifeBundle } from '../../scripts/vite-common.ts';

export default defineConfig({
	...iifeBundle({
		dir: import.meta.dirname,
		entry: 'src/main.ts',
		name: 'arbitraryUiChat',
		fileName: 'chat.js',
		cssFileName: 'chat'
	}),
	plugins: appPlugins(),
	resolve: {
		alias: [
			{
				find: /^@fontsource-variable\/(inter|jetbrains-mono)$/,
				replacement: join(
					import.meta.dirname,
					'../vscode/src/webview/no-fonts.css'
				)
			},
			{
				find: /^exifr\/dist\/full\.esm\.mjs$/,
				replacement: join(import.meta.dirname, '../orca/src/no-exif.ts')
			}
		]
	}
});
