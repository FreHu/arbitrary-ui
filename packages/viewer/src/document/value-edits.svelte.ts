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
import type { Renamed } from '@arbitrary-ui/core/infer/aui-rename';
import {
	fenceOpening,
	markdownLayout
} from '@arbitrary-ui/core/infer/markdown';
import type { TextRange, TextReading } from '@arbitrary-ui/core/infer/locate';
import {
	editFrontMatter,
	editProse,
	frontMatterSource,
	insertProse as insertProseAt,
	type ProseInsert,
	proseSource,
	toggleTask,
	nameBlock as nameFencedBlock,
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
	/** Says how the text was read (DocumentRead's `reading`), so an edit finds the row the read found. */
	reading?: TextReading;
	write?: (change: TextChange) => Promise<string | undefined>;
	/** Tells the host a column or a block was renamed in the text, for it to follow through the aui file. */
	renamed?: (r: Renamed) => void;
}

/** Holds a change made to the text, with the rename it made, which the host followed elsewhere. */
interface Made {
	change: TextChange;
	rename?: Renamed;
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

/** Matches a GFM table's second line, the rule under its headings: `| --- | :---: |`. */
const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;

/** Finds the table the text written at `r` in markdown `text` starts, as its path (`['blocks', 3, 'rows']`). */
function tableWritten(text: string, r: TextRange): Path | undefined {
	const i = markdownLayout(text).blocks.findIndex(
		({ range, parts }) =>
			!parts
			&& range.start >= r.start
			&& range.start < r.end
			&& TABLE_RULE.test(
				text.slice(range.start, range.end).split('\n')[1] ?? ''
			)
	);
	return i < 0 ? undefined : ['blocks', i, 'rows'];
}

/**
 * Reads where a new element goes in a markdown file: after an element of text
 * (`['blocks', 0, 'text', 2]`), after a block (`['blocks', 3, …]`), or at the start (`[]`).
 */
function insertAt(d: EditedDocument, after: Path): ProseInsert | undefined {
	if (d.format !== 'markdown') return undefined;
	if (after.length === 0) return {};
	const [blocks, block, text, part] = after;
	if (blocks !== 'blocks' || typeof block !== 'number') return undefined;
	if (text !== 'text') return { block };
	return typeof part === 'number' && after.length === 4
		? { block, part }
		: undefined;
}

/**
 * Tells the rename of a block of data where markdown `was` and `now` open with its fence and name it
 * apart (` ```csv #sales ` → `#orders`); a name added or taken off is none.
 */
function fenceRenamed(was: string, now: string): Renamed | undefined {
	const before = fenceOpening(was.split('\n', 1)[0]);
	const after = fenceOpening(now.split('\n', 1)[0]);
	if (!before?.data || !before.name || !after?.data || !after.name)
		return undefined;
	return before.name === after.name
		? undefined
		: { kind: 'block', from: before.name, to: after.name };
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
		return writtenValue(
			d.text,
			readPath(d.value, shown),
			d.format,
			d.name,
			d.reading
		);
	}

	write(shown: Path, to: string): Promise<string | undefined> {
		return this.#make((d) =>
			editValue(
				d.text,
				readPath(d.value, shown),
				to,
				d.format,
				d.name,
				d.reading
			)
		);
	}

	table(table: Path): string[] | undefined {
		const d = this.#doc();
		return tableColumns(d.text, table, d.format, d.reading);
	}
	addRow = (table: Path, cells: Record<string, string>) =>
		this.#make((d) =>
			addRow(d.text, table, cells, d.format, undefined, d.reading)
		);
	deleteRow = (row: Path) =>
		this.#make((d) => deleteRow(d.text, row, d.format, d.reading));
	addColumn = (table: Path, name: string, after: string) =>
		this.#make((d) =>
			addColumn(d.text, table, name, d.format, after, d.reading)
		);
	deleteColumn = (table: Path, column: string) =>
		this.#make((d) => deleteColumn(d.text, table, column, d.format, d.reading));
	renameColumn = (table: Path, column: string, to: string) =>
		this.#make(
			(d) => renameColumn(d.text, table, column, to, d.format, d.reading),
			{
				kind: 'column',
				table,
				from: column,
				to
			}
		);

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
					this.#blockRenamed(part, to),
					PROSE_REFUSED,
					true
				);

	insertProse = (after: Path, to: string) =>
		this.#make(
			(d) => {
				const at = insertAt(d, after);
				return at ? insertProseAt(d.text, at, to) : { refused: 'place' };
			},
			undefined,
			PROSE_REFUSED,
			true
		);

	/**
	 * Tells a data block's new name where writing `to` over the element at `part` changes the name its
	 * fence gives it (` ```csv #sales ` → `#orders`): the options that name it follow.
	 */
	#blockRenamed(part: Path, to: string): Renamed | undefined {
		const d = this.#doc();
		const at = proseAt(d, part);
		const was = at && proseSource(d.text, at);
		return was ? fenceRenamed(was, to) : undefined;
	}
	/**
	 * Names the fenced block of data at `block` (`['blocks', 3, 'value']`): its fence's name written
	 * over, added, or taken off where `name` is empty. A name changed is followed through the options.
	 */
	nameBlock = (block: Path, name: string) => {
		const d = this.#doc();
		const i = block[0] === 'blocks' ? block[1] : undefined;
		if (d.format !== 'markdown' || typeof i !== 'number')
			return Promise.resolve(t(REFUSED.place));
		const edit = nameFencedBlock(d.text, i, name);
		const rename =
			edit.refused === undefined
				? fenceRenamed(
						edit.was,
						edit.text.slice(edit.range.start, edit.range.end)
					)
				: undefined;
		return this.#make(() => edit, rename);
	};
	toggleTask = (part: Path, n: number) =>
		this.#make((d) => {
			const at = proseAt(d, part);
			return at ? toggleTask(d.text, at, n) : { refused: 'place' };
		});

	/** Hands the host the change an edit makes to the text, and keeps it to take back; resolves to what went wrong. */
	async #make(
		work: (d: EditedDocument) => TextEdit,
		rename?: Renamed,
		refused: Record<EditRefusal, PlainKey> = REFUSED,
		/** Has a table the change writes take the keyboard once it shows (`landing`). */
		land = false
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
		if (rename) d.renamed?.(rename);
		if (land) this.landing = tableWritten(edit.text, edit.range);
		return undefined;
	}

	/**
	 * Holds the table a change to the text just wrote (`['blocks', 3, 'rows']`): its first cell opens
	 * once it shows, as the field it was typed in had the keyboard. Cleared by `landed`.
	 */
	landing = $state.raw<Path>();
	landed = () => {
		this.landing = undefined;
	};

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
		if (rename && back)
			d.renamed?.({ ...rename, from: rename.to, to: rename.from });
		else if (rename) d.renamed?.(rename);
	}

	undo = () => this.#step(this.#done, this.#undone, true);
	redo = () => this.#step(this.#undone, this.#done, false);

	/**
	 * Takes Ctrl+Z and Ctrl+Shift+Z or Ctrl+Y while editing is on, or a change was made with it off (a cell
	 * double-clicked), and no field has the keys (a field's undo is its own typing). Says whether the key was its own.
	 */
	key(e: KeyboardEvent): boolean {
		const made = this.#done.length + this.#undone.length > 0;
		if (!this.on && !made) return false;
		if (!(e.ctrlKey || e.metaKey) || e.altKey) return false;
		if (typingIn(e.target)) return false;
		const k = e.key.toLowerCase();
		const redo = (k === 'z' && e.shiftKey) || k === 'y';
		if (!redo && k !== 'z') return false;
		e.preventDefault();
		inBackground(redo ? this.redo() : this.undo());
		return true;
	}
}
