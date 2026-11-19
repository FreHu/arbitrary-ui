// Reading a binary file's header fields: what plugins that read files from their bytes (sound
// tags and streams, picture headers) share.

/** Reads `n` bytes from `at` as Latin-1 text: a four-character code, a signature. */
export const ascii = (b: Uint8Array, at: number, n: number) =>
	String.fromCharCode(...b.subarray(at, at + n));

/** Finds where `s` first appears between `from` and `to`, or returns -1. */
export function find(
	b: Uint8Array,
	s: string,
	from = 0,
	to = b.length
): number {
	const end = Math.min(to, b.length) - s.length;
	outer: for (let i = Math.max(0, from); i <= end; i++) {
		for (let k = 0; k < s.length; k++)
			if (b[i + k] !== s.charCodeAt(k)) continue outer;
		return i;
	}
	return -1;
}

export const u16be = (b: Uint8Array, at: number) => (b[at] << 8) | b[at + 1];
export const u16le = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
export const u24le = (b: Uint8Array, at: number) =>
	b[at] | (b[at + 1] << 8) | (b[at + 2] << 16);
export const u32be = (b: Uint8Array, at: number) =>
	((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
export const u32le = (b: Uint8Array, at: number) =>
	(b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;
