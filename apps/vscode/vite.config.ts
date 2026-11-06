// Builds what runs inside the preview webview into build/webview: one script and one stylesheet,
// fonts inlined. The extension host's own code is vite.host.config.ts.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { shippedLicenses } from '../../scripts/licenses.ts';
import { join } from 'node:path';
import Icons from 'unplugin-icons/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	root: import.meta.dirname,
	plugins: [
		shippedLicenses(),
		Icons({ compiler: 'svelte' }),
		tailwindcss(),
		svelte({ compilerOptions: { runes: true } })
	],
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
