import { textOfBlob } from '@arbitrary-ui/core/input/text-in';
import type { LocalFile } from '@arbitrary-ui/viewer/render/context';
import { isLrc } from '../infer/lrc';
import { soundDocument } from '../infer/sound-tags';

/**
 * Sets how much a song's tags take: ID3v2, FLAC's blocks and Ogg's comment header open the file, cover
 * included; ID3v1 is its last 128 bytes; an MP4's `moov` may sit anywhere, often last. The sound
 * between is never read for them.
 */
const HEAD = 8 * 1024 * 1024;
const TAIL = 128;

const bytesOf = async (file: Blob, from: number, to: number) =>
	new Uint8Array(await file.slice(from, to).arrayBuffer());

/** Finds an MP4's `moov` box by stepping over the top-level boxes' headers. */
async function mp4Movie(file: Blob): Promise<Uint8Array | undefined> {
	for (let at = 0; at + 16 <= file.size;) {
		const h = await bytesOf(file, at, at + 16);
		const view = new DataView(h.buffer);
		let size = view.getUint32(0);
		if (size === 1) size = Number(view.getBigUint64(8));
		else if (size === 0) size = file.size - at;
		if (size < 8) return undefined;
		if (String.fromCharCode(...h.subarray(4, 8)) === 'moov')
			return size > HEAD ? undefined : bytesOf(file, at, at + size);
		at += size;
	}
	return undefined;
}

export async function tagBytes(file: Blob): Promise<Uint8Array> {
	if (file.size <= HEAD + TAIL) return bytesOf(file, 0, file.size);
	const [head, tail] = await Promise.all([
		bytesOf(file, 0, HEAD),
		bytesOf(file, file.size - TAIL, file.size)
	]);
	const mp4 = String.fromCharCode(...head.subarray(4, 8)) === 'ftyp';
	const movie = mp4 ? await mp4Movie(file) : undefined;
	const out = new Uint8Array(HEAD + (movie?.length ?? 0) + TAIL);
	out.set(head);
	if (movie) out.set(movie, HEAD);
	out.set(tail, HEAD + (movie?.length ?? 0));
	return out;
}

/** Returns `song` for `song.mp3` and `song.lrc`: what pairs a song with its lyrics. */
export const stem = (path: string) => path.replace(/\.[^./]+$/, '');

/** Reads the LRC at `path` in the opened folder; returns undefined when there's none or it isn't LRC. */
export async function readLyrics(
	localFile: LocalFile | undefined,
	path: string
): Promise<string | undefined> {
	const file = await localFile?.(path).catch(() => undefined);
	const text = file && (await textOfBlob(file));
	return text && isLrc(text) ? text : undefined;
}

/**
 * Reads a song in the opened folder as a playlist's row: its path under `sound`, its tags, and its
 * lyrics from `lyrics` (a `.lrc` beside it by default), over any in its tags. Only `sound` when
 * the host can't read it.
 */
export function songRow(
	localFile: LocalFile | undefined,
	path: string,
	lyrics = `${stem(path)}.lrc`
): Promise<Record<string, unknown>> {
	const known = knownIn(localFile);
	const key = `${path}\n${lyrics}`;
	const had = known?.get(key);
	if (had) return Promise.resolve(had);
	return readSong(localFile, path, lyrics).then((row) => {
		// A song not there yet may be by the next drawing.
		if (Object.keys(row).length > 1) known?.set(key, row);
		return row;
	});
}

/** Returns a song read before from the same folder, at once: see {@link read}. */
export const knownSong = (
	localFile: LocalFile | undefined,
	path: string,
	lyrics = `${stem(path)}.lrc`
) => knownIn(localFile)?.get(`${path}\n${lyrics}`);

/**
 * Holds songs already read, by the folder they were read from: a music block drawn again as its
 * markdown is edited shows its song at once, with the same title, so the song playing stays its.
 */
const read = new WeakMap<LocalFile, Map<string, Record<string, unknown>>>();

function knownIn(localFile: LocalFile | undefined) {
	if (!localFile) return undefined;
	let known = read.get(localFile);
	if (!known) read.set(localFile, (known = new Map()));
	return known;
}

async function readSong(
	localFile: LocalFile | undefined,
	path: string,
	lyrics = `${stem(path)}.lrc`
): Promise<Record<string, unknown>> {
	const file = await localFile?.(path).catch(() => undefined);
	if (!file) return { sound: path };
	const row = soundDocument(path, await tagBytes(file));
	const text = await readLyrics(localFile, lyrics);
	if (text) row.lyrics = text;
	return row;
}
