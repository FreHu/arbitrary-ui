// Reads Matroska's EBML elements (matroska.org's spec, RFC 8794) from bytes in memory.

/** Reads an EBML variable-length number at `at`: its value and length; `value` -1 is "unknown". */
export function vint(
	b: Uint8Array,
	at: number,
	keepMarker: boolean
): { value: number; length: number } | undefined {
	const first = b[at];
	if (first === undefined || first === 0) return undefined;
	const length = Math.clz32(first) - 23;
	if (at + length > b.length) return undefined;
	let value = keepMarker ? first : first & (0xff >> length);
	let allOnes = value === 0xff >> length;
	for (let i = 1; i < length; i++) {
		value = value * 256 + b[at + i];
		allOnes &&= b[at + i] === 0xff;
	}
	return { value: !keepMarker && allOnes ? -1 : value, length };
}

export interface Element {
	id: number;
	/** Holds where its content starts and ends; an unknown size runs to the end of what was read. */
	start: number;
	end: number;
	/** Holds its size as written; -1 when the writer didn't know it. */
	size: number;
}

/** Reads the element whose header is at `at`, if its header is all there. */
export function elementAt(
	b: Uint8Array,
	at: number,
	to = b.length
): Element | undefined {
	const id = vint(b, at, true);
	const size = id && vint(b, at + id.length, false);
	if (!id || !size) return undefined;
	const start = at + id.length + size.length;
	if (start > to) return undefined;
	return {
		id: id.value,
		start,
		end: size.value < 0 ? to : Math.min(start + size.value, to),
		size: size.value
	};
}

/** Yields the elements from `from` to `to`, in order, as far as the bytes go. */
export function* elements(b: Uint8Array, from: number, to: number) {
	let at = from;
	while (at < to) {
		const e = elementAt(b, at, to);
		if (!e) return;
		yield e;
		if (e.size < 0) return;
		at = e.start + e.size;
	}
}

export const uint = (b: Uint8Array, e: Element) => {
	let n = 0;
	for (let i = e.start; i < e.end; i++) n = n * 256 + b[i];
	return n;
};

export const float = (b: Uint8Array, e: Element) => {
	const v = new DataView(b.buffer, b.byteOffset + e.start, e.end - e.start);
	return e.end - e.start === 4 ? v.getFloat32(0) : v.getFloat64(0);
};

export const text = (b: Uint8Array, e: Element) =>
	new TextDecoder().decode(b.subarray(e.start, e.end)).replace(/\0+$/, '');

export const MKV = {
	header: 0x1a45dfa3,
	docType: 0x4282,
	segment: 0x18538067,
	seekHead: 0x114d9b74,
	seek: 0x4dbb,
	seekId: 0x53ab,
	seekPosition: 0x53ac,
	info: 0x1549a966,
	timecodeScale: 0x2ad7b1,
	duration: 0x4489,
	tracks: 0x1654ae6b,
	trackEntry: 0xae,
	trackNumber: 0xd7,
	trackType: 0x83,
	flagDefault: 0x88,
	flagForced: 0x55aa,
	codecId: 0x86,
	language: 0x22b59c,
	languageBcp47: 0x22b59d,
	name: 0x536e,
	video: 0xe0,
	pixelWidth: 0xb0,
	pixelHeight: 0xba,
	audio: 0xe1,
	channels: 0x9f,
	cluster: 0x1f43b675,
	timestamp: 0xe7,
	simpleBlock: 0xa3,
	blockGroup: 0xa0,
	block: 0xa1,
	blockDuration: 0x9b,
	cues: 0x1c53bb6b,
	cuePoint: 0xbb,
	cueTime: 0xb3,
	cueTrackPositions: 0xb7,
	cueTrack: 0xf7,
	cueClusterPosition: 0xf1,
	cueRelativePosition: 0xf0,
	cueDuration: 0xb2
};
