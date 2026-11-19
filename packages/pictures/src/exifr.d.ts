// exifr's own types reference Node's (Buffer), which the packages don't load (see
// scripts/repo/node-types.spec.ts): what this plugin uses of its browser build, declared here.
declare module 'exifr/dist/full.esm.mjs' {
	interface Exifr {
		/** Returns the file's metadata, its tags by name, or undefined when it holds none. */
		parse(
			data: Uint8Array | ArrayBuffer,
			options?: Record<string, unknown>
		): Promise<Record<string, unknown> | undefined>;
	}
	const exifr: Exifr;
	export default exifr;
}
