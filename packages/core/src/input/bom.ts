// Names the byte-order marks a text file may start with: what decoding reads its encoding from, and
// what tells a text file from a binary one whose header starts with the same bytes. Imports
// nothing, so plugins.ts and text-in.ts both can.

/** Holds the UTF-8 byte-order mark, read and written. */
export const UTF8_BOM = [0xef, 0xbb, 0xbf];

/** Lists the byte-order marks with the encoding each one states. */
export const BOMS: [number[], string][] = [
	[UTF8_BOM, 'utf-8'],
	[[0xfe, 0xff], 'utf-16be'],
	[[0xff, 0xfe], 'utf-16le']
];

/** Finds the encoding the byte-order mark `bytes` start with states; undefined without one. */
export const bomEncoding = (bytes: Uint8Array): string | undefined =>
	BOMS.find(([mark]) => mark.every((b, i) => bytes[i] === b))?.[1];
