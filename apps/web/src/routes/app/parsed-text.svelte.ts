import type { DuplicateKey } from '@arbitrary-ui/core/infer/duplicates';
import type {
	CsvProblems,
	ReadOptions
} from '@arbitrary-ui/core/infer/formats/csv';
import type { AuiOptions, Path } from '@arbitrary-ui/core/infer/aui';
import type { TextFormat } from '@arbitrary-ui/core/infer/locate';
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { numberSpellings } from '@arbitrary-ui/core/infer/spelling';
import type { DocumentText } from '@arbitrary-ui/viewer/render/context';
import { markdownCheck } from '@arbitrary-ui/viewer/render/markdown/markdown-check.svelte.ts';
import type { Complexity } from '@arbitrary-ui/core/infer/formats/too-complex';
import { readDocument } from '@arbitrary-ui/viewer/source';

/** Holds a document shown as a value rather than read from the editor's text (see ParsedText.read). */
export interface FromBytes {
	text: string;
	value: unknown;
}

/** Holds what a read of the text went by: reading the same again gives the same document. */
interface LastRead {
	src: string;
	name: string | undefined;
	fromBytes: FromBytes | undefined;
	/** Holds the missing-value words, one per line. */
	missing: string | undefined;
}

const sameRead = (a: LastRead, b: LastRead) =>
	a.src === b.src
	&& a.name === b.name
	&& a.fromBytes === b.fromBytes
	&& a.missing === b.missing;

/**
 * Holds what the editor's text reads as: the value the panes show, how it was written, and what the
 * reader is told about it. Half-typed text that fails to read keeps the last value and says why.
 */
export class ParsedText {
	// Raw: the document is never mutated, and deep proxies made walking 100k rows ~100x slower.
	value = $state.raw<unknown>(undefined);
	comments = $state.raw<AuiOptions>();
	/** Holds the text itself, when `value` is just that text read as JSON: the schema check copies it instead. */
	source = $state.raw<{ text: string }>();
	/** Holds the text last read into `value`, which places found in it (duplicate keys, rows) are offsets into. */
	readFrom = $state.raw<string>();
	/** Holds the text `value` was read from and how: a value shown as code shows it as written. */
	text = $state.raw<DocumentText>();
	/** Holds the text the data was parsed from, where the outline can read its numbers as written. */
	#spelledFrom = $state.raw<{ text: string; format: 'json' | 'yaml' }>();
	/** Reads a number as the text wrote it, for the outline; undefined where the text isn't JSON or YAML. */
	spellings = $derived.by(() => {
		const from = this.#spelledFrom;
		return (
			from
			&& ((path: Path, limit: number) =>
				numberSpellings(from.text, from.format, path, limit))
		);
	});
	hasValue = $state(false);
	error = $state<string>();
	/** Lists keys the text writes more than once in an object: the document shows the last of each. */
	duplicates = $state.raw<DuplicateKey[]>();
	/** Holds what in a CSV's text the reader is told about: stray quotes, rows wider than the header. */
	csvProblems = $state.raw<CsvProblems>();
	/** Marks a markdown file shown as its text: laying it out would take too long (markdownCheck). */
	markdownAsText = $state(false);
	/** Says how a file too complex for its parser is, shown as its text (TooComplex). */
	tooComplex = $state<Complexity>();
	/** Holds what the data was last read as; it stays while half-typed text fails to parse. */
	format = $state<TextFormat>('json');
	/** Marks tab-separated data, for the file name shown. */
	tabs = $state(false);

	/**
	 * Reads `src`, named `name` (a `.md` file is markdown). Text that is `fromBytes`' shows its value
	 * instead: a file read from its bytes, or a folder's rows. A long markdown text is first timed in a
	 * worker; until then the last document stays, and `again` runs once the verdict is in. A table's
	 * cells read as `options` say.
	 */
	read(
		src: string,
		name: string | undefined,
		fromBytes: FromBytes | undefined,
		again: () => void,
		options: ReadOptions = {}
	) {
		const read: LastRead = {
			src,
			name,
			fromBytes,
			missing: options.missing?.join('\n')
		};
		// Read once already: the page reads its text as it starts, and again once the text has stopped
		// changing. Reading it anew would make a new document of the same one, which every view then
		// draws again, and a picture's file is read again.
		if (this.#last && sameRead(this.#last, read)) {
			// Back to the text it read after an edit that didn't read: what was wrong is gone.
			this.error = undefined;
			return;
		}
		if (src === fromBytes?.text) {
			this.#show(fromBytes.value);
			this.#last = read;
			return;
		}
		if (!src.trim()) {
			this.#drop();
			this.#clearProblems();
			return;
		}
		// Reading a long markdown text on the page could freeze it.
		const verdict = markdownCheck.verdict(src, name, again);
		if (verdict === 'checking') return;
		try {
			const r = readDocument(src, name, options, verdict === 'slow');
			this.value = r.value;
			this.readFrom = src;
			this.comments = r.comments;
			this.duplicates = r.duplicates;
			this.csvProblems = r.csvProblems;
			this.markdownAsText = !!r.markdownAsText;
			this.tooComplex = r.tooComplex;
			this.source = r.source;
			this.text = r.text;
			const spelledAs = r.source ? 'json' : r.parsed.yaml && 'yaml';
			this.#spelledFrom = spelledAs
				? { text: src, format: spelledAs }
				: undefined;
			this.format = r.textFormat;
			this.tabs = r.parsed.csv === '\t';
			this.hasValue = true;
			this.error = undefined;
			this.#opened = false;
			this.#last = read;
		} catch (e) {
			this.error = messageOf(e);
			// Kept for an edit that breaks the text, not for another document that doesn't read.
			if (this.#opened) this.#drop();
		}
	}

	/** Marks the document just opened: until its text reads, there is no last value of its own to keep. */
	#opened = false;

	/**
	 * Forgets the document shown before another opens: a text of the new one that doesn't read then
	 * shows nothing rather than the one before.
	 */
	forget() {
		this.#opened = true;
		this.#last = undefined;
	}

	/** Remembers what the value shown was last read from, so the same read isn't done twice. */
	#last: LastRead | undefined;

	/** Shows no document. */
	#drop() {
		this.#last = undefined;
		this.value = undefined;
		this.hasValue = false;
		this.readFrom = undefined;
	}

	/** Shows `value` as the document, with nothing about how a text wrote it. */
	#show(value: unknown) {
		this.value = value;
		this.readFrom = undefined;
		this.comments = undefined;
		this.source = undefined;
		this.text = undefined;
		this.#spelledFrom = undefined;
		this.format = 'json';
		this.tabs = false;
		this.hasValue = true;
		this.#opened = false;
		this.#clearProblems();
	}

	/** Clears what the reader was told about the last text read. */
	#clearProblems() {
		this.error = undefined;
		this.duplicates = undefined;
		this.csvProblems = undefined;
		this.markdownAsText = false;
		this.tooComplex = undefined;
	}
}
