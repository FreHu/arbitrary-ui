// Reads MP4 and QuickTime boxes (ISO/IEC 14496-12) from bytes in memory.
import { ascii, u32be } from '@arbitrary-ui/core/infer/binary';

export interface Box {
	type: string;
	start: number;
	end: number;
}

/** Yields the boxes from `from` to `to` of `b`. */
export function* boxes(b: Uint8Array, from: number, to: number) {
	let at = from;
	while (at + 8 <= to) {
		let size = u32be(b, at);
		let header = 8;
		if (size === 1) {
			size = u32be(b, at + 8) * 2 ** 32 + u32be(b, at + 12);
			header = 16;
		} else if (size === 0) size = to - at;
		if (size < header) return;
		yield {
			type: ascii(b, at + 4, 4),
			start: at + header,
			end: Math.min(at + size, to)
		} satisfies Box;
		at += size;
	}
}

/** Finds the box down `path` from `box`: `child(b, trak, 'mdia', 'hdlr')`. */
export function child(
	b: Uint8Array,
	box: Box,
	...path: string[]
): Box | undefined {
	let at: Box | undefined = box;
	for (const type of path)
		at &&= [...boxes(b, at.start, at.end)].find((x) => x.type === type);
	return at;
}

/** Holds a file's bytes where they were read: its start, and its end for a large file. */
export interface Ends {
	head: Uint8Array;
	tail?: Uint8Array;
	size: number;
}

/** Returns `length` bytes from `at` in the file, when they were read. */
export function slice(
	r: Ends,
	at: number,
	length: number
): Uint8Array | undefined {
	if (at + length <= r.head.length) return r.head.subarray(at, at + length);
	const tailFrom = r.size - (r.tail?.length ?? 0);
	if (r.tail && at >= tailFrom && at + length <= r.size)
		return r.tail.subarray(at - tailFrom, at - tailFrom + length);
	return undefined;
}

/** Returns the `moov` box of a file, as its own bytes, when it lies in what was read. */
export function moovOf(r: Ends): Uint8Array | undefined {
	let at = 0;
	while (at + 16 <= r.size) {
		const h = slice(r, at, 16);
		if (!h) return undefined;
		let size = u32be(h, 0);
		if (size === 1) size = u32be(h, 8) * 2 ** 32 + u32be(h, 12);
		else if (size === 0) size = r.size - at;
		if (size < 8) return undefined;
		if (ascii(h, 4, 4) === 'moov') return slice(r, at, size);
		at += size;
	}
	return undefined;
}

/** Returns a track's handler: `vide`, `soun`, `sbtl`, `text`… */
export const handlerOf = (b: Uint8Array, trak: Box) => {
	const hdlr = child(b, trak, 'mdia', 'hdlr');
	return hdlr && ascii(b, hdlr.start + 8, 4);
};

/** Reads a track's language from its `mdhd` box (ISO 639-2), unless it is `und`. */
export function languageOf(b: Uint8Array, trak: Box): string | undefined {
	const mdhd = child(b, trak, 'mdia', 'mdhd');
	if (!mdhd) return undefined;
	const at = mdhd.start + (b[mdhd.start] === 1 ? 32 : 20);
	const packed = (b[at] << 8) | b[at + 1];
	const lang = [10, 5, 0]
		.map((s) => String.fromCharCode(((packed >> s) & 31) + 0x60))
		.join('');
	return /^[a-z]{3}$/.test(lang) && lang !== 'und' ? lang : undefined;
}

/** Matches subtitle tracks' handlers: 3GPP timed text, QuickTime text, closed captions. */
export const SUBTITLE_HANDLERS = /^(sbtl|subt|text|clcp)$/;
