// Builds the Host half into build/index.js, one Node ESM file.
import { defineConfig } from 'vite';
import { appPlugins, nodeBundle } from '../../scripts/vite-common.ts';

export default defineConfig({
	...nodeBundle({
		dir: import.meta.dirname,
		entry: 'src/host.ts',
		format: 'es',
		fileName: 'index.js'
	}),
	plugins: appPlugins({ icons: false, server: true, asClient: true })
});
