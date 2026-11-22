// Builds the command into build/cli.mjs: Node, one file, the workspace packages bundled in (they
// ship as TypeScript source, and core's runes modules need Svelte's compiler). The export
// renderer (`npm run build:export`) and the hints schema go in as text, as they are at build.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { hintsSchemaJson } from '../../scripts/hints-schema.ts';
import { appPlugins, nodeBundle } from '../../scripts/vite-common.ts';
import { RUNTIME_FILES } from '../web/src/export/runtime-files.ts';

const RUNTIME_DIR = join(import.meta.dirname, '..', 'web', 'static', 'export');
const ID = 'virtual:cli-assets';

/**
 * Provides `virtual:cli-assets`: the renderer an exported page inlines, and the hints schema. The
 * renderer's own notices and SBOM go beside the command's, since its packages ship in it too.
 */
const cliAssets: Plugin = {
	name: 'cli-assets',
	resolveId: (id) => (id === ID ? `\0${ID}` : undefined),
	async load(id) {
		if (id !== `\0${ID}`) return;
		const file = (f: string) => {
			const path = join(RUNTIME_DIR, f);
			if (!existsSync(path))
				this.error(`${path} is missing: run npm run build:export first.`);
			return readFileSync(path, 'utf8');
		};
		const runtime = {
			js: file(RUNTIME_FILES.js),
			css: file(RUNTIME_FILES.css)
		};
		return `export const runtime = ${JSON.stringify(runtime)};
export const hintsSchema = ${JSON.stringify(await hintsSchemaJson())};`;
	},
	generateBundle() {
		for (const f of ['THIRD-PARTY-NOTICES.txt', 'sbom.cdx.json'])
			this.emitFile({
				type: 'asset',
				fileName: `export-renderer/${f}`,
				source: readFileSync(join(RUNTIME_DIR, f), 'utf8')
			});
	}
};

export default defineConfig({
	...nodeBundle({
		dir: import.meta.dirname,
		entry: 'src/cli.ts',
		format: 'es',
		fileName: 'cli.mjs',
		banner: '#!/usr/bin/env node'
	}),
	plugins: appPlugins({
		icons: false,
		server: true,
		before: [cliAssets]
	})
});
