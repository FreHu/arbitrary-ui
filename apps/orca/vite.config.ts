// Builds the Orca plugin into build/: the editor's one script and stylesheet into build/editor,
// beside the manifest and a page per suffix (src/plugin-files.ts). The bundled fonts are left out:
// the editor reads in Orca's. So are exifr, which reads photos, and chardet, which guesses a
// text's encoding: the plugin opens no photos, and Orca gives it text already decoded.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { appPlugins, iifeBundle } from '../../scripts/vite-common.ts';
import { pluginFiles } from './src/plugin-files.ts';

/**
 * Adds the manifest and the editor's pages to the build, from plugin-source.json, and the plugin's
 * README and the images its listing shows (assets/), as they are.
 */
const orcaPlugin = (): Plugin => ({
	name: 'orca-plugin-files',
	generateBundle() {
		const source = join(import.meta.dirname, 'plugin-source.json');
		this.addWatchFile(source);
		const files = pluginFiles(JSON.parse(readFileSync(source, 'utf8')));
		for (const [fileName, text] of Object.entries(files))
			this.emitFile({ type: 'asset', fileName, source: text });
		const copied = [
			'README.md',
			...readdirSync(join(import.meta.dirname, 'assets')).map(
				(name) => `assets/${name}`
			)
		];
		for (const fileName of copied) {
			const path = join(import.meta.dirname, fileName);
			this.addWatchFile(path);
			this.emitFile({ type: 'asset', fileName, source: readFileSync(path) });
		}
	}
});

/**
 * Fails the build when the VS Code webview's host module comes in through the files the two hosts
 * share: it calls acquireVsCodeApi as the page loads, which Orca's frame doesn't have, so the
 * editor would never start.
 */
const withoutVsCodeHost = (): Plugin => ({
	name: 'without-vscode-host',
	load(id) {
		if (/vscode[\\/]src[\\/]webview[\\/]host\.ts$/.test(id))
			this.error(
				`${id} reaches the Orca editor: it needs VS Code's API. Pass what it does in from apps/vscode/src/webview/main.ts instead.`
			);
	}
});

export default defineConfig({
	...iifeBundle({
		dir: import.meta.dirname,
		entry: 'src/main.ts',
		name: 'arbitraryUi',
		fileName: 'editor/aui.js',
		cssFileName: 'editor/aui'
	}),
	plugins: [...appPlugins(), orcaPlugin(), withoutVsCodeHost()],
	resolve: {
		alias: [
			{
				find: /^@fontsource-variable\/(inter|jetbrains-mono)$/,
				replacement: join(
					import.meta.dirname,
					'..',
					'vscode',
					'src',
					'webview',
					'no-fonts.css'
				)
			},
			{
				find: /^exifr\/dist\/full\.esm\.mjs$/,
				replacement: join(import.meta.dirname, 'src', 'no-exif.ts')
			},
			{
				find: /^chardet$/,
				replacement: join(import.meta.dirname, 'src', 'no-chardet.ts')
			}
		]
	}
});
