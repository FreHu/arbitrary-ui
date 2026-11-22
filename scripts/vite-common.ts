// What every build config shares: the plugins a shipped bundle needs, and the options of the two
// kinds of single-file bundle (a script for a page, a script for Node).
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { join } from 'node:path';
import Icons from 'unplugin-icons/vite';
import type { PluginOption, UserConfig } from 'vite';
import { shippedLicenses } from './licenses.ts';

type SvelteCompilerOptions = NonNullable<
	NonNullable<Parameters<typeof svelte>[0]>['compilerOptions']
>;

/** Compiles `.svelte` files in runes mode, `compilerOptions` added. */
export const svelteRunes = (compilerOptions: SvelteCompilerOptions = {}) =>
	svelte({ compilerOptions: { runes: true, ...compilerOptions } });

/** Turns `import X from '~icons/lucide/<name>'` into one Svelte component per Lucide icon used. */
export const svelteIcons = (): PluginOption => Icons({ compiler: 'svelte' });

/** Gives what a component needs to compile, for a build or a spec that ships nothing: icons and runes. */
export const componentPlugins = (): PluginOption[] => [
	svelteIcons(),
	svelteRunes()
];

/**
 * Gives the plugins of a build that ships: the licence check first (so no build skips it), then
 * `before`, the icons unless `icons` is false, and Svelte, or `framework` (SvelteKit) in its place.
 * `server` is for a Node bundle, whose packages ship too.
 */
export function appPlugins({
	icons = true,
	server = false,
	compilerOptions,
	framework,
	before = []
}: {
	icons?: boolean;
	server?: boolean;
	compilerOptions?: SvelteCompilerOptions;
	framework?: PluginOption;
	before?: PluginOption[];
} = {}): PluginOption[] {
	return [
		shippedLicenses({ server }),
		...before,
		...(icons ? [svelteIcons()] : []),
		framework ?? svelteRunes(compilerOptions)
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
			target: 'node20',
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
