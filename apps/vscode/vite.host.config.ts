// Builds the extension host's code into build/extension.cjs: Node, CommonJS, `vscode` left to
// VS Code, the workspace packages bundled in (they ship as TypeScript source). Also writes
// build/hints.schema.json, which package.json's jsonValidation points `*.hints.json` at.
import { defineConfig, type Plugin } from 'vite';
import { hintsSchemaJson } from '../../scripts/hints-schema.ts';
import { appPlugins, nodeBundle } from '../../scripts/vite-common.ts';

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
	...nodeBundle({
		dir: import.meta.dirname,
		entry: 'src/extension.ts',
		format: 'cjs',
		fileName: 'extension.cjs',
		external: ['vscode'],
		emptyOutDir: false
	}),
	// Svelte compiles the runes modules core's words reach the host through (`language.svelte.ts`).
	plugins: [...appPlugins({ icons: false, server: true }), hintsSchema]
});
