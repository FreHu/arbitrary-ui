import { analyse } from 'chardet';
import {
	fileTypeOfBytes,
	openedParts,
	SNIFF_BYTES,
	type DocumentPart,
	type NotShown
} from '../plugins';
import type { AuiOptions } from '../infer/aui';
import type { SkippedFile } from './combine';
import { bomEncoding } from './bom';
import { isPasswordProtected } from './compound-file';
import { settleAll } from './settle';
import { onlyLeftOut } from './not-shown';
import { companionName } from './sidecar';
import { stringify } from '../infer/json';
import { messageOf } from '../infer/guards';
import { shorten } from '../infer/shorten';
import { UnreadableFile } from './unreadable';
import { extensionOf } from './file-name';
import { t } from '../i18n/language.svelte';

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

const beyondAscii = (line: string) =>
	[...line].filter((c) => c.charCodeAt(0) > 0x7f).length;

/**
 * Picks, of the first `scan` lines, the one with the most characters beyond ASCII: where a wrong encoding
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
	return best && shorten(best, max + 1);
}

/** Holds an opened file: its bytes, kept so it can be read again in another encoding. */
export interface ReadFile {
	name: string;
	/** Holds its path from the opened folder, where it was read from one. */
	path?: string;
	/** Names its side of a comparison as written (InputFile.key). */
	key?: string;
	/** Stays empty for a file read from its bytes (FileType.document), which has `file` instead and is never read as text again. */
	bytes: Uint8Array;
	decoded: Decoded;
	/** Holds the file itself, for one read from its bytes: its document names it, for the viewer to read back. */
	file?: File;
	/**
	 * Holds the document of a file read from its bytes, to show as it is. `decoded.text` is that
	 * document as JSON, written when first read: a host that shows the value never pays for it.
	 */
	value?: Record<string, unknown>;
	/** Options stated by the file itself (under the reader's options). */
	auiOptions?: AuiOptions;
	/** Says the document holds only the first items of its file (DocumentPart): readFile with `whole` reads them all. */
	part?: DocumentPart;
	/** Says what of a workbook its document doesn't show, and what its sender hid (leavingOut). */
	leftOut?: NotShown;
	/** Marks a file whose bytes are another kind than its name says (`song.mp3` that is a PNG), opened as what they are. */
	misnamed?: boolean;
	/**
	 * Holds why its type couldn't read the file. Its document then only names the file and says so
	 * (unparsedDocument). A host that makes something from the data (an export, a schema) stops on it.
	 */
	error?: string;
}

/** Builds the ReadFile of a file read from its bytes, which shows `doc`. */
function documentRead(file: File, doc: Record<string, unknown>): ReadFile {
	// The document as JSON, written when first asked for: a host that shows `value` never needs it,
	// and for a million rows it is hundreds of MB.
	let text: string | undefined;
	return {
		name: file.name,
		bytes: new Uint8Array(0),
		file,
		value: doc,
		decoded: {
			get text() {
				return (text ??= `${stringify(doc, '\t')}\n`);
			},
			encoding: 'utf-8',
			by: 'utf-8'
		}
	};
}

/**
 * Builds the document of a file its type couldn't read: the file's name, size and type, and the
 * parser's error, so the file still opens and says what is wrong with it. A UnreadableFile's error
 * is in the reader's words, its library's message kept as `detail`.
 */
function unparsedDocument(
	file: File,
	extensions: readonly string[],
	e: unknown
): Record<string, unknown> {
	const plain = e instanceof UnreadableFile;
	// The type its bytes were taken for, by its name's extension when the type has it (`.m4v`, not `.mkv`).
	const own = `.${extensionOf(file.name)}`;
	const extension = extensions.includes(own) ? own : extensions[0];
	return {
		file: file.name,
		fileSize: file.size,
		format: extension.slice(1).toUpperCase(),
		error: plain ? e.why : messageOf(e),
		...(plain && e.detail !== undefined && { detail: e.detail })
	};
}

/** Shows `file` in an unparsedDocument as plain text so a plugin doesn't try to open the unreadable file. */
const UNPARSED_OPTIONS: AuiOptions = { '$.file': { format: 'plain' } };

const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

/**
 * Reads a file; `companion` is the text of the file beside it that joins its document (FileType.companion).
 * Its first bytes decide its type, its name proposing (fileTypeOfBytes); a type that reads only
 * a large file's ends (FileType.reads) gets those, never the whole. Its `lastModified` is when it
 * last changed: a host that makes a File from bytes alone sets it from the file system, or to 0
 * where it doesn't know (the File constructor's default, now, would be wrong).
 * `whole` asks a type that may read only the start of a big file for every item (FileFacts.whole).
 */
export async function readFile(
	file: File,
	companion?: string,
	locale?: string,
	{ whole }: { whole?: boolean } = {}
): Promise<ReadFile> {
	const head = await bytesOf(file.slice(0, SNIFF_BYTES));
	const { type, misnamed } = fileTypeOfBytes(file.name, head);
	const container = containerOf(head);
	// Whatever its name: its kind's reader would only find bytes it can't tell.
	if (container === 'ole' && (await isPasswordProtected(file)))
		return notRead(
			file,
			container,
			t('files.passwordProtected', {
				kind: extensionOf(file.name).startsWith('xls') ? 'workbook' : 'file'
			})
		);
	if (type?.document) {
		const reads = type.reads;
		const partly = reads && file.size > reads.head + reads.tail;
		const facts = {
			...(file.lastModified > 0 && { modified: file.lastModified }),
			...(whole && { whole })
		};
		// Read outside the try: a file the browser can't read (gone from disk) is skipped, not opened.
		const bytes = await bytesOf(partly ? file.slice(0, reads.head) : file);
		const end = partly
			? {
					tail: await bytesOf(file.slice(file.size - reads.tail)),
					size: file.size
				}
			: undefined;
		let opened: Awaited<ReturnType<typeof type.document>>;
		try {
			// Its reader would call it damaged, or a kind it doesn't know.
			if (!file.size) throw new UnreadableFile(t('files.empty'));
			opened = await type.document(file.name, bytes, end, facts);
			const { document, leftOut } = openedParts(opened);
			if (leftOut?.sheets.length && Object.keys(document).length === 0)
				throw new UnreadableFile(onlyLeftOut(leftOut.sheets));
		} catch (e) {
			const doc = unparsedDocument(file, type.extensions, e);
			return {
				...documentRead(file, doc),
				auiOptions: UNPARSED_OPTIONS,
				...(misnamed && { misnamed }),
				error: String(doc.error)
			};
		}
		const { document, auiOptions, part, leftOut } = openedParts(opened);
		const doc =
			companion && type.companion
				? type.companion.join(document, companion)
				: document;
		return {
			...documentRead(file, doc),
			...(auiOptions && { auiOptions }),
			...(part && { part }),
			...(leftOut && { leftOut }),
			...(misnamed && { misnamed })
		};
	}
	// A container no reader here takes would read as its bytes turned to text: say what it is instead.
	if (container) return notRead(file, container);
	const bytes = await bytesOf(file);
	return {
		name: file.name,
		bytes,
		decoded: decodeBytes(bytes, locale)
	};
}

/** Lists the extensions of spreadsheets saved in a format no reader here takes, which XLSX can replace. */
const SHEETS = new Set(['xls', 'xlsb', 'ods', 'fods', 'numbers']);

/**
 * Names the container a file's first bytes state, as its signature has it: OLE's compound file
 * (Office 97–2003: `.xls`, `.doc`, `.msg`; a newer one under a password) or a ZIP archive (`.ods`, `.xlsb`, `.docx`).
 */
function containerOf(head: Uint8Array): 'ole' | 'zip' | undefined {
	const starts = (sig: number[]) => sig.every((b, i) => head[i] === b);
	if (starts([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return 'ole';
	if (starts([0x50, 0x4b, 0x03, 0x04])) return 'zip';
	return undefined;
}

/**
 * Opens a file in a container no reader here takes as its name, size and type, and why: `error`, or that its
 * format isn't read, with what to do.
 */
function notRead(
	file: File,
	container: 'ole' | 'zip',
	error?: string
): ReadFile {
	const extension = extensionOf(file.name);
	const format = (extension || container).toUpperCase();
	const why =
		error
		?? (SHEETS.has(extension)
			? t('files.notReadSheet', { format })
			: t('files.notRead', { format }));
	return {
		...documentRead(file, {
			file: file.name,
			fileSize: file.size,
			format,
			error: why
		}),
		auiOptions: UNPARSED_OPTIONS,
		error: why
	};
}

/**
 * Reads a data file with the file beside it that joins its document (a song's `.lrc`), which
 * `beside` reads by name, undefined when it isn't there. `whole` as readFile's.
 */
export async function readWithCompanion(
	file: File,
	beside: (name: string) => Promise<string | undefined>,
	locale?: string,
	o: { whole?: boolean } = {}
): Promise<ReadFile> {
	const companion = companionName(file.name);
	return readFile(file, companion && (await beside(companion)), locale, o);
}

/**
 * Reads files opened or dropped together. One the browser can't read (gone from disk since, no
 * permission) is skipped with the reason, and the rest still open.
 */
export function readFiles(
	files: Iterable<File>,
	locale?: string
): Promise<{ read: ReadFile[]; unreadable: SkippedFile[] }> {
	return settleAll(
		[...files],
		(f) => f.name,
		(f) => readFile(f, undefined, locale)
	);
}

/** Reads the same file as the encoding the reader picked; the detector's candidates stay. */
export const readAs = (f: ReadFile, encoding: string): ReadFile => ({
	...f,
	decoded: {
		text: decodeAs(f.bytes, encoding),
		encoding,
		by: 'chosen',
		candidates: f.decoded.candidates
	}
});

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
