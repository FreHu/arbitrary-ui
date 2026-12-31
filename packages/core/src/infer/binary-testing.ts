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

// Uint8Array's own toHex and toBase64 need Node 25, and the command line runs on Node 22.

/** Writes bytes as lowercase hex, two digits each. */
export const toHex = (b: Uint8Array) =>
	Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

/** Writes bytes as base64. */
export const toBase64 = (b: Uint8Array) =>
	btoa(Array.from(b, (x) => String.fromCharCode(x)).join(''));

/** Reads base64 back into bytes. */
export const fromBase64 = (s: string) =>
	Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Writes bytes as base64url without padding, as a JWT's parts are. */
export const toBase64Url = (b: Uint8Array) =>
	toBase64(b).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

/** Builds an MP4 box (ISO base media file format): its size, its four-letter type, then its contents. */
export const box = (
	type: string,
	...content: (string | number[] | Uint8Array)[]
) => {
	const body = bytes(...content);
	return bytes(u32be(body.length + 8), type, body);
};

/** Writes a text in UTF-16 with its byte-order mark, as Windows PowerShell's `>` saves it. */
export const utf16 = (text: string): Uint8Array<ArrayBuffer> => {
	const codes = Array.from(`\uFEFF${text}`.split(''), (c) => c.charCodeAt(0));
	return new Uint8Array(codes.flatMap((c) => [c & 0xff, c >> 8]));
};
