// Changes a few characters of a large UTF-8 file where they are on disk, without reading the file
// into memory: the bytes from the change to the end move by the length the change adds or takes, a
// chunk at a time, and a change of the same length writes only its own bytes. A large file changed
// value by value (VS Code's editor for large files, `arbitrary-ui set` in a loop) then writes what
// changed, not the whole file each time.
import { open, type FileHandle } from 'node:fs/promises';

/** Holds what a change replaces: characters `start` to `end` of the text, which held `was`. */
export interface TextChange {
	start: number;
	end: number;
	text: string;
	was: string;
}

/** Says what became of a change: written, refused as the file no longer holds `was` there, or not UTF-8. */
export type InPlace = 'written' | 'changed' | 'not-utf-8';

const encoder = new TextEncoder();

/**
 * Finds the byte where character `at` starts, as a TextDecoder counts characters (UTF-16 code units,
 * a byte-order mark not among them), and tells whether the whole file is UTF-8. Reads a chunk at a time.
 */
async function byteAt(
	file: FileHandle,
	size: number,
	at: number,
	chunk: number
): Promise<number | 'not-utf-8' | undefined> {
	const decoder = new TextDecoder('utf-8', { fatal: true });
	const buf = new Uint8Array(chunk);
	let units = 0;
	let found: number | undefined;
	for (let pos = 0; pos < size;) {
		const { bytesRead } = await file.read(buf, 0, chunk, pos);
		if (bytesRead === 0) break;
		const bytes = buf.subarray(0, bytesRead);
		try {
			decoder.decode(bytes, { stream: true });
		} catch {
			return 'not-utf-8';
		}
		for (let i = 0; i < bytesRead && found === undefined; i++) {
			const b = bytes[i];
			// A continuation byte adds no character; its lead byte counted it.
			if ((b & 0xc0) === 0x80) continue;
			const bomAt = pos + i === 0 && b === 0xef;
			if (bomAt && bytes[1] === 0xbb && bytes[2] === 0xbf) {
				i += 2;
				continue;
			}
			if (units === at) found = pos + i;
			// A character past U+FFFF is two code units, its four bytes led by 0xF0 to 0xF4.
			units += b >= 0xf0 ? 2 : 1;
		}
		pos += bytesRead;
	}
	try {
		decoder.decode();
	} catch {
		return 'not-utf-8';
	}
	return found ?? (units === at ? size : undefined);
}

const same = (a: Uint8Array, b: Uint8Array) =>
	a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * Replaces characters `start` to `end` of the UTF-8 file at `path` with `text`, where the file holds
 * `was` there. Memory stays at one chunk (`chunk` bytes) whatever the file's size. Not atomic: a
 * crash while the tail moves leaves the file part moved, as a crash while writeFile writes would.
 */
export async function writeInPlace(
	path: string,
	c: TextChange,
	chunk = 1 << 20
): Promise<InPlace> {
	const file = await open(path, 'r+');
	try {
		const { size } = await file.stat();
		const from = await byteAt(file, size, c.start, chunk);
		if (from === 'not-utf-8') return from;
		if (from === undefined) return 'changed';
		const was = encoder.encode(c.was);
		const held = new Uint8Array(was.length);
		const { bytesRead } = await file.read(held, 0, was.length, from);
		if (bytesRead !== was.length || !same(held, was)) return 'changed';
		const to = encoder.encode(c.text);
		const end = from + was.length;
		const delta = to.length - was.length;
		const buf = new Uint8Array(chunk);
		if (delta < 0)
			// Shorter: the tail moves back, read ahead of where it is written.
			for (let pos = end; pos < size; pos += chunk) {
				const n = (await file.read(buf, 0, chunk, pos)).bytesRead;
				await file.write(buf, 0, n, pos + delta);
			}
		else if (delta > 0)
			// Longer: the tail moves on from its end backwards, so nothing is written over before it is read.
			for (let pos = size; pos > end;) {
				const n = Math.min(chunk, pos - end);
				pos -= n;
				await file.read(buf, 0, n, pos);
				await file.write(buf, 0, n, pos + delta);
			}
		await file.write(to, 0, to.length, from);
		if (delta < 0) await file.truncate(size + delta);
		return 'written';
	} finally {
		await file.close();
	}
}
