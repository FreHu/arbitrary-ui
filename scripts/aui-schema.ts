// Gives the options schema as defined in the code, with what the shipped plugins add, for a build that writes
// it out (the command line's assets, the VS Code extension's jsonValidation file), and the options table
// docs/aui-options.csv made from it. Run directly, it writes that table.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runnerImport, type Plugin } from 'vite';
import { repoRoot } from './lib/run.ts';
import { componentPlugins } from './vite-common.ts';

/** Stubs stylesheets imported by the shipped plugins' components: nothing, where only their names count. */
const noStyles: Plugin = {
	name: 'no-styles',
	enforce: 'pre',
	resolveId: (id) => (id.endsWith('.css') ? '\0no-styles' : undefined),
	load: (id) => (id === '\0no-styles' ? '' : undefined)
};

/**
 * Loads the shipped plugins' schema module. Installing the plugins loads their components: Svelte and its
 * icons compile them, styles left out.
 */
async function shippedSchema() {
	const { module } = await runnerImport<
		typeof import('@arbitrary-ui/shipped/aui-schema')
	>('@arbitrary-ui/shipped/aui-schema', {
		configFile: false,
		plugins: [noStyles, ...componentPlugins()]
	});
	return module;
}

/** Gives the schema as JSON text. */
export async function auiSchemaJson(): Promise<string> {
	return `${JSON.stringify((await shippedSchema()).auiSchema(), null, 2)}\n`;
}

if (import.meta.main) {
	const table = join(repoRoot, 'docs/aui-options.csv');
	writeFileSync(table, (await shippedSchema()).auiOptionsCsv());
	console.log(`Wrote ${table}`);
}
