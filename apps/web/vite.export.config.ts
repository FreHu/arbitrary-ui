// Builds the renderer an exported page carries inline (see @arbitrary-ui/viewer/export/page) into
// static/export: one script and one stylesheet, fonts and images inlined, nothing to fetch.
import { defineConfig, type Plugin } from 'vite';
import { leftOut } from '../../scripts/left-out.ts';
import { appPlugins, iifeBundle } from '../../scripts/vite-common.ts';
import { RUNTIME_FILES, RUNTIME_NAME } from './src/export/runtime-files.ts';

/** Leaves the bundled catalogs out: an exported page carries its own language's messages (see page.ts). */
const noBundledCatalogs: Plugin = {
	name: 'no-bundled-catalogs',
	enforce: 'pre',
	load: (id) => (/[\\/]i18n[\\/][a-z-]+\.json$/.test(id) ? '{}' : undefined)
};

/**
 * Leaves out what only a host gives a page a way to: an exported page edits nothing, keeps no list of
 * sites, and shows the preview alone (src/export/main.ts passes none of them).
 */
const unreachable = leftOut([
	{
		file: /\/render\/markdown\/live-markdown\.ts$/,
		why: 'the markdown field opens under Edit values'
	},
	{
		file: /\/node_modules\/tldts\//,
		why: 'names the domain to always allow, which a host keeps (WebMedia.allow)'
	},
	{
		file: /\/render\/diagram\/DocumentStructure\.svelte$/,
		why: 'a view a host offers (ViewPicker)'
	},
	{
		file: /\/render\/diagram\/Outline\.svelte$/,
		why: 'a view a host offers (ViewPicker)'
	}
]);

export default defineConfig({
	...iifeBundle({
		dir: import.meta.dirname,
		entry: 'src/export/main.ts',
		name: 'arbitraryUi',
		fileName: RUNTIME_FILES.js,
		cssFileName: RUNTIME_NAME,
		outDir: 'static/export'
	}),
	plugins: appPlugins({ before: [noBundledCatalogs, unreachable] })
});
