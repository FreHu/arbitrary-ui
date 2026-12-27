import {
	DocumentReader,
	spellingsOf,
	type DocumentInput,
	type DocumentRead
} from './read';

/**
 * Holds what a host's text reads as, as state, for a host that reads it when it chooses (the web
 * app, debounced while the reader types): DocumentReader's document, each field its own state, so
 * a view of the value doesn't run again when only the error changes.
 */
export class DocumentState {
	#reader = new DocumentReader();
	// Raw: the document is never mutated, and deep proxies made walking 100k rows ~100x slower.
	#read = $state.raw<DocumentRead>(this.#reader.shown);
	/** Holds the whole of what the last read showed, for the layer's bars. */
	read = $derived(this.#read);
	value = $derived(this.#read.value);
	hasValue = $derived(this.#read.hasValue);
	comments = $derived(this.#read.comments);
	source = $derived(this.#read.source);
	readFrom = $derived(this.#read.readFrom);
	text = $derived(this.#read.text);
	format = $derived(this.#read.format);
	log = $derived(this.#read.log);
	tabs = $derived(this.#read.tabs);
	reading = $derived(this.#read.reading);
	error = $derived(this.#read.error);
	duplicates = $derived(this.#read.duplicates);
	csvProblems = $derived(this.#read.csvProblems);
	unread = $derived(this.#read.unread);
	cutLines = $derived(this.#read.cutLines);
	tables = $derived(this.#read.tables);
	/** Reads a number as written in the text, for the outline; undefined where the text isn't JSON or YAML. */
	spellings = $derived(spellingsOf(this.#read));

	/** Reads `input` (see DocumentReader.read); `again` runs once a long markdown text's check is in. */
	readText(input: DocumentInput, again?: () => void) {
		this.#read = this.#reader.read(input, again);
	}

	/** Says another document opens (see DocumentReader.opened). */
	opened() {
		this.#reader.opened();
	}
}
