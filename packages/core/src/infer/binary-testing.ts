// Building binary files in specs, part by part: text as Latin-1, numbers as the bytes a format
// writes them in.

/** Joins parts: a string's characters as bytes, number lists and byte arrays as they are. */
export function bytes(
	...parts: (string | number[] | Uint8Array)[]
): Uint8Array<ArrayBuffer> {
	const arrays = parts.map((p) =>
		typeof p === 'string' ? Uint8Array.from(p, (c) => c.charCodeAt(0)) : p
	);
	const out = new Uint8Array(arrays.reduce((n, a) => n + a.length, 0));
	let at = 0;
	for (const a of arrays) {
		out.set(a, at);
		at += a.length;
	}
	return out;
}

export const u16be = (n: number) => [(n >> 8) & 255, n & 255];
export const u16le = (n: number) => u16be(n).reverse();
export const u24le = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255];
export const u32be = (n: number) => [
	(n >>> 24) & 255,
	(n >>> 16) & 255,
	(n >>> 8) & 255,
	n & 255
];
export const u32le = (n: number) => u32be(n).reverse();
export const zeros = (n: number) => new Array<number>(n).fill(0);

/** Builds an MP4 box (ISO base media file format): its size, its four-letter type, then its contents. */
export const box = (
	type: string,
	...content: (string | number[] | Uint8Array)[]
) => {
	const body = bytes(...content);
	return bytes(u32be(body.length + 8), type, body);
};
