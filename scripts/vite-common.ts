// What every build config shares: the plugins a shipped bundle needs, and the options of the two
// kinds of single-file bundle (a script for a page, a script for Node).
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { join, relative, sep } from 'node:path';
import Icons from 'unplugin-icons/vite';
import type { PluginOption, UserConfig } from 'vite';
import { shippedLicenses } from './licenses.ts';

type SvelteCompilerOptions = NonNullable<
	NonNullable<Parameters<typeof svelte>[0]>['compilerOptions']
>;

const repoRoot = join(import.meta.dirname, '..');

/**
 * Names a component's scoped CSS class by its path in the repository. Svelte's own hashes the
 * absolute path, so a checkout elsewhere built other class names: the Orca plugin a release
 * commits is compared byte for byte with what CI builds.
 */
const cssHash: NonNullable<SvelteCompilerOptions['cssHash']> = ({
	css,
	filename,
	hash
}) =>
	`svelte-${hash(
		filename && filename !== '(unknown)'
			? relative(repoRoot, filename).split(sep).join('/')
			: css
	)}`;

/**
 * Compiles `.svelte` files in runes mode, `compilerOptions` added. The options are all here: no
 * `svelte.config.js` is looked for, which each vitest project would otherwise log the lack of.
 * `asClient` compiles a Node bundle's runes modules as a browser's: on the server, a value derived
 * outside a render is worked out again on every read, so a table's state read whole (the CLI's
 * report) ran four times slower.
 */
export const svelteRunes = (
	compilerOptions: SvelteCompilerOptions = {},
	asClient = false
) =>
	svelte({
		configFile: false,
		compilerOptions: { runes: true, cssHash, ...compilerOptions },
		...(asClient && { dynamicCompileOptions: () => ({ generate: 'client' }) })
	});

/** Turns `import X from '~icons/lucide/<name>'` into one Svelte component per Lucide icon used. */
export const svelteIcons = (): PluginOption => Icons({ compiler: 'svelte' });

/**
 * Resolves PapaParse to `papaparse.js`, the file `patches/` patches, for the browser: its `browser`
 * field names a minified copy the patch doesn't reach. Node, and Vite's server-side builds and
 * module runner, take `papaparse.js` by the `main` field already, and load it as CommonJS: by path,
 * the runner reads it as an ES module, where its wrapper finds no `this`.
 */
const patchedSources = (): PluginOption => ({
	name: 'patched-sources',
	enforce: 'pre',
	resolveId(source, importer, options) {
		if (source !== 'papaparse' || options.ssr) return null;
		return this.resolve('papaparse/papaparse.js', importer, {
			...options,
			skipSelf: true
		});
	}
});

/** Gives what a component needs to compile, for a build or a spec that ships nothing: icons and runes. */
export const componentPlugins = (): PluginOption[] => [
	patchedSources(),
	svelteIcons(),
	svelteRunes()
];

/**
 * Gives the plugins of a build that ships: the license check first (so no build skips it), then
 * the patched packages' sources, `before`, the icons unless `icons` is false, and Svelte, or
 * `framework` (SvelteKit) in its place.
 * `server` is for a Node bundle, whose packages ship too; `asClient` compiles its runes modules as a
 * browser's (see svelteRunes), for one that renders no component.
 */
export function appPlugins({
	icons = true,
	server = false,
	asClient = false,
	compilerOptions,
	framework,
	before = []
}: {
	icons?: boolean;
	server?: boolean;
	asClient?: boolean;
	compilerOptions?: SvelteCompilerOptions;
	framework?: PluginOption;
	before?: PluginOption[];
} = {}): PluginOption[] {
	return [
		shippedLicenses({ server }),
		patchedSources(),
		...before,
		...(icons ? [svelteIcons()] : []),
		framework ?? svelteRunes(compilerOptions, asClient)
	];
}

/**
 * Gives the options of a script a page loads from one file: a classic script, so it runs from a
 * page opened as a file too, with images and fonts inlined and one stylesheet (`cssFileName`, left
 * out where the components inject their styles). Paths are relative to `dir`, the app's folder.
 */
export function iifeBundle({
	dir,
	entry,
	name,
	fileName,
	cssFileName,
	outDir = 'build'
}: {
	dir: string;
	entry: string;
	name: string;
	fileName: string;
	cssFileName?: string;
	outDir?: string;
}): UserConfig {
	return {
		root: dir,
		build: {
			outDir: join(dir, outDir),
			emptyOutDir: true,
			assetsInlineLimit: Number.POSITIVE_INFINITY,
			cssCodeSplit: false,
			lib: {
				entry: join(dir, entry),
				formats: ['iife'],
				name,
				fileName: () => fileName,
				...(cssFileName && { cssFileName })
			}
		}
	};
}

/**
 * Gives the options of a Node program built into one file: the workspace packages bundled in (they
 * ship as TypeScript source), `external` left to the runtime. Paths are relative to `dir`, the app's folder.
 */
export function nodeBundle({
	dir,
	entry,
	format,
	fileName,
	external,
	banner,
	emptyOutDir = true
}: {
	dir: string;
	entry: string;
	format: 'cjs' | 'es';
	fileName: string;
	external?: string[];
	banner?: string;
	emptyOutDir?: boolean;
}): UserConfig {
	return {
		root: dir,
		ssr: { noExternal: true },
		build: {
			outDir: join(dir, 'build'),
			emptyOutDir,
			ssr: join(dir, entry),
			// The command line needs Node 24, but the VS Code extension host shares this build, and
			// VS Code forks on an older base still run it on Node 22.
			target: 'node22',
			rollupOptions: {
				...(external && { external }),
				output: {
					format,
					entryFileNames: fileName,
					...(banner && { banner })
				}
			}
		}
	};
}
