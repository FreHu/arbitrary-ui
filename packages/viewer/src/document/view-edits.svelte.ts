import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';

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
	/** Marks the aui file as not JSON: nothing can be written into it, so Save is off and nothing saves at once. */
	invalid?: boolean;
}

/**
 * Holds what the reader changed in the view against the options, and counts Discards: each makes
 * the views anew, as the options describe them. One per document shown, shared by every pane that
 * shows it.
 */
export class ViewEdits {
	edits = $state.raw<AuiEdit[]>([]);
	run = $state(0);

	/** Takes the view's changes; a plain copy, since they may hold reactive state a host can't post. */
	take = (edits: AuiEdit[]) => {
		this.edits = $state.snapshot<AuiEdit[]>(edits);
	};

	discard() {
		this.run++;
	}
}
