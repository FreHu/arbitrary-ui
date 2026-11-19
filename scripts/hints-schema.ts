// Gives the hints schema as the code has it, with what the shipped plugins add, for a build that writes
// it out (the command line's assets, the VS Code extension's jsonValidation file).
import { svelte } from '@sveltejs/vite-plugin-svelte';
import Icons from 'unplugin-icons/vite';
import { runnerImport, type Plugin } from 'vite';

/** Stubs stylesheets imported by the shipped plugins' components: nothing, where only their names count. */
const noStyles: Plugin = {
	name: 'no-styles',
	enforce: 'pre',
	resolveId: (id) => (id.endsWith('.css') ? '\0no-styles' : undefined),
	load: (id) => (id === '\0no-styles' ? '' : undefined)
};

/**
 * Gives the schema as JSON text. Installing the plugins loads their components: Svelte and its icons
 * compile them, styles left out.
 */
export async function hintsSchemaJson(): Promise<string> {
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
	return `${JSON.stringify(module.hintsSchema(), null, 2)}\n`;
}
