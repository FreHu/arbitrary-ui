// Recognizing files carried as base64 without decoding them whole.

const STANDARD = /^[A-Za-z0-9+/]+={0,2}$/;

/** Returns the decoded size in bytes of base64 text, its `=` padding not counted. */
export const base64Bytes = (b64: string) =>
	Math.floor((b64.replace(/=+$/, '').length * 3) / 4);

/** Matches `data:<type>/<subtype>;…;base64,` and captures the subtype. */
export const base64DataUri = (type: string) =>
	new RegExp(`^data:${type}\\/([a-z0-9.+-]+)(?:;[^,;]*)*;base64,`, 'i');

/** Encodes bytes as standard base64. */
export function bytesToBase64(bytes: Uint8Array): string {
	// btoa takes a string of bytes: built in slices, as one call per byte would take seconds.
	let binary = '';
	for (let i = 0; i < bytes.length; i += 0x8000)
		binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(binary);
}

/**
 * Decodes base64, standard or URL-safe (`-` and `_`), into a string of one character per byte. Throws where
 * `atob` does.
 */
export const base64ToBinary = (s: string): string =>
	atob(s.replace(/-/g, '+').replace(/_/g, '/'));

/** Decodes base64, standard or URL-safe, into bytes. Throws where `atob` does. */
export function base64ToBytes(s: string): Uint8Array<ArrayBuffer> {
	const binary = base64ToBinary(s);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return bytes;
}

/** Returns the first bytes of standard base64, without decoding the rest. */
export function base64Head(s: string, bytes: number): string | undefined {
	const chars = Math.ceil(bytes / 3) * 4;
	if (s.length < chars || !STANDARD.test(s.slice(0, 256))) return undefined;
	try {
		return atob(s.slice(0, chars));
	} catch {
		return undefined;
	}
}
