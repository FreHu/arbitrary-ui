// Building binary files in specs, part by part: text as Latin-1, numbers as the bytes a format
// writes them in.

/** Parts joined: a string's characters as bytes, number lists and byte arrays as they are. */
export function bytes(
	...parts: (string | number[] | Uint8Array)[]
): Uint8Array {
	const out: number[] = [];
	for (const p of parts)
		if (typeof p === 'string') for (const c of p) out.push(c.charCodeAt(0));
		else for (const b of p) out.push(b);
	return Uint8Array.from(out);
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
