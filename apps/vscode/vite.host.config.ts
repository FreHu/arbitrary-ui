// Builds the extension host's code into build/extension.cjs: Node, CommonJS, `vscode` left to
// VS Code, the workspace packages bundled in (they ship as TypeScript source). Also writes
// build/hints.schema.json, which package.json's jsonValidation points `*.hints.json` at.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { hintsSchemaJson } from '../../scripts/hints-schema.ts';
import { shippedLicenses } from '../../scripts/licenses.ts';

/** Emits the schema as the code has it, with what the shipped plugins add, so it can't go stale. */
const hintsSchema: Plugin = {
	name: 'hints-schema',
	async generateBundle() {
		this.emitFile({
			type: 'asset',
			fileName: 'hints.schema.json',
			source: await hintsSchemaJson()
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
