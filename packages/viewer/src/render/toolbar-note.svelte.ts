import { createContext, untrack } from 'svelte';
import type { Attachment } from 'svelte/attachments';

/**
 * Holds a note on what a block shows (a markdown fence's "CSV, decoded from base64") for the toolbar of
 * the table or code that shows it, and counts the toolbars showing it: while none does, the block
 * shows the note on a line of its own.
 */
export class ToolbarNote {
	placed = $state(0);
	readonly #text: () => string;

	constructor(text: () => string) {
		this.#text = text;
	}

	get text() {
		return this.#text();
	}

	/** Counts the element it is on as showing the note, for as long as it is on the page. */
	readonly shown: Attachment = () => {
		// Counted, not read: the attachment mustn't run again because the count changed.
		untrack(() => this.placed++);
		return () => {
			untrack(() => this.placed--);
		};
	};
}

const [getNote, setNote] = createContext<ToolbarNote>();

/** Offers `note` to the first toolbar below: a document-level table's, or the code shown for it. */
export const markToolbarNote = (note: ToolbarNote) => setNote(note);

/** Finds the note offered to this toolbar, if any. */
export function toolbarNote(): ToolbarNote | undefined {
	try {
		return getNote();
	} catch {
		return undefined;
	}
}
