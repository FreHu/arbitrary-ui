import type { DuplicateKey } from '@arbitrary-ui/core/infer/duplicates';
import type { CsvProblems, ReadOptions } from '@arbitrary-ui/core/infer/csv';
import type { AuiOptions, Path } from '@arbitrary-ui/core/infer/aui';
import type { TextFormat } from '@arbitrary-ui/core/infer/locate';
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { numberSpellings } from '@arbitrary-ui/core/infer/spelling';
import type { DocumentText } from '@arbitrary-ui/viewer/render/context';
import { markdownCheck } from '@arbitrary-ui/viewer/render/markdown-check.svelte.ts';
import { readAsText, readText } from '@arbitrary-ui/viewer/source';

/** Holds a document shown as a value rather than read from the editor's text (see ParsedText.read). */
export interface FromBytes {
	text: string;
	value: unknown;
}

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
		if (src === fromBytes?.text) {
			this.#show(fromBytes.value);
			return;
		}
		if (!src.trim()) {
			this.hasValue = false;
			this.readFrom = undefined;
			this.#clearProblems();
			return;
		}
		// Reading a long markdown text on the page could freeze it.
		const verdict = markdownCheck.verdict(src, name, again);
		if (verdict === 'checking') return;
		try {
			const r =
				verdict === 'slow' ? readAsText(src) : readText(src, name, options);
			this.value = r.value;
			this.readFrom = src;
			this.comments = r.comments;
			this.duplicates = r.duplicates;
			this.csvProblems = r.csvProblems;
			this.markdownAsText = !!r.markdownAsText;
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
		} catch (e) {
			this.error = messageOf(e);
		}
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
		this.#clearProblems();
	}

	/** Clears what the reader was told about the last text read. */
	#clearProblems() {
		this.error = undefined;
		this.duplicates = undefined;
		this.csvProblems = undefined;
		this.markdownAsText = false;
	}
}
