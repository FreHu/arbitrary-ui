// Reads synchronized lyrics in LRC, the format players and lyric sites write (lrclib's `syncedLyrics`,
// Musixmatch exports, `song.lrc` beside `song.mp3`): `[mm:ss.xx]` before each line, header tags
// (`[ar:]`, `[ti:]`, `[offset:]`), and in enhanced LRC `<mm:ss.xx>` before each word.

import { setOwn } from '@arbitrary-ui/core/infer/record';

export interface LyricWord {
	/** Holds the seconds from the start of the song. */
	time: number;
	text: string;
}

export interface LyricLine {
	/** Holds the seconds from the start of the song, the offset applied. */
	time: number;
	/** Is blank for a gap: an instrumental passage, the end of a verse. */
	text: string;
	/** Holds enhanced LRC's timing of each word, when the line has it. */
	words?: LyricWord[];
}

export interface Lyrics {
	/** Lists lines in time order; a line with several timestamps (a chorus) is here once per time. */
	lines: LyricLine[];
	/** Holds header tags by name: `ar` artist, `ti` title, `al` album, `length`, `by` who timed it… */
	tags: Record<string, string>;
}

/** Matches a line's timestamp: `[01:23.45]`, `[01:23.456]`, `[01:23]`, or `[01:23:45]` as some tools write it. */
const LINE_TIME = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/y;
/** Matches a word's timestamp in enhanced LRC. */
const WORD_TIME = /<(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>/g;
const TAG = /^\[([a-z#]+):([^\]]*)\]\s*$/i;
const TIMED = /^\s*\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]/;

const seconds = (m: string, s: string, fraction = '') =>
	Number(m) * 60 + Number(s) + (fraction ? Number(`0.${fraction}`) : 0);

/** Decides whether text is LRC: two or more lines that open with a timestamp. */
export function isLrc(text: string): boolean {
	let timed = 0;
	for (const line of text.split('\n', 2000))
		if (TIMED.test(line) && ++timed >= 2) return true;
	return false;
}

/** Parses LRC into lines in time order with header tags; returns undefined for text that isn't LRC. */
export function parseLrc(text: string): Lyrics | undefined {
	if (!isLrc(text)) return undefined;
	const tags: Record<string, string> = {};
	const timed: { stamps: number[]; rest: string }[] = [];
	for (const raw of text.split(/\r?\n/)) {
		const tag = TAG.exec(raw.trim());
		if (tag && !/^\d+$/.test(tag[1])) {
			setOwn(tags, tag[1].toLowerCase(), tag[2].trim());
			continue;
		}
		const stamps: number[] = [];
		let at = 0;
		for (;;) {
			LINE_TIME.lastIndex = at;
			const m = LINE_TIME.exec(raw);
			if (!m) break;
			stamps.push(seconds(m[1], m[2], m[3]));
			at = LINE_TIME.lastIndex;
		}
		if (stamps.length) timed.push({ stamps, rest: raw.slice(at) });
	}
	// A positive offset shows the lyrics sooner (in milliseconds).
	const shift = (Number(tags.offset) || 0) / 1000;
	const lines: LyricLine[] = [];
	for (const { stamps, rest } of timed) {
		const words = wordsOf(rest, shift);
		const text = rest.replace(WORD_TIME, '').replace(/\s+/g, ' ').trim();
		for (const s of stamps)
			lines.push({
				time: Math.max(0, s - shift),
				text,
				...(words && { words })
			});
	}
	lines.sort((a, b) => a.time - b.time);
	return { lines, tags };
}

/** Reads enhanced LRC's words: each `<mm:ss.xx>` starts the text up to the next one. */
function wordsOf(rest: string, shift: number): LyricWord[] | undefined {
	const marks = [...rest.matchAll(WORD_TIME)];
	if (!marks.length) return undefined;
	return marks
		.map((m, i) => ({
			time: Math.max(0, seconds(m[1], m[2], m[3]) - shift),
			text: rest
				.slice(m.index + m[0].length, marks[i + 1]?.index ?? rest.length)
				.trim()
		}))
		.filter((w) => w.text);
}
