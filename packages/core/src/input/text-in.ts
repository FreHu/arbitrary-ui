// Makes text of a file's bytes, in the encoding they are in: the one way there is, for the data and for every file
// beside it. Imports no plugin, for a host half that bundles no reader.
import { analyse } from 'chardet';
import { bomEncoding } from './bom';

/** Holds a file's bytes as text, and how its encoding was decided. */
export interface Decoded {
	text: string;
	/** Holds the encoding it was read as, as TextDecoder names it. */
	encoding: string;
	/** Says how the encoding was decided: a byte-order mark said so, the bytes are valid UTF-8, a guess, or the reader picked it. */
	by: 'bom' | 'utf-8' | 'guess' | 'chosen';
	/** Lists, for a guess, what else the bytes could be, best first, the detector's confidence 0–100. */
	candidates?: Candidate[];
}

export interface Candidate {
	encoding: string;
	confidence: number;
	/** Holds the language the detector matched, e.g. `cs`. */
	lang?: string;
}

/**
 * Lists the encodings a locale's files are written in when they aren't Unicode: the GB family for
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

/** The detector reads this much; a guess from the first megabyte is as good as from all of it. */
const SAMPLE = 1 << 20;

/** Returns the name TextDecoder knows an encoding by, or undefined if it can't decode it. */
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

/** Reads the first `length` bytes of a text file, which may end inside a character: by its byte-order mark, else as UTF-8. */
export const decodeStart = (bytes: Uint8Array, length: number): string =>
	decodeAs(bytes.subarray(0, length), bomEncoding(bytes) ?? 'utf-8');

/**
 * Lists every encoding a browser's TextDecoder reads (the WHATWG Encoding Standard's), for picking by hand.
 * Leaves out the ones this runtime can't decode: a VS Code fork's extension host on Node 22 has no
 * iso-8859-16.
 */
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
].filter((e) => decoderName(e) !== undefined);

/** Tells whether the encoding was a guess or a pick, which the reader should be shown. */
export const uncertain = (d: Pick<Decoded, 'by'>) =>
	d.by === 'guess' || d.by === 'chosen';

/**
 * Reads a file's bytes: by its byte-order mark, as UTF-8 when they are valid UTF-8 (plain ASCII
 * is), else as the encoding the detector thinks likeliest among those the browser decodes. The
 * reader's `locale` breaks a tie the detector can't (see withScriptFirst).
 */
export function decodeBytes(bytes: Uint8Array, locale?: string): Decoded {
	const marked = bomEncoding(bytes);
	if (marked)
		return {
			text: decodeAs(bytes, marked),
			encoding: marked,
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

/** Reads a Blob's bytes. */
export const bytesOf = async (blob: Blob) =>
	new Uint8Array(await blob.arrayBuffer());

/** Reads a file by its path; undefined where there is none. Throws where it can't be read. */
export type ReadBytes = (path: string) => Promise<Uint8Array | undefined>;

/** Reads the text of a file beside the data (options, CSS, a schema) from its bytes, as decodeBytes reads the data's. */
export const textIn = (bytes: Uint8Array): string => decodeBytes(bytes).text;

/** Reads a file's text as textIn does, for a host that holds it as a Blob: its own `text()` guesses no encoding. */
export const textOfBlob = async (blob: Blob): Promise<string> =>
	textIn(await bytesOf(blob));
