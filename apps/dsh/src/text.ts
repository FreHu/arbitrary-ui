// Exact UTF-8 text for files read through the Host, and the Host's complete-file limit.

/** The Host reads whole files up to this size; larger files fail instead of arriving cut. */
export const TEXT_LIMIT = 32 * 1024 * 1024;

/**
 * Decodes a file's bytes as strict UTF-8. A byte order mark is taken off the text; the Host
 * writes it back from the file it replaces. Invalid UTF-8 and NUL bytes are refused.
 */
export function decodeUtf8Text(
	bytes: Uint8Array,
	name: string
): { text: string; bom: boolean } {
	const bom =
		bytes.length >= 3
		&& bytes[0] === 0xef
		&& bytes[1] === 0xbb
		&& bytes[2] === 0xbf;
	const body = bom ? bytes.subarray(3) : bytes;
	let text: string;
	try {
		text = new TextDecoder('utf-8', {
			fatal: true,
			ignoreBOM: true
		}).decode(body);
	} catch {
		throw new Error(`${name} is not UTF-8 text`);
	}
	if (text.includes('\0')) throw new Error(`${name} contains NUL bytes`);
	return { text, bom };
}
