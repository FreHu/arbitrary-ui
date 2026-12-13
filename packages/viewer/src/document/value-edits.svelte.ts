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
import {
	addColumn,
	addRow,
	deleteColumn,
	deleteRow,
	renameColumn,
	tableColumns
} from '@arbitrary-ui/core/infer/edit-table';
import type { TextEdit } from '@arbitrary-ui/core/infer/edit';
import {
	editFrontMatter,
	editProse,
	frontMatterSource,
	proseSource,
	toggleTask,
	type ProsePlace
} from '@arbitrary-ui/core/infer/edit-prose';
import type { PlainKey } from '@arbitrary-ui/core/i18n/index';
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
	/** Tells the host a column was renamed in the text, for it to follow through the aui file. */
	renamed?: (table: Path, from: string, to: string) => void;
}

/** Holds a column's rename: where its table is, and its names. */
interface Rename {
	table: Path;
	from: string;
	to: string;
}

/** Holds a change made to the text, with the rename it made, which the host followed elsewhere. */
interface Made {
	change: TextChange;
	rename?: Rename;
}

const REFUSED = {
	format: 'table.editFormat',
	place: 'table.editPlace',
	broke: 'table.editBroke'
} as const satisfies Record<EditRefusal, PlainKey>;

/** Says why prose can't be changed: only its own text can break the rest of the file. */
const PROSE_REFUSED = {
	...REFUSED,
	broke: 'value.markdownEditBroke'
} as const satisfies Record<EditRefusal, PlainKey>;

/** Says why front matter can't be changed: it would no longer read as YAML (or TOML). */
const FRONT_MATTER_REFUSED = {
	...REFUSED,
	broke: 'value.frontMatterEditBroke'
} as const satisfies Record<EditRefusal, PlainKey>;

/** Tells whether `part` names a markdown file's own front matter (`['frontMatter']`). */
const isFrontMatter = (d: EditedDocument, part: Path) =>
	d.format === 'markdown' && part.length === 1 && part[0] === 'frontMatter';

/**
 * Gives the element (and the list's item) that `part` names in a markdown file's own text
 * (`['blocks', 0, 'text', 2]`, `['blocks', 0, 'text', 2, 1]`); undefined for any other path, a file
 * another embeds among them.
 */
function proseAt(d: EditedDocument, part: Path): ProsePlace | undefined {
	if (d.format !== 'markdown' || (part.length !== 4 && part.length !== 5))
		return undefined;
	const [blocks, block, text, at, item] = part;
	return blocks === 'blocks'
		&& text === 'text'
		&& typeof block === 'number'
		&& typeof at === 'number'
		&& (item === undefined || typeof item === 'number')
		? { block, part: at, item }
		: undefined;
}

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
	#done: Made[] = [];
	/** Holds the changes taken back, for Redo; a new change empties it. */
	#undone: Made[] = [];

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

	write(shown: Path, to: string): Promise<string | undefined> {
		return this.#make((d) =>
			editValue(d.text, readPath(d.value, shown), to, d.format, d.name)
		);
	}

	table(table: Path): string[] | undefined {
		const d = this.#doc();
		return tableColumns(d.text, table, d.format);
	}
	addRow = (table: Path, cells: Record<string, string>) =>
		this.#make((d) => addRow(d.text, table, cells, d.format));
	deleteRow = (row: Path) =>
		this.#make((d) => deleteRow(d.text, row, d.format));
	addColumn = (table: Path, name: string, after: string) =>
		this.#make((d) => addColumn(d.text, table, name, d.format, after));
	deleteColumn = (table: Path, column: string) =>
		this.#make((d) => deleteColumn(d.text, table, column, d.format));
	renameColumn = (table: Path, column: string, to: string) =>
		this.#make((d) => renameColumn(d.text, table, column, to, d.format), {
			table,
			from: column,
			to
		});

	prose(part: Path): string | undefined {
		const d = this.#doc();
		if (isFrontMatter(d, part)) return frontMatterSource(d.text);
		const at = proseAt(d, part);
		return at && proseSource(d.text, at);
	}
	writeProse = (part: Path, to: string) =>
		isFrontMatter(this.#doc(), part)
			? this.#make(
					(d) => editFrontMatter(d.text, to),
					undefined,
					FRONT_MATTER_REFUSED
				)
			: this.#make(
					(d) => {
						const at = proseAt(d, part);
						return at ? editProse(d.text, at, to) : { refused: 'place' };
					},
					undefined,
					PROSE_REFUSED
				);
	toggleTask = (part: Path, n: number) =>
		this.#make((d) => {
			const at = proseAt(d, part);
			return at ? toggleTask(d.text, at, n) : { refused: 'place' };
		});

	/** Hands the host the change an edit makes to the text, and keeps it to take back; resolves to what went wrong. */
	async #make(
		work: (d: EditedDocument) => TextEdit,
		rename?: Rename,
		refused: Record<EditRefusal, PlainKey> = REFUSED
	): Promise<string | undefined> {
		const d = this.#doc();
		if (!d.write) return t(REFUSED.place);
		const edit = work(d);
		if (edit.refused) return t(refused[edit.refused]);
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
		this.#done.push({ change, ...(rename && { rename }) });
		this.#undone = [];
		if (rename) d.renamed?.(rename.table, rename.from, rename.to);
		return undefined;
	}

	/**
	 * Takes the last change back (`from` the changes made), or makes the last one taken back again.
	 * Text that no longer holds what the change left there was changed elsewhere since: nothing is
	 * written, and what was kept is forgotten, as its places no longer hold.
	 */
	async #step(from: Made[], to: Made[], back: boolean) {
		const made = from.pop();
		const d = this.#doc();
		if (!made || !d.write) return;
		const { change, rename } = made;
		const apply = back ? inverse(change) : change;
		if (d.text.slice(apply.start, apply.end) !== apply.was) {
			this.#done = [];
			this.#undone = [];
			return;
		}
		if ((await d.write(apply)) !== undefined) {
			from.push(made);
			return;
		}
		to.push(made);
		// A rename taken back is one the other way, for the host to follow as it did the first.
		if (rename && back) d.renamed?.(rename.table, rename.to, rename.from);
		else if (rename) d.renamed?.(rename.table, rename.from, rename.to);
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
