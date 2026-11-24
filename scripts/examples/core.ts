// Core's schema inference and hint formatting, for the generator: they run on Svelte's runes, so
// they load through Vite.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { runnerImport } from 'vite';

// Writes a JSON Schema from data, as `arbitrary-ui infer-schema` does.
export const { schemaFromData } = (
	await runnerImport<
		typeof import('../../packages/core/src/infer/schema-from-data.ts')
	>('./packages/core/src/infer/schema-from-data.ts', {
		configFile: false,
		logLevel: 'silent',
		plugins: [svelte({ compilerOptions: { runes: true } })]
	})
).module;

// A hint per line, as the app writes them (hints-edit.ts).
export const { formatHints } = (
	await runnerImport<
		typeof import('../../packages/core/src/infer/hints-edit.ts')
	>('./packages/core/src/infer/hints-edit.ts', {
		configFile: false,
		logLevel: 'silent'
	})
).module;
