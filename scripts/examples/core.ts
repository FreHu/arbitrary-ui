// Core's schema inference and option formatting, for the generator: they run on Svelte's runes, so
// they load through Vite.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { runnerImport } from 'vite';

// Writes a JSON Schema from data, as `arbitrary-ui infer-schema` does.
export const { schemaFromData } = (
	await runnerImport<
		typeof import('../../packages/core/src/infer/schema/schema-from-data.ts')
	>('./packages/core/src/infer/schema/schema-from-data.ts', {
		configFile: false,
		logLevel: 'silent',
		plugins: [svelte({ compilerOptions: { runes: true } })]
	})
).module;

// The names of the files beside a data file, the same for every host (sidecar.ts).
export const { sidecarNames, isAuiFile, isDataFile, FOLDER_AUI } = (
	await runnerImport<typeof import('../../packages/core/src/input/sidecar.ts')>(
		'./packages/core/src/input/sidecar.ts',
		{
			configFile: false,
			logLevel: 'silent',
			plugins: [svelte({ compilerOptions: { runes: true } })]
		}
	)
).module;

// An option per line, as written by the app (aui-edit.ts).
export const { formatAui } = (
	await runnerImport<
		typeof import('../../packages/core/src/infer/aui-edit.ts')
	>('./packages/core/src/infer/aui-edit.ts', {
		configFile: false,
		logLevel: 'silent',
		plugins: [svelte({ compilerOptions: { runes: true } })]
	})
).module;

// Combines files as the app does when they are opened together, for a comparison a page embeds.
export const { combineFiles } = (
	await runnerImport<typeof import('../../packages/core/src/input/combine.ts')>(
		'./packages/core/src/input/combine.ts',
		{
			configFile: false,
			logLevel: 'silent',
			plugins: [svelte({ compilerOptions: { runes: true } })]
		}
	)
).module;

// Reads a data file as the app does (wire.ts), for the fields each category's examples hold.
export const { parseResponse } = (
	await runnerImport<typeof import('../../packages/core/src/infer/wire.ts')>(
		'./packages/core/src/infer/wire.ts',
		{
			configFile: false,
			logLevel: 'silent',
			plugins: [svelte({ compilerOptions: { runes: true } })]
		}
	)
).module;
