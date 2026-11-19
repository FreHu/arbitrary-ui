// Builds the renderer an exported page carries inline (see @arbitrary-ui/viewer/export/page) into
// static/export: one script and one stylesheet, fonts and images inlined, nothing to fetch.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { shippedLicenses } from '../../scripts/licenses.ts';
import { join } from 'node:path';
import Icons from 'unplugin-icons/vite';
import { defineConfig, type Plugin } from 'vite';
import { RUNTIME_FILES, RUNTIME_NAME } from './src/export/runtime-files.ts';

/** Leaves the bundled catalogs out: an exported page carries its own language's messages (see page.ts). */
const noBundledCatalogs: Plugin = {
	name: 'no-bundled-catalogs',
	enforce: 'pre',
	load: (id) => (/[\\/]i18n[\\/][a-z-]+\.json$/.test(id) ? '{}' : undefined)
};

export default defineConfig({
	plugins: [
		shippedLicenses(),
		noBundledCatalogs,
		Icons({ compiler: 'svelte' }),
		svelte({ compilerOptions: { runes: true } })
	],
	build: {
		outDir: join(import.meta.dirname, 'static', 'export'),
		emptyOutDir: true,
		assetsInlineLimit: Number.POSITIVE_INFINITY,
		cssCodeSplit: false,
		lib: {
			entry: join(import.meta.dirname, 'src', 'export', 'main.ts'),
			formats: ['iife'],
			name: 'arbitraryUi',
			fileName: () => RUNTIME_FILES.js,
			cssFileName: RUNTIME_NAME
		}
	}
});
