// Core's schema inference and option formatting, for the generator: they run on Svelte's runes, so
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

// The names of the files beside a data file, as every host reads them (sidecar.ts).
export const { sidecarNames, isAuiFile } = (
	await runnerImport<typeof import('../../packages/core/src/input/sidecar.ts')>(
		'./packages/core/src/input/sidecar.ts',
		{
			configFile: false,
			logLevel: 'silent',
			plugins: [svelte({ compilerOptions: { runes: true } })]
		}
	)
).module;

// An option per line, as the app writes them (aui-edit.ts).
export const { formatAui } = (
	await runnerImport<
		typeof import('../../packages/core/src/infer/aui-edit.ts')
	>('./packages/core/src/infer/aui-edit.ts', {
		configFile: false,
		logLevel: 'silent'
	})
).module;
