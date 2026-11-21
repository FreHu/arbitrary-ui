// Reads what a folder's table shows of a song (artist, album, length) from as little of the file as
// tells it: its tags at the start (an ID3 tag as long as it says, a cover picture and all) and its
// last bytes, never the audio between.
import { ascii } from '@arbitrary-ui/core/infer/binary';
import { soundFormat } from './sound-format';
import { soundTags, syncsafe } from './sound-tags';

/** Sets how much is read past the tags at the start: room for the first audio frame's headers. */
const HEAD = 128 * 1024;
/** Sets how much is read at the end: where an Ogg's last page and an MP4's late index sit. */
const TAIL = 64 * 1024;

const bytesOf = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

/** Reads a song's artist, album and length in seconds, those its file says. */
export async function soundColumns(
	file: Blob
): Promise<Record<string, unknown>> {
	const first = await bytesOf(file.slice(0, 10));
	const tag = ascii(first, 0, 3) === 'ID3' ? 10 + syncsafe(first, 6) : 0;
	const head = await bytesOf(file.slice(0, tag + HEAD));
	const tail =
		file.size > head.length
			? await bytesOf(file.slice(Math.max(head.length, file.size - TAIL)))
			: head;
	const tags = soundTags(head);
	const length =
		tags.duration ?? soundFormat(head, { size: file.size, tail }).duration;
	const out: Record<string, unknown> = {};
	if (tags.artist) out.artist = tags.artist;
	if (tags.album) out.album = tags.album;
	if (length) out.length = Math.round(length * 1000) / 1000;
	return out;
}
