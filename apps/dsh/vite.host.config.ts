// Builds the Host half into build/index.js, one Node ESM file.
import { join } from 'node:path';
import { defineConfig } from 'vite';
import { appPlugins, nodeBundle } from '../../scripts/vite-common.ts';

export default defineConfig({
	...nodeBundle({
		dir: import.meta.dirname,
		entry: 'src/host.ts',
		format: 'es',
		fileName: 'index.js'
	}),
	plugins: appPlugins({ icons: false, server: true, asClient: true }),
	resolve: {
		alias: [
			{
				// Guesses an encoding: src/text.ts has refused what isn't UTF-8 before core decodes it.
				find: /^chardet$/,
				replacement: join(
					import.meta.dirname,
					'..',
					'orca',
					'src',
					'no-chardet.ts'
				)
			}
		]
	}
});
