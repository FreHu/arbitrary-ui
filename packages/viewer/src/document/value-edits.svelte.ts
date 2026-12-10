// Edits a value of the document in place, for a host that writes the text: works the change to the
// text out (core's edit.ts) and hands the host the one range to replace. Keeps what it changed, to
// take it back: a preview may be all that is open, with no editor's undo to lean on.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import {
	editValue,
	writtenValue,
	type EditRefusal
} from '@arbitrary-ui/core/infer/edit';
import { readPath } from '@arbitrary-ui/core/infer/formats/normalize';
import type { TextFormat } from '@arbitrary-ui/core/infer/locate';
import type { ValueEditing } from '../render/context';
import { inBackground } from '../render/in-background';
import { typingIn } from '../render/typing';
import type { TextChange } from '../types';

/** Holds what the edits go by: the document as it shows now, and the host's way to write its text. */
export interface EditedDocument {
	/** The reader turned editing on. */
	on: boolean;
	text: string;
	format: TextFormat;
	/** Holds the document as read: a path on the page is turned back into its path here (readPath). */
	value: unknown;
	name?: string;
	write?: (change: TextChange) => Promise<string | undefined>;
}

const REFUSED = {
	format: 'table.editFormat',
	place: 'table.editPlace',
	broke: 'table.editBroke'
} as const satisfies Record<EditRefusal, string>;

/** Gives the change that puts back what `c` replaced. */
const inverse = (c: TextChange): TextChange => ({
	start: c.start,
	end: c.start + c.text.length,
	text: c.was,
	was: c.text
});

export class ValueEdits implements ValueEditing {
	readonly #doc: () => EditedDocument;
	/** Holds the changes made, the last one last: what Undo takes back. */
	#done: TextChange[] = [];
	/** Holds the changes taken back, for Redo; a new change empties it. */
	#undone: TextChange[] = [];

	constructor(doc: () => EditedDocument) {
		this.#doc = doc;
	}

	get on() {
		const d = this.#doc();
		return d.on && !!d.write;
	}

	written(shown: Path): string | undefined {
		const d = this.#doc();
		return writtenValue(d.text, readPath(d.value, shown), d.format, d.name);
	}

	async write(shown: Path, to: string): Promise<string | undefined> {
		const d = this.#doc();
		if (!d.write) return t(REFUSED.place);
		const edit = editValue(
			d.text,
			readPath(d.value, shown),
			to,
			d.format,
			d.name
		);
		if (edit.refused) return t(REFUSED[edit.refused]);
		if (edit.text === d.text) return undefined;
		const { start } = edit.range;
		const change: TextChange = {
			start,
			end: start + edit.was.length,
			text: edit.text.slice(start, edit.range.end),
			was: edit.was
		};
		const problem = await d.write(change);
		if (problem !== undefined) return problem;
		this.#done.push(change);
		this.#undone = [];
		return undefined;
	}

	/**
	 * Takes the last change back (`from` the changes made), or makes the last one taken back again.
	 * Text that no longer holds what the change left there was changed elsewhere since: nothing is
	 * written, and what was kept is forgotten, as its places no longer hold.
	 */
	async #step(from: TextChange[], to: TextChange[], back: boolean) {
		const change = from.pop();
		const d = this.#doc();
		if (!change || !d.write) return;
		const apply = back ? inverse(change) : change;
		if (d.text.slice(apply.start, apply.end) !== apply.was) {
			this.#done = [];
			this.#undone = [];
			return;
		}
		if ((await d.write(apply)) === undefined) to.push(change);
		else from.push(change);
	}

	undo = () => this.#step(this.#done, this.#undone, true);
	redo = () => this.#step(this.#undone, this.#done, false);

	/**
	 * Takes Ctrl+Z and Ctrl+Shift+Z or Ctrl+Y while editing is on and no field has the keys (a field's
	 * undo is its own typing). Says whether the key was its own.
	 */
	key(e: KeyboardEvent): boolean {
		if (!this.on || !(e.ctrlKey || e.metaKey) || e.altKey) return false;
		if (typingIn(e.target)) return false;
		const k = e.key.toLowerCase();
		const redo = (k === 'z' && e.shiftKey) || k === 'y';
		if (!redo && k !== 'z') return false;
		e.preventDefault();
		inBackground(redo ? this.redo() : this.undo());
		return true;
	}
}
