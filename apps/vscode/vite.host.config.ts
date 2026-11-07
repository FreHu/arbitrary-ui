// Builds the extension host's code into build/extension.cjs: Node, CommonJS, `vscode` left to
// VS Code, the workspace packages bundled in (they ship as TypeScript source). Also writes
// build/hints.schema.json, which package.json's jsonValidation points `*.hints.json` at.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { join } from 'node:path';
import Icons from 'unplugin-icons/vite';
import { defineConfig, runnerImport, type Plugin } from 'vite';
import { shippedLicenses } from '../../scripts/licenses.ts';

/** Stylesheets imported by the shipped plugins' components: nothing, where only their names count. */
const noStyles: Plugin = {
	name: 'no-styles',
	enforce: 'pre',
	resolveId: (id) => (id.endsWith('.css') ? '\0no-styles' : undefined),
	load: (id) => (id === '\0no-styles' ? '' : undefined)
};

/**
 * The schema as the code has it, with what the shipped plugins add, so it can't go stale.
 * Installing them loads their components: Svelte and its icons compile them, styles left out.
 */
const hintsSchema: Plugin = {
	name: 'hints-schema',
	async generateBundle() {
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
		this.emitFile({
			type: 'asset',
			fileName: 'hints.schema.json',
			source: JSON.stringify(module.HINTS_SCHEMA, null, 2)
		});
	}
};

export default defineConfig({
	root: import.meta.dirname,
	// Svelte compiles the runes modules core's words reach the host through (`language.svelte.ts`).
	plugins: [
		shippedLicenses({ server: true }),
		svelte({ compilerOptions: { runes: true } }),
		hintsSchema
	],
	ssr: { noExternal: true },
	build: {
		outDir: join(import.meta.dirname, 'build'),
		emptyOutDir: false,
		ssr: join(import.meta.dirname, 'src', 'extension.ts'),
		target: 'node20',
		rollupOptions: {
			external: ['vscode'],
			output: { format: 'cjs', entryFileNames: 'extension.cjs' }
		}
	}
});
