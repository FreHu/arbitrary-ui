import { analyse } from 'chardet';
import { fileTypeOfBytes, SNIFF_BYTES } from '../plugins';
import type { SkippedFile } from './combine';

/** A file's bytes as text, and how its encoding was decided. */
export interface Decoded {
	text: string;
	/** The encoding it was read as, as TextDecoder names it. */
	encoding: string;
	/** A byte-order mark said so, the bytes are valid UTF-8, a guess, or the reader picked it. */
	by: 'bom' | 'utf-8' | 'guess' | 'chosen';
	/** For a guess: what else the bytes could be, best first, the detector's confidence 0–100. */
	candidates?: Candidate[];
}

export interface Candidate {
	encoding: string;
	confidence: number;
	/** The language the detector matched, e.g. `cs`. */
	lang?: string;
}

/** The UTF-8 byte-order mark, read and written. */
export const UTF8_BOM = [0xef, 0xbb, 0xbf];

/**
 * The encodings a locale's files are written in when they aren't Unicode: the GB family for
 * Simplified Chinese, Big5 for Traditional, Shift_JIS and EUC-JP for Japanese (Windows exports
 * are Shift_JIS), EUC-KR (which decodes as CP949) for Korean.
 */
function localEncodings(locale: string | undefined): string[] {
	if (!locale) return [];
	const tag = locale.toLowerCase();
	switch (tag.split('-')[0]) {
		case 'zh':
			return /-(tw|hk|mo)\b|hant/.test(tag) ? ['big5'] : ['gbk', 'gb18030'];
		case 'ja':
			return ['shift_jis', 'euc-jp'];
		case 'ko':
			return ['euc-kr'];
		default:
			return [];
	}
}

/**
 * The reader's locale breaks a tie the detector cannot: among the candidates it is equally sure
 * of, one in an encoding the locale's files are written in goes first. A candidate the detector
 * is more sure of is never moved.
 */
function withScriptFirst(
	candidates: Candidate[],
	locale: string | undefined
): Candidate[] {
	const local = localEncodings(locale);
	if (local.length === 0 || candidates.length < 2) return candidates;
	const top = candidates[0].confidence;
	const wanted = (c: Candidate) => local.includes(c.encoding);
	if (wanted(candidates[0])) return candidates;
	const at = candidates.findIndex(
		(c, i) => i > 0 && c.confidence === top && wanted(c)
	);
	if (at < 0) return candidates;
	return [
		candidates[at],
		...candidates.slice(0, at),
		...candidates.slice(at + 1)
	];
}

const BOMS: [number[], string][] = [
	[UTF8_BOM, 'utf-8'],
	[[0xfe, 0xff], 'utf-16be'],
	[[0xff, 0xfe], 'utf-16le']
];

/** The detector reads this much; a guess from the first megabyte is as good as from all of it. */
const SAMPLE = 1 << 20;

/** The name TextDecoder knows an encoding by, or undefined if it can't decode it. */
function decoderName(label: string): string | undefined {
	try {
		return new TextDecoder(label).encoding;
	} catch {
		return undefined;
	}
}

/** Reads bytes as the encoding given. */
export function decodeAs(bytes: Uint8Array, encoding: string): string {
	return new TextDecoder(encoding).decode(bytes);
}

/** Every encoding a browser's TextDecoder reads (the WHATWG Encoding Standard's), for picking by hand. */
export const ENCODINGS = [
	'utf-8',
	'utf-16le',
	'utf-16be',
	'windows-1250',
	'windows-1251',
	'windows-1252',
	'windows-1253',
	'windows-1254',
	'windows-1255',
	'windows-1256',
	'windows-1257',
	'windows-1258',
	'windows-874',
	'iso-8859-2',
	'iso-8859-3',
	'iso-8859-4',
	'iso-8859-5',
	'iso-8859-6',
	'iso-8859-7',
	'iso-8859-8',
	'iso-8859-10',
	'iso-8859-13',
	'iso-8859-14',
	'iso-8859-15',
	'iso-8859-16',
	'ibm866',
	'koi8-r',
	'koi8-u',
	'macintosh',
	'x-mac-cyrillic',
	'shift_jis',
	'euc-jp',
	'iso-2022-jp',
	'euc-kr',
	'gbk',
	'gb18030',
	'big5'
];

const beyondAscii = (line: string) =>
	[...line].filter((c) => c.charCodeAt(0) > 0x7f).length;

/**
 * Of the first `scan` lines, the one with the most characters beyond ASCII: where a wrong encoding
 * shows most (a header often has a letter or two that read the same either way). Cut to `max`.
 */
export function sampleLine(
	text: string,
	max = 120,
	scan = 500
): string | undefined {
	let best: string | undefined;
	let most = 0;
	for (const line of text.split('\n', scan)) {
		const n = beyondAscii(line);
		if (n > most) [best, most] = [line, n];
	}
	return best && (best.length > max ? `${best.slice(0, max)}…` : best);
}

/** An opened file: its bytes, kept so it can be read again in another encoding. */
export interface ReadFile {
	name: string;
	/** Empty for a file read from its bytes (FileType.document), which has `file` instead and is never read as text again. */
	bytes: Uint8Array;
	decoded: Decoded;
	/** A file read from its bytes, itself: its document names it, for the viewer to read back. */
	file?: File;
	/** A file read from its bytes: its document, to show as it is. `decoded.text` is that document as JSON, for the editor. */
	value?: Record<string, unknown>;
	/** Its bytes are another kind than its name says (`song.mp3` that is a PNG): opened as what they are. */
	misnamed?: boolean;
}

const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

/**
 * `companion`: the text of the file beside it that joins its document (FileType.companion).
 * Its first bytes decide its type, its name proposing (fileTypeOfBytes); a type that reads only
 * a large file's ends (FileType.reads) gets those, never the whole.
 */
export async function readFile(
	file: File,
	companion?: string,
	locale?: string
): Promise<ReadFile> {
	const head = await bytesOf(file.slice(0, SNIFF_BYTES));
	const { type, misnamed } = fileTypeOfBytes(file.name, head);
	if (type?.document) {
		const reads = type.reads;
		const partly = reads && file.size > reads.head + reads.tail;
		let doc = partly
			? await type.document(
					file.name,
					await bytesOf(file.slice(0, reads.head)),
					{
						tail: await bytesOf(file.slice(file.size - reads.tail)),
						size: file.size
					}
				)
			: await type.document(file.name, await bytesOf(file));
		if (companion && type.companion) doc = type.companion.join(doc, companion);
		return {
			name: file.name,
			bytes: new Uint8Array(0),
			file,
			value: doc,
			...(misnamed && { misnamed }),
			decoded: {
				text: `${JSON.stringify(doc, null, '\t')}\n`,
				encoding: 'utf-8',
				by: 'utf-8'
			}
		};
	}
	const bytes = await bytesOf(file);
	return {
		name: file.name,
		bytes,
		decoded: decodeBytes(bytes, locale)
	};
}

/**
 * Files opened or dropped together. One the browser can't read (gone from disk since, no
 * permission) is skipped with the reason, and the rest still open.
 */
export async function readFiles(
	files: Iterable<File>,
	locale?: string
): Promise<{ read: ReadFile[]; unreadable: SkippedFile[] }> {
	const list = [...files];
	const settled = await Promise.allSettled(
		list.map((f) => readFile(f, undefined, locale))
	);
	const read: ReadFile[] = [];
	const unreadable: SkippedFile[] = [];
	settled.forEach((s, i) => {
		if (s.status === 'fulfilled') read.push(s.value);
		else
			unreadable.push({
				name: list[i].name,
				error: s.reason instanceof Error ? s.reason.message : String(s.reason)
			});
	});
	return { read, unreadable };
}

/** The same file read as the encoding the reader picked; the detector's candidates stay. */
export const readAs = (f: ReadFile, encoding: string): ReadFile => ({
	...f,
	decoded: {
		text: decodeAs(f.bytes, encoding),
		encoding,
		by: 'chosen',
		candidates: f.decoded.candidates
	}
});

/** Whether the encoding was a guess or a pick, which the reader should be shown. */
export const uncertain = (d: Decoded) => d.by === 'guess' || d.by === 'chosen';

/**
 * Reads a file's bytes: by its byte-order mark, as UTF-8 when they are valid UTF-8 (plain ASCII
 * is), else as the encoding the detector thinks likeliest among those the browser decodes. The
 * reader's `locale` breaks a tie the detector can't (see withScriptFirst).
 */
export function decodeBytes(bytes: Uint8Array, locale?: string): Decoded {
	for (const [mark, encoding] of BOMS)
		if (mark.every((b, i) => bytes[i] === b))
			return {
				text: decodeAs(bytes, encoding),
				encoding,
				by: 'bom'
			};
	try {
		const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
		return {
			text,
			encoding: 'utf-8',
			by: 'utf-8'
		};
	} catch {
		// Not UTF-8: guessed below.
	}
	const found: Candidate[] = [];
	for (const m of analyse(bytes.subarray(0, SAMPLE))) {
		const encoding = decoderName(m.name);
		if (encoding && !found.some((c) => c.encoding === encoding))
			found.push({
				encoding,
				confidence: m.confidence,
				lang: m.lang
			});
	}
	const candidates = withScriptFirst(found, locale);
	// Nothing fits: UTF-8 with the bad bytes replaced shows where the trouble is.
	const encoding = candidates[0]?.encoding ?? 'utf-8';
	return {
		text: decodeAs(bytes, encoding),
		encoding,
		by: 'guess',
		candidates
	};
}
