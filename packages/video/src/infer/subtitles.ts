// Reads the text subtitles inside a video file as cues for the player: Matroska's SRT, ASS and WebVTT
// tracks (matroska.org's subtitle spec), MP4's 3GPP timed text and WebVTT (ISO/IEC 14496-30).
// Read from the file on demand, a track at a time: a Matroska file's lines lie between its
// pictures throughout the file, which its Cues index points to, or a read of the whole file finds.
import { ascii, u16be, u32be } from '@arbitrary-ui/core/infer/binary';
import {
	boxes,
	child,
	handlerOf,
	languageOf,
	moovOf,
	SUBTITLE_HANDLERS,
	type Box
} from './boxes';
import { elementAt, elements, MKV, uint, vint, type Element } from './ebml';
import { matroskaHeaders, sampleEntryOf } from './video-format';

/** Reads `length` bytes of the file from `at` (fewer at its end). */
export type Reader = (at: number, length: number) => Promise<Uint8Array>;

/** Describes one line on screen, in seconds, as WebVTT cue text (`<i>` and `<b>` kept). */
export interface Cue {
	start: number;
	end: number;
	text: string;
}

export interface SubtitleTrack {
	language?: string;
	name?: string;
	/** Marks a track shown whatever the reader picked: signs, a line in another language. */
	forced: boolean;
	/**
	 * Reads its lines. `progress` hears the share of the file read so far when the whole file has to be
	 * (a Matroska file whose index doesn't point to its subtitles).
	 */
	cues(progress?: (share: number) => void): Promise<Cue[]>;
}

/** Sets what a file's headers need: a Matroska file's tracks, an MP4's `moov` at either end. */
const HEAD = 1 << 20;
const TAIL = 8 << 20;
/** Sets how much of a Matroska file one read takes when the whole file is read. */
const CHUNK = 4 << 20;
/** A line shown longer than this was left without an end. */
const LONGEST = 10;

/** Lists the text subtitle tracks of a video file; picture subtitles (PGS, VobSub) aren't among them. */
export async function subtitleTracks(
	read: Reader,
	size: number
): Promise<SubtitleTrack[]> {
	const head = await read(0, Math.min(size, HEAD));
	if (ascii(head, 0, 4) === '\x1a\x45\xdf\xa3')
		return matroskaSubtitles(read, size, head);
	if (ascii(head, 4, 4) !== 'ftyp') return [];
	const tailAt = Math.max(head.length, size - TAIL);
	const tail = tailAt < size ? await read(tailAt, size - tailAt) : undefined;
	const moov = moovOf({
		head,
		tail,
		size
	});
	return moov ? mp4Subtitles(read, moov) : [];
}

// --- Matroska ---

const TEXT_CODECS = new Set(['SRT', 'ASS', 'WebVTT']);

/** Holds where the Cues index says a track's block is: positions from the Segment's start. */
interface CueRef {
	time: number;
	cluster: number;
	/** Holds the position from the Cluster's content start; without it the whole Cluster is searched. */
	relative?: number;
	duration?: number;
}

function matroskaSubtitles(
	read: Reader,
	size: number,
	head: Uint8Array
): SubtitleTrack[] {
	const h = matroskaHeaders(head);
	if (!h.segment) return [];
	const base = h.segment.start;
	const codecs = new Map(
		h.format.subtitles
			.filter((t) => t.number !== undefined && TEXT_CODECS.has(t.codec))
			.map((t) => [t.number!, t.codec])
	);
	const cuesAt = h.seeks.get(MKV.cues);
	let index: Promise<Map<number, CueRef[]>> | undefined;
	let scan: Promise<Map<number, Cue[]>> | undefined;
	const blocks = new MatroskaBlocks(read, base, h.scale, codecs);
	return h.format.subtitles
		.filter((t) => codecs.has(t.number!))
		.map((t) => ({
			language: t.language,
			name: t.name,
			forced: !!t.forced,
			cues: async (progress) => {
				index ??=
					cuesAt === undefined
						? Promise.resolve(new Map())
						: readIndex(read, base + cuesAt, new Set(codecs.keys()), h.scale);
				const refs = (await index).get(t.number!);
				if (refs?.length) return ended(await blocks.byIndex(t.number!, refs));
				scan ??= blocks.scan(size, progress);
				return ended((await scan).get(t.number!) ?? []);
			}
		}));
}

/** Reads the Cues index's entries for `tracks`, by track. */
async function readIndex(
	read: Reader,
	at: number,
	tracks: Set<number>,
	scale: number
): Promise<Map<number, CueRef[]>> {
	const header = elementAt(await read(at, 16), 0);
	const out = new Map<number, CueRef[]>();
	if (header?.id !== MKV.cues || header.size < 0) return out;
	const b = await read(at, header.start + header.size);
	for (const point of elements(b, header.start, b.length)) {
		if (point.id !== MKV.cuePoint) continue;
		let time = 0;
		for (const e of elements(b, point.start, point.end)) {
			if (e.id === MKV.cueTime) time = uint(b, e) * scale;
			if (e.id !== MKV.cueTrackPositions) continue;
			const { track, ref } = cueTrackPosition(b, e, time, scale);
			if (!tracks.has(track) || ref.cluster < 0) continue;
			const list = out.get(track) ?? [];
			list.push(ref);
			out.set(track, list);
		}
	}
	return out;
}

/** Reads a CueTrackPositions element: the track it is of, and where. */
function cueTrackPosition(
	b: Uint8Array,
	e: Element,
	time: number,
	scale: number
) {
	const ref: CueRef = { time, cluster: -1 };
	let track = 0;
	for (const f of elements(b, e.start, e.end)) {
		if (f.id === MKV.cueTrack) track = uint(b, f);
		if (f.id === MKV.cueClusterPosition) ref.cluster = uint(b, f);
		if (f.id === MKV.cueRelativePosition) ref.relative = uint(b, f);
		if (f.id === MKV.cueDuration) ref.duration = uint(b, f) * scale;
	}
	return { track, ref };
}

/** Reads a block's track, timecode and payload from the bytes from its content's start. */
function blockIn(b: Uint8Array, start: number, end: number) {
	const track = vint(b, start, false);
	if (!track || start + track.length + 3 > end) return undefined;
	const at = start + track.length;
	const timecode = ((b[at] << 24) >> 16) | b[at + 1];
	return {
		track: track.value,
		timecode,
		payload: b.subarray(at + 3, end)
	};
}

/** Reads subtitle blocks from a Matroska file, by its index or by reading all of it. */
class MatroskaBlocks {
	private headers = new Map<number, Promise<number>>();
	private read: Reader;
	/** Holds the Segment's content start, which positions count from. */
	private base: number;
	/** Holds the seconds per tick. */
	private scale: number;
	private codecs: Map<number, string>;

	constructor(
		read: Reader,
		base: number,
		scale: number,
		codecs: Map<number, string>
	) {
		this.read = read;
		this.base = base;
		this.scale = scale;
		this.codecs = codecs;
	}

	/** Reads one block's or block group's cue from the element's bytes. */
	private cue(
		b: Uint8Array,
		id: number,
		start: number,
		end: number,
		time: (timecode: number) => number,
		only?: number
	): { track: number; cue: Cue } | undefined {
		let block: ReturnType<typeof blockIn>;
		let duration: number | undefined;
		if (id === MKV.simpleBlock) block = blockIn(b, start, end);
		else if (id === MKV.blockGroup)
			for (const e of elements(b, start, end)) {
				if (e.id === MKV.block) block = blockIn(b, e.start, e.end);
				if (e.id === MKV.blockDuration) duration = uint(b, e) * this.scale;
			}
		if (!block || (only !== undefined && block.track !== only))
			return undefined;
		const codec = this.codecs.get(block.track);
		if (!codec) return undefined;
		const text = cueText(codec, block.payload);
		if (!text) return undefined;
		const at = time(block.timecode);
		return {
			track: block.track,
			cue: {
				start: at,
				end: at + (duration ?? 0),
				text
			}
		};
	}

	/** Finds where a Cluster's content starts, from its position. */
	private contentStart(cluster: number) {
		let known = this.headers.get(cluster);
		if (!known) {
			known = this.read(this.base + cluster, 16).then(
				(b) => elementAt(b, 0)?.start ?? 0
			);
			this.headers.set(cluster, known);
		}
		return known;
	}

	async byIndex(track: number, refs: CueRef[]): Promise<Cue[]> {
		const found = await inBatches(refs, 32, async (ref) => {
			const header = await this.contentStart(ref.cluster);
			const clusterAt = this.base + ref.cluster;
			if (ref.relative === undefined) {
				// No position inside the Cluster: all of it, its blocks of this track.
				const cluster = await this.read(clusterAt, 16);
				const e = elementAt(cluster, 0);
				if (!e || e.size < 0) return [];
				const b = await this.read(clusterAt, e.start + e.size);
				let clusterTime = 0;
				const cues: Cue[] = [];
				for (const c of elements(b, e.start, b.length)) {
					if (c.id === MKV.timestamp) clusterTime = uint(b, c);
					const got = this.cue(
						b,
						c.id,
						c.start,
						c.end,
						(t) => (clusterTime + t) * this.scale,
						track
					);
					if (got) cues.push(got.cue);
				}
				return cues;
			}
			const at = clusterAt + header + ref.relative;
			let b = await this.read(at, 4096);
			const e = elementAt(b, 0);
			if (!e || e.size < 0) return [];
			if (e.start + e.size > b.length)
				b = await this.read(at, e.start + e.size);
			const got = this.cue(
				b,
				e.id,
				e.start,
				e.start + e.size,
				() => ref.time,
				track
			);
			if (!got) return [];
			if (got.cue.end === got.cue.start && ref.duration)
				got.cue.end = got.cue.start + ref.duration;
			return [got.cue];
		});
		return found.flat();
	}

	/** Reads every subtitle block in the file through once from the Segment's start, by track. */
	async scan(
		size: number,
		progress?: (share: number) => void
	): Promise<Map<number, Cue[]>> {
		const out = new Map<number, Cue[]>();
		let buf: Uint8Array = new Uint8Array(0);
		let bufAt = 0;
		/** Reads `length` bytes from `at` into the window, unless they're in it already. */
		const have = async (at: number, length: number) => {
			if (at >= bufAt && at + length <= bufAt + buf.length) return;
			buf = await this.read(at, Math.min(Math.max(CHUNK, length), size - at));
			bufAt = at;
			progress?.(at / size);
		};
		let at = this.base;
		let clusterTime = 0;
		while (at < size) {
			await have(at, 16);
			const e = elementAt(buf, at - bufAt);
			if (!e) break;
			const content = bufAt + e.start;
			if (e.id === MKV.cluster) {
				// Into it: its children follow its header.
				at = content;
				continue;
			}
			if (e.size < 0) break;
			if (e.id === MKV.timestamp) clusterTime = uint(buf, e);
			if (e.id === MKV.simpleBlock || e.id === MKV.blockGroup) {
				// Its track first, from the bytes after its header; the rest only if it's a subtitle's.
				await have(at, content - at + 16);
				const peek = elementAt(buf, at - bufAt);
				const first =
					peek && e.id === MKV.blockGroup ? elementAt(buf, peek.start) : peek;
				const track = first && vint(buf, first.start, false);
				if (track && this.codecs.has(track.value)) {
					await have(at, content - at + e.size);
					const whole = elementAt(buf, at - bufAt)!;
					const time = clusterTime;
					const got = this.cue(
						buf,
						whole.id,
						whole.start,
						whole.start + e.size,
						(t) => (time + t) * this.scale
					);
					if (got) {
						const list = out.get(got.track) ?? [];
						list.push(got.cue);
						out.set(got.track, list);
					}
				}
			}
			at = content + e.size;
		}
		progress?.(1);
		return out;
	}
}

// --- MP4 ---

/** Finds where each sample of a track is in the file and when it shows, from its sample tables. */
function samplesOf(b: Uint8Array, trak: Box) {
	const stbl = child(b, trak, 'mdia', 'minf', 'stbl');
	const mdhd = child(b, trak, 'mdia', 'mdhd');
	if (!stbl || !mdhd) return [];
	const timescale = u32be(b, mdhd.start + (b[mdhd.start] === 1 ? 20 : 12));
	const box = (type: string) => child(b, stbl, type);
	const stts = box('stts');
	const stsz = box('stsz');
	const stsc = box('stsc');
	const co64 = box('co64');
	const stco = box('stco') ?? co64;
	if (!timescale || !stts || !stsz || !stsc || !stco) return [];
	const wide = stco === co64;

	const count = u32be(b, stsz.start + 8);
	const fixed = u32be(b, stsz.start + 4);
	const sizes = Array.from(
		{ length: count },
		(_, i) => fixed || u32be(b, stsz.start + 12 + i * 4)
	);

	const times: number[] = [];
	let t = 0;
	for (let i = 0, n = u32be(b, stts.start + 4); i < n; i++) {
		const at = stts.start + 8 + i * 8;
		for (let k = 0, c = u32be(b, at); k < c; k++) {
			times.push(t);
			t += u32be(b, at + 4);
		}
	}
	times.push(t);

	const chunks = u32be(b, stco.start + 4);
	const chunkAt = (i: number) =>
		wide
			? u32be(b, stco.start + 8 + i * 8) * 2 ** 32
				+ u32be(b, stco.start + 12 + i * 8)
			: u32be(b, stco.start + 8 + i * 4);
	const runs = Array.from({ length: u32be(b, stsc.start + 4) }, (_, i) => ({
		first: u32be(b, stsc.start + 8 + i * 12) - 1,
		perChunk: u32be(b, stsc.start + 12 + i * 12)
	}));

	const out: { at: number; size: number; start: number; end: number }[] = [];
	let sample = 0;
	for (let chunk = 0; chunk < chunks && sample < count; chunk++) {
		const run = runs.findLast((r) => r.first <= chunk);
		let at = chunkAt(chunk);
		for (let k = 0; k < (run?.perChunk ?? 0) && sample < count; k++) {
			out.push({
				at,
				size: sizes[sample],
				start: times[sample] / timescale,
				end: times[sample + 1] / timescale
			});
			at += sizes[sample];
			sample++;
		}
	}
	return out;
}

/** Reads a timed text sample's text: 3GPP and QuickTime (a length, then the text), or WebVTT's boxes. */
function sampleText(type: string, b: Uint8Array): string {
	if (type === 'wvtt') {
		for (const box of boxes(b, 0, b.length))
			if (box.type === 'vttc') {
				const payl = child(b, box, 'payl');
				if (payl)
					return new TextDecoder().decode(b.subarray(payl.start, payl.end));
			}
		return '';
	}
	const length = u16be(b, 0);
	const text = b.subarray(2, 2 + length);
	const utf16 = text[0] === 0xfe && text[1] === 0xff;
	return escaped(
		new TextDecoder(utf16 ? 'utf-16be' : 'utf-8').decode(
			utf16 ? text.subarray(2) : text
		)
	);
}

function mp4Subtitles(read: Reader, b: Uint8Array): SubtitleTrack[] {
	const [moov] = [...boxes(b, 0, b.length)];
	const out: SubtitleTrack[] = [];
	for (const trak of boxes(b, moov.start, moov.end)) {
		if (trak.type !== 'trak') continue;
		const handler = handlerOf(b, trak);
		const entry = sampleEntryOf(b, trak);
		if (!handler || !SUBTITLE_HANDLERS.test(handler)) continue;
		if (!entry || !/^(tx3g|text|wvtt)$/.test(entry.type)) continue;
		const samples = samplesOf(b, trak);
		out.push({
			language: languageOf(b, trak),
			forced: false,
			cues: async () => {
				const cues = await inBatches(samples, 32, async (s) => {
					if (s.size <= 2) return [];
					const text = sampleText(entry.type, await read(s.at, s.size)).trim();
					return text
						? [
								{
									start: s.start,
									end: s.end,
									text
								}
							]
						: [];
				});
				return cues.flat();
			}
		});
	}
	return out;
}

// --- Text ---

/** Escapes `&` and a `<` that starts no tag, as cue text needs them. */
const escaped = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/**
 * Turns a subtitle block's text into WebVTT cue text: SRT's and ASS's italics, bold and underline kept,
 * their other tags (fonts, colours, positions) dropped. A WebVTT track's text already is.
 */
export function cueText(codec: string, payload: Uint8Array): string {
	let s = new TextDecoder().decode(payload).replace(/\r\n?/g, '\n');
	if (codec === 'WebVTT') return s.trim();
	if (codec === 'ASS') {
		// ReadOrder, Layer, Style, Name, MarginL, MarginR, MarginV, Effect, then the text.
		s = s.split(',').slice(8).join(',');
		s = s
			.replace(/\{\\i1\}/g, '<i>')
			.replace(/\{\\i0?\}/g, '</i>')
			.replace(/\\N|\\n/g, '\n')
			.replace(/\\h/g, ' ');
	}
	return escaped(s.replace(/\{\\[^}]*\}/g, ''))
		.replace(
			/&lt;(\/?)([ibu])>/gi,
			(_, slash: string, tag: string) => `<${slash}${tag.toLowerCase()}>`
		)
		.replace(/&lt;\/?[a-z][^>]*>/gi, '')
		.trim();
}

/** Lines without an end show until the next one starts, for no longer than LONGEST. */
function ended(cues: Cue[]): Cue[] {
	const sorted = cues.toSorted((a, b) => a.start - b.start);
	sorted.forEach((c, i) => {
		if (c.end > c.start) return;
		const next = sorted[i + 1]?.start ?? c.start + LONGEST;
		c.end = Math.min(next, c.start + LONGEST);
	});
	return sorted;
}

/** Runs `fn` over `items`, `n` at a time, in their order. */
async function inBatches<T, R>(
	items: T[],
	n: number,
	fn: (item: T) => Promise<R>
): Promise<R[]> {
	const out: R[] = [];
	for (let i = 0; i < items.length; i += n)
		out.push(...(await Promise.all(items.slice(i, i + n).map(fn))));
	return out;
}
