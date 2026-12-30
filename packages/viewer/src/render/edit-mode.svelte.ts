// Holds whether the reader is reading or editing: one mode for all they open in a host, kept for the next time.
// No file turns it off, not even one that can't be changed.
import { isUnwrapped } from '@arbitrary-ui/core/infer/as-shown';
import { editsInPlace } from '@arbitrary-ui/core/infer/edit';
import type { TextFormat } from '@arbitrary-ui/core/infer/locate';
import type { SettingsStore } from '../settings.svelte.ts';

/** Names where a host keeps the mode, beside the display settings. */
export const EDITING_KEY = 'arbitrary-ui:editing';

/**
 * Says why the document shown can't be changed: its format isn't written, several files are compared, it shows
 * otherwise than it is written (a Firestore export's values without their wrapping), or it can't be told more closely
 * (a read-only file, one read in part).
 */
export type NotEditable =
	| 'format'
	| 'comparison'
	| 'unwrapped'
	| 'file'
	/** The outline or the structure shows, where nothing is changed in any file. */
	| 'view';

/** Describes the document shown, by what tells whether its values can be changed in place. */
export interface EditedAsShown {
	/** Tells whether the host writes its text. */
	writes: boolean;
	/** Tells whether its text reads. */
	hasValue: boolean;
	value: unknown;
	format: TextFormat;
	/** Tells whether it was read from bytes, with no text of its own. */
	fromBytes: boolean;
	/** Tells whether several files are compared in it. */
	compared?: boolean;
	/** Tells whether the host saves over what another program added to the file (ViewerDoc.savesOver). */
	savesOver?: boolean;
}

/** Says why nothing of the document can be changed in place; undefined where something can. */
export function notEditableIn({
	writes,
	hasValue,
	value,
	format,
	fromBytes,
	compared,
	savesOver
}: EditedAsShown): NotEditable | undefined {
	if (compared) return 'comparison';
	// A plain text file is one text, which no field here changes.
	const written =
		editsInPlace(format)
		&& typeof value !== 'string'
		&& !(savesOver && format === 'ndjson');
	if (fromBytes || (hasValue && !written)) return 'format';
	if (!writes || !hasValue) return 'file';
	return isUnwrapped(value) ? 'unwrapped' : undefined;
}

export class EditMode {
	/** Says the reader is editing. */
	on = $state(false);
	readonly #store: SettingsStore;
	readonly #finish: () => Promise<boolean>;

	/** `finish` writes what is typed in an open field; resolves to whether it was taken (ValueEditing.finish). */
	constructor(store: SettingsStore, finish: () => Promise<boolean>) {
		this.#store = store;
		this.#finish = finish;
		this.on = this.#kept();
	}

	#kept = () => this.#store.load(EDITING_KEY) === 'on';

	/**
	 * Turns the mode over, as the reader asked, and keeps it. Off waits until what is typed is written: refused, its
	 * field stays and says why, and the mode stays on.
	 */
	async toggle() {
		if (this.on && !(await this.#finish())) return;
		this.on = !this.on;
		this.#store.save(EDITING_KEY, this.on ? 'on' : 'off');
	}

	/**
	 * Takes on the mode kept now, after another page of this host changed it. What is typed here is written first;
	 * refused, this page stays on, for the field to be mended.
	 */
	async reload() {
		if (this.#kept() === this.on) return;
		if (this.on && !(await this.#finish())) return;
		this.on = this.#kept();
	}
}
