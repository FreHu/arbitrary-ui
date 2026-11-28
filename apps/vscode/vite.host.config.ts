// Builds the extension host's code into build/extension.cjs: Node, CommonJS, `vscode` left to
// VS Code, the workspace packages bundled in (they ship as TypeScript source). Also writes
// build/aui.schema.json, which package.json's jsonValidation points aui files (`*.aui.json`, `aui.json`) at.
import { defineConfig, type Plugin } from 'vite';
import { auiSchemaJson } from '../../scripts/aui-schema.ts';
import { appPlugins, nodeBundle } from '../../scripts/vite-common.ts';

/** Emits the schema as defined in the code, with what the shipped plugins add, so it can't go stale. */
const auiSchema: Plugin = {
	name: 'aui-schema',
	async generateBundle() {
		this.emitFile({
			type: 'asset',
			fileName: 'aui.schema.json',
			source: await auiSchemaJson()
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
	plugins: [...appPlugins({ icons: false, server: true }), auiSchema]
});
