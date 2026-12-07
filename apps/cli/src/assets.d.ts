// Declares what vite.config.ts builds in: the export renderer, the options schema and the version, as they were at build.
declare module 'virtual:cli-assets' {
	export const runtime: { js: string; css: string };
	export const auiSchema: string;
	/** Holds the version `--version` prints: a release's own, else stamped with its commit (buildVersion). */
	export const version: string;
}
