import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import {
	ViewChoices,
	type Choice,
	type KeptChoices
} from './view-choices.svelte';

/** Describes how a host keeps what the reader changed in the view (Save view), for one that can. */
export interface SaveView {
	/**
	 * Writes the changes into the document's aui file: on the reader's Save, or by itself (`atOnce`).
	 * `always`: the reader also chose to save such changes at once from now on, for every file.
	 */
	save(edits: AuiEdit[], how?: { always?: boolean; atOnce?: boolean }): void;
	/** Names the aui file they go into; unset, the host asks which. */
	file?: string;
	/** Saves at once, without asking (the reader chose so). */
	atOnce?: boolean;
	/** Says options are in no file yet, though the view has no change of its own: Save, from a click, puts them there. */
	waits?: boolean;
	/** Says in words why no file can keep the view: Save is off, and the changes stay unsaved. */
	nowhere?: string;
	/** Marks the aui file as not JSON: nothing can be written into it, so Save is off and nothing saves at once. */
	invalid?: boolean;
}

/**
 * Holds what the reader chose in the view (`choices`), those choices as edits to the options, and
 * counts Discards: each forgets the choices and makes the views anew, as the options describe them.
 * One per document shown, shared by every pane that shows it: a new document makes a new one.
 */
export class ViewEdits {
	readonly choices: ViewChoices;
	edits = $state.raw<AuiEdit[]>([]);
	run = $state(0);

	/** Starts with `choices`: the ones a visit before left (toJSON). */
	constructor(choices: KeptChoices | readonly Choice[] = []) {
		this.choices = new ViewChoices(choices);
	}

	/** Takes the view's changes; a plain copy, since they may hold reactive state a host can't post. */
	take = (edits: AuiEdit[]) => {
		this.edits = $state.snapshot<AuiEdit[]>(edits);
	};

	/** Gives the choices to keep for the next visit. */
	toJSON() {
		return this.choices.kept;
	}

	/** Tells that the reader chose nothing in the view. */
	get empty(): boolean {
		const { choices, comparisons } = this.toJSON();
		return !choices.length && !comparisons?.length && !this.edits.length;
	}

	/** Gives a copy that goes on by itself: a change to either leaves the other. */
	copy(): ViewEdits {
		const copy = new ViewEdits(this.toJSON());
		copy.edits = this.edits;
		return copy;
	}

	discard() {
		this.choices.reset();
		this.run++;
	}
}
