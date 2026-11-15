// exifr's own types reference Node's (Buffer), which the packages don't load (see
// scripts/repo/node-types.spec.ts): what this plugin uses of its browser build, declared here.
declare module 'exifr/dist/full.esm.mjs' {
	interface Exifr {
		/** The file's metadata, its tags by name, undefined when it holds none. */
		parse(
			data: Uint8Array | ArrayBuffer,
			options?: Record<string, unknown>
		): Promise<Record<string, unknown> | undefined>;
	}
	const exifr: Exifr;
	export default exifr;
}
