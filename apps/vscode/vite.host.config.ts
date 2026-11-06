// Builds the extension host's code into build/extension.cjs: Node, CommonJS, `vscode` left to
// VS Code, the workspace packages bundled in (they ship as TypeScript source). Also writes
// build/hints.schema.json, which package.json's jsonValidation points `*.hints.json` at.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { join } from 'node:path';
import { defineConfig, runnerImport, type Plugin } from 'vite';
import { shippedLicenses } from '../../scripts/licenses.ts';

/** The schema as the code has it, so it can't go stale. Svelte compiles core's runes modules. */
const hintsSchema: Plugin = {
	name: 'hints-schema',
	async generateBundle() {
		const { module } = await runnerImport<
			typeof import('@arbitrary-ui/core/infer/hints')
		>('@arbitrary-ui/core/infer/hints', {
			configFile: false,
			plugins: [svelte({ compilerOptions: { runes: true } })]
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
	plugins: [shippedLicenses({ server: true }), hintsSchema],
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
