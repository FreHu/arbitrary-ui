// Builds the command into build/cli.mjs: Node, one file, the workspace packages bundled in (they
// ship as TypeScript source, and core's runes modules need Svelte's compiler). The export
// renderer (`npm run build:export`) and the hints schema go in as text, as they are at build.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Icons from 'unplugin-icons/vite';
import { defineConfig, runnerImport, type Plugin } from 'vite';
import { shippedLicenses } from '../../scripts/licenses.ts';
import { RUNTIME_FILES } from '../web/src/export/runtime-files.ts';

const RUNTIME_DIR = join(import.meta.dirname, '..', 'web', 'static', 'export');
const ID = 'virtual:cli-assets';

/** Stylesheets imported by the shipped plugins' components: nothing, where only their names count. */
const noStyles: Plugin = {
	name: 'no-styles',
	enforce: 'pre',
	resolveId: (id) => (id.endsWith('.css') ? '\0no-styles' : undefined),
	load: (id) => (id === '\0no-styles' ? '' : undefined)
};

/** The schema with what the shipped plugins add: installing them loads their components. */
async function hintsSchema(): Promise<string> {
	const { module } = await runnerImport<
		typeof import('@arbitrary-ui/shipped/hints-schema')
	>('@arbitrary-ui/shipped/hints-schema', {
		configFile: false,
		plugins: [
			noStyles,
			Icons({ compiler: 'svelte' }),
			svelte({ compilerOptions: { runes: true } })
		]
	});
	return `${JSON.stringify(module.HINTS_SCHEMA, null, 2)}\n`;
}

/**
 * `virtual:cli-assets`: the renderer an exported page inlines, and the hints schema. The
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
export const hintsSchema = ${JSON.stringify(await hintsSchema())};`;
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
	root: import.meta.dirname,
	plugins: [
		shippedLicenses({ server: true }),
		cliAssets,
		svelte({ compilerOptions: { runes: true } })
	],
	ssr: { noExternal: true },
	build: {
		outDir: join(import.meta.dirname, 'build'),
		emptyOutDir: true,
		ssr: join(import.meta.dirname, 'src', 'cli.ts'),
		target: 'node20',
		rollupOptions: {
			output: {
				format: 'es',
				entryFileNames: 'cli.mjs',
				banner: '#!/usr/bin/env node'
			}
		}
	}
});
