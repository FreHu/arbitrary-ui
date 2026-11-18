// Builds what runs inside the preview webview into build/webview: one script and one stylesheet.
// The bundled fonts are left out (the preview reads in VS Code's). The extension host's own code is
// vite.host.config.ts.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { shippedLicenses } from '../../scripts/licenses.ts';
import { join } from 'node:path';
import Icons from 'unplugin-icons/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	root: import.meta.dirname,
	plugins: [
		shippedLicenses(),
		Icons({ compiler: 'svelte' }),
		svelte({ compilerOptions: { runes: true } })
	],
	resolve: {
		alias: [
			{
				find: /^@fontsource-variable\/(inter|jetbrains-mono)$/,
				replacement: join(import.meta.dirname, 'src', 'webview', 'no-fonts.css')
			}
		]
	},
	build: {
		outDir: join(import.meta.dirname, 'build', 'webview'),
		emptyOutDir: true,
		assetsInlineLimit: Number.POSITIVE_INFINITY,
		cssCodeSplit: false,
		lib: {
			entry: join(import.meta.dirname, 'src', 'webview', 'main.ts'),
			formats: ['iife'],
			name: 'arbitraryUi',
			fileName: () => 'webview.js',
			cssFileName: 'webview'
		}
	}
});
