// Declares what vite.config.ts builds in: the export renderer and the hints schema, as they were at build.
declare module 'virtual:cli-assets' {
	export const runtime: { js: string; css: string };
	export const hintsSchema: string;
}
