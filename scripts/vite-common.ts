// What every build config shares: the plugins a shipped bundle needs, and the options of the two
// kinds of single-file bundle (a script for a page, a script for Node).
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { join, relative, sep } from 'node:path';
import Icons from 'unplugin-icons/vite';
import type { Plugin, PluginOption, UserConfig } from 'vite';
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
 * Gives what a component needs to compile, for a build or a spec that ships nothing: icons and runes.
 * `asClient` as svelteRunes takes it.
 */
export const componentPlugins = (asClient = false): PluginOption[] => [
	svelteIcons(),
	svelteRunes({}, asClient)
];

/**
 * Writes each raw NUL character of a script as the escape `\x00` (not `\0`, which a digit may
 * follow). Where a backslash already escapes the NUL, that backslash serves. The meaning holds
 * in strings, regexes and plain templates, though not in a tagged template, whose tag reads the
 * source text.
 */
export const escapeNuls = (code: string): string =>
	code.replace(
		/(\\*)\0/g,
		(_, slashes: string) => `${slashes}${slashes.length % 2 ? '' : '\\'}x00`
	);

/**
 * Keeps raw NUL characters out of built scripts. Rolldown's minifier writes a `\u0000` in a
 * template literal with an expression as the character itself. A file that holds one counts as
 * binary, and Orca's directory doesn't list such a plugin. It edits the script after minifying, so
 * a source map would be off behind each NUL: no build writes one.
 */
const noRawNuls = (): Plugin => ({
	name: 'no-raw-nuls',
	enforce: 'post',
	generateBundle(_, bundle) {
		for (const file of Object.values(bundle))
			if (file.type === 'chunk') {
				if (file.code.includes('\0')) file.code = escapeNuls(file.code);
			}
			// A worker built into a file of its own arrives as an asset.
			else if (/\.[cm]?js$/.test(file.fileName)) {
				const code = Buffer.from(file.source).toString();
				if (code.includes('\0')) file.source = escapeNuls(code);
			}
	}
});

/**
 * Gives the plugins of a build that ships: the license check first (so no build skips it), then
 * `before`, the icons unless `icons` is false, and Svelte, or
 * `framework` (SvelteKit) in its place. Last, scripts are kept free of raw NUL characters.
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
		...before,
		...(icons ? [svelteIcons()] : []),
		framework ?? svelteRunes(compilerOptions, asClient),
		noRawNuls()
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
