// Reads a document's text for the document layer every host shows (Viewer.svelte, the web app,
// the Chrome extension): the value, how it is written in the text, and what the reader is told about it.
// A text that fails to read keeps the last document that did, until the host opens another.
import type { AuiOptions, Path } from '@arbitrary-ui/core/infer/aui';
import type { DuplicateKey } from '@arbitrary-ui/core/infer/duplicates';
import type { TablePart } from '@arbitrary-ui/core/infer/table-parts';
import {
	readingKey,
	type CsvProblems,
	type ReadOptions
} from '@arbitrary-ui/core/infer/formats/csv';
import type { LogFormat } from '@arbitrary-ui/core/infer/formats/logs';
import type { Complexity } from '@arbitrary-ui/core/infer/formats/too-complex';
import { isBranch } from '@arbitrary-ui/core/infer/find';
import { messageOf, valueAt } from '@arbitrary-ui/core/infer/guards';
import { readerKindOf } from '@arbitrary-ui/core/infer/file-names';
import { readingOf, type Parsed } from '@arbitrary-ui/core/infer/wire';
import {
	csvValueRanges,
	valueRange,
	type TextFormat,
	type TextRange,
	type TextReading
} from '@arbitrary-ui/core/infer/locate';
import { numberSpellings } from '@arbitrary-ui/core/infer/spelling';
import type { DocSource } from '../render/doc-source';
import type { DocumentText } from '../render/context';
import { firstEntries } from '../render/diagram/outline-model.svelte';
import { markdownCheck } from '../render/markdown/markdown-check.svelte';
import { readDocument } from '../source';

/** Holds a document already read (a file read from its bytes), shown while the text is still `text`. */
export interface FromBytes {
	text: string;
	value: unknown;
}

/** Holds what the layer shows of a document, read once: every field the same object until it changes. */
export interface DocumentRead {
	value: unknown;
	/** Says there is a document to show: false for empty text, or a new document that doesn't read. */
	hasValue: boolean;
	/** Holds the options the text states itself (Parsed.comments): comments, a table's headings. */
	comments?: AuiOptions;
	/** Holds the text itself, when the value is just that text read as JSON (see DocSource). */
	source?: DocSource;
	/** Holds the text `value` was read from, which places found in it (duplicate keys, rows) are offsets into. */
	readFrom?: string;
	/** Holds the text and how it was read, for what shows a value as written (Preview's `text`). */
	text?: DocumentText;
	/** Holds the text the outline reads numbers from as written (`1.50`); JSON and YAML only. */
	spelledFrom?: { text: string; format: 'json' | 'yaml' };
	/** Holds what the text was last read as; it stays while a half-typed text fails to read. */
	format: TextFormat;
	/**
	 * Says how the text was read where its format leaves a choice: a CSV read without a header gives
	 * `header: false`. Finding a place in the text (locate, pathAt) and editing it go by this, so they
	 * agree with the read on which line is which row.
	 */
	reading: TextReading;
	/** Says which format a log is in. */
	log?: LogFormat;
	/** Marks tab-separated data. */
	tabs: boolean;
	/** Says why the text doesn't read; the last document that did stays, faded. */
	error?: string;
	duplicates?: DuplicateKey[];
	csvProblems?: CsvProblems;
	cutLines?: Parsed['cutLines'];
	/** Lists the columns with cells that don't read as the file writes numbers and dates (Parsed.unread). */
	unread?: Parsed['unread'];
	/** Holds the JSON Schema the text's format comes with (Parsed.schema). */
	schema?: string;
	/** Says what a JSON Web Token's contents are worth (TokenNote). */
	token?: Parsed['token'];
	/** Lists where a CSV's tables are (Parsed.tables): the page shows them as tables, their totals as footers. */
	tables?: TablePart[];
	/** Marks a markdown file shown as its text: laying it out would take too long (markdownCheck). */
	markdownAsText: boolean;
	/** Says how a file too complex for its parser is, shown as its text (TooComplex). */
	tooComplex?: Complexity;
	/** Says how the JSON was wrapped when it wasn't bare (a `)]}'` guard removed, chunk lengths). */
	framing?: string;
	/** Marks `value` as the document the host read from bytes (FromBytes), not from the text. */
	fromBytes: boolean;
	/** Marks a long markdown text still being timed (markdownCheck), with no document before it to keep. */
	checking?: boolean;
}

/** Holds no document. */
export const NO_DOCUMENT: DocumentRead = Object.freeze({
	value: undefined,
	hasValue: false,
	format: 'json',
	tabs: false,
	reading: {},
	markdownAsText: false,
	fromBytes: false
});

/** Holds no document yet: a long markdown text is being timed before it reads (markdownCheck). */
const CHECKING: DocumentRead = Object.freeze({
	...NO_DOCUMENT,
	checking: true
});

/**
 * Reads `text`, named `name`, as every host shows it (readDocument: a markdown text found `slow`, and
 * a file too complex for its parser, as their text). Throws where the text doesn't read.
 */
export function readShown(
	text: string,
	name: string | undefined,
	options: ReadOptions | undefined,
	slow = false
): DocumentRead {
	const r = readDocument(text, name, options, slow);
	const spelledAs = r.source ? 'json' : r.parsed.yaml && 'yaml';
	return {
		value: r.value,
		hasValue: true,
		comments: r.comments,
		source: r.source,
		readFrom: text,
		text: r.text,
		spelledFrom: spelledAs ? { text, format: spelledAs } : undefined,
		format: r.textFormat,
		log: r.parsed.log,
		tabs: r.parsed.csv === '\t',
		reading: readingOf(r, options),
		duplicates: r.duplicates,
		csvProblems: r.csvProblems,
		cutLines: r.cutLines,
		unread: r.parsed.unread,
		schema: r.parsed.schema,
		token: r.parsed.token,
		tables: r.parsed.tables,
		markdownAsText: !!r.markdownAsText,
		tooComplex: r.tooComplex,
		framing: r.parsed.framing,
		fromBytes: false
	};
}

/** Shows `value` as the document, with nothing about how it was written in a text. */
export const valueShown = (
	value: unknown,
	fromBytes = false
): DocumentRead => ({
	...NO_DOCUMENT,
	value,
	hasValue: true,
	fromBytes
});

/**
 * Tells how the values among an object's or list's first `limit` entries are written in the text, by key, where
 * they were read as something else: a number of any format, a CSV's date or missing value.
 */
export type Spellings = (
	path: Path,
	limit: number
) => Map<string, string> | undefined;

/** Finds how values are written in the text, for the outline; undefined for a format whose text isn't looked through. */
export function spellingsOf(read: DocumentRead): Spellings | undefined {
	const { spelledFrom: from, readFrom: text, format } = read;
	const entriesAt = (path: Path, limit: number) => {
		const holder = valueAt(read.value, path);
		return isBranch(holder) ? firstEntries(holder, limit) : [];
	};
	const isNumber = (v: unknown) =>
		typeof v === 'number' || typeof v === 'bigint';
	if (from)
		return (path, limit) =>
			entriesAt(path, limit).some(([, v]) => isNumber(v))
				? numberSpellings(from.text, from.format, path, limit)
				: undefined;
	if (text === undefined || (format !== 'csv' && format !== 'ndjson'))
		return undefined;
	const lines = (s: string) => s.replaceAll('\r\n', '\n');
	// Where a CSV's cells are is worked out once, as the first is asked for.
	let placeOf: ((path: Path) => TextRange | undefined) | undefined;
	return (path, limit) => {
		placeOf ??=
			format === 'csv'
				? csvValueRanges(text, read.reading)
				: (at) => valueRange(text, at, format);
		const out = new Map<string, string>();
		for (const [key, value] of entriesAt(path, limit)) {
			if (isBranch(value) || (format === 'ndjson' && !isNumber(value)))
				continue;
			const place = placeOf([...path, key]);
			if (!place) continue;
			const there = lines(
				text.slice(place.start, place.end).replaceAll('""', '"')
			);
			// A text found there reads as itself: what else is there is its quotes, spaces or the rest of a note's line.
			if (typeof value === 'string' && there.includes(lines(value))) continue;
			const written = there.trim().replace(/^"(.*)"$/s, '$1');
			if (written && written !== String(value)) out.set(String(key), written);
		}
		return out;
	};
}

/** Holds what one read of the layer went by: reading the same again gives the same document. */
export interface DocumentInput {
	text: string;
	name?: string;
	/**
	 * Names the document open: another one is a new document, whose text that doesn't read shows
	 * nothing rather than the one before. Unset, the file's name names it.
	 */
	document?: string;
	fromBytes?: FromBytes;
	/** Says how a table's cells read (a CSV's words for a missing value, its columns of versions and of lists). */
	options?: ReadOptions;
}

const sameRead = (a: DocumentInput, b: DocumentInput) =>
	a.text === b.text
	&& a.name === b.name
	&& a.fromBytes?.text === b.fromBytes?.text
	&& a.fromBytes?.value === b.fromBytes?.value
	&& readingKey(a.options) === readingKey(b.options);

/**
 * Reads a document's text again each time it changes and keeps what it showed: the same text read
 * again gives the same document, so no view draws it again; a text that doesn't read keeps the last
 * document that did, with the error, until another document opens (`opened`, or a new name). Holds
 * no state of its own: a `$derived` may call it, and a host keeps what it returns as state.
 */
export class DocumentReader {
	#shown: DocumentRead = NO_DOCUMENT;
	/** Remembers what the document shown was read from, so the same read isn't done twice. */
	#last: DocumentInput | undefined;
	/** Names the document open, as DocumentInput.document does. */
	#document: string | undefined;
	/** Marks a document just opened: until its text reads, there is no last document of its own to keep. */
	#opened = false;

	/** Holds what the last read showed. */
	get shown() {
		return this.#shown;
	}

	/**
	 * Says another document opens: a text of it that doesn't read then shows nothing, not the one
	 * before, and the same text is read anew.
	 */
	opened() {
		this.#opened = true;
		this.#last = undefined;
	}

	/**
	 * Reads `input`. A long markdown text is first timed in a worker: until then the last document
	 * stays, and `again` runs once the verdict is in.
	 */
	read(input: DocumentInput, again?: () => void): DocumentRead {
		const document = input.document ?? input.name;
		if (document !== this.#document) {
			this.opened();
			this.#document = document;
		}
		if (this.#last && sameRead(this.#last, input)) {
			// Back to the text it read after an edit that didn't read: what was wrong is gone.
			if (this.#shown.error) this.#shown = { ...this.#shown, error: undefined };
			return this.#shown;
		}
		const { text, name, fromBytes } = input;
		if (fromBytes && text === fromBytes.text)
			return this.#keep(valueShown(fromBytes.value, true), input);
		// An empty markdown file is a document with nothing in it yet, to write into (Edit).
		if (!text.trim() && !(name && readerKindOf(name) === 'markdown')) {
			this.#last = undefined;
			return (this.#shown = NO_DOCUMENT);
		}
		const verdict = markdownCheck.verdict(text, name, again);
		if (verdict === 'checking')
			// A document just opened has no view of its own yet: nothing shows, not "the text is empty".
			return this.#shown.hasValue ? this.#shown : CHECKING;
		try {
			return this.#keep(
				this.readAnew(text, name, input.options, verdict === 'slow'),
				input
			);
		} catch (e) {
			const error = messageOf(e);
			// Kept for an edit that breaks the text, not for another document that doesn't read.
			if (this.#opened) {
				this.#last = undefined;
				return (this.#shown = { ...NO_DOCUMENT, error });
			}
			return (this.#shown = { ...this.#shown, error });
		}
	}

	/**
	 * Reads a text not read so before; throws where it doesn't read. A host that shows something of its own for
	 * some texts (a response cut off partway) overrides it, and gives the viewer its reader (ViewerDoc.reader).
	 */
	protected readAnew(...input: Parameters<typeof readShown>): DocumentRead {
		return readShown(...input);
	}

	#keep(shown: DocumentRead, input: DocumentInput) {
		this.#opened = false;
		this.#last = input;
		return (this.#shown = shown);
	}
}
