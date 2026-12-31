// Edits a value of the document in place, for a host that writes the text: works the change to the
// text out (core's edit.ts) and hands the host the one range to replace. Keeps what it changed, to
// take it back: a preview may be all that is open, with no editor's undo to lean on. The text may change
// under it at any time, by an agent or an editor: every edit knows the text it was started on, and goes where
// its place went since (core's text-shift.ts), or nowhere.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import {
	editValue,
	numberTurnsText,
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
	editNumbers,
	isNumberList,
	numbersTyped,
	writtenNumbers
} from '@arbitrary-ui/core/infer/edit-numbers';
import {
	addItem,
	deleteItem,
	inJson,
	isObjectList,
	newItemField
} from '@arbitrary-ui/core/infer/edit-items';
import {
	movedBy,
	plainLineEnds,
	rangeAfter,
	shiftBetween,
	writtenOffset,
	type PlaceInRow
} from '@arbitrary-ui/core/infer/text-shift';
import { keysAround, rowAround } from '@arbitrary-ui/core/infer/row-around';
import type { Renamed } from '@arbitrary-ui/core/infer/aui-rename';
import {
	fenceCode,
	fenceOpening,
	markdownLayout,
	MarkdownDoc
} from '@arbitrary-ui/core/infer/markdown';
import {
	locate,
	pathAt,
	type TextRange,
	type TextReading
} from '@arbitrary-ui/core/infer/locate';
import {
	editFrontMatter,
	editProse,
	proseAt as proseFound,
	proseHeld,
	proseRange,
	frontMatterSource,
	insertProse as insertProseAt,
	type ProseInsert,
	proseSource,
	toggleTask,
	nameBlock as nameFencedBlock,
	type ProsePlace
} from '@arbitrary-ui/core/infer/edit-prose';
import type { PlainKey } from '@arbitrary-ui/core/i18n/index';
import { blockNamed } from '@arbitrary-ui/core/infer/markdown/markdown-options';
import { queried } from '@arbitrary-ui/core/infer/as-shown';
import { columnRenamed } from '@arbitrary-ui/core/infer/column-renamed';
import {
	renamedLine,
	type RenamedLine
} from '@arbitrary-ui/core/infer/waiting-renames';
import { readPath } from '@arbitrary-ui/core/infer/formats/normalize';
import { isPlainObject, valueAt } from '@arbitrary-ui/core/infer/guards';
import type { TextFormat } from '@arbitrary-ui/core/infer/locate';
import type { ValueEditing } from '../render/context';
import { inBackground } from '../render/in-background';
import { typingIn } from '../render/typing';
import type { TextChange, ViewerDoc } from '../types';

/** Holds what the edits go by: the document as it shows now, and the host's way to write its text. */
export interface EditedDocument {
	/** The reader turned editing on. */
	on: boolean;
	/** Holds the text the page shows, which its paths are of. */
	text: string;
	/** Holds the host's text where it is ahead of the page's, as a long markdown text is checked before it shows. */
	latest?: string;
	format: TextFormat;
	/** Holds the document as read: a path on the page is turned back into its path here (readPath). */
	value: unknown;
	name?: string;
	/** Says how the text was read (DocumentRead's `reading`), so an edit finds the row the read found. */
	reading?: TextReading;
	write?: (change: TextChange) => Promise<string | undefined>;
	/** Has what is typed written as the reader pauses (ViewerDoc.asTyped). */
	asTyped?: ViewerDoc['asTyped'];
	/** Tells the host a column or a block was renamed in the text, for it to follow through the aui file. */
	renamed?: (r: Renamed, line: RenamedLine) => void;
}

/** Holds a change's places and texts, without the text it was made on. */
type Change = Omit<TextChange, 'of' | 'row' | 'live' | 'over'>;

/** Holds what is typed so far in an open field, as the text has it. */
interface Live {
	/** Holds the field's editing. */
	by: ValueEdits;
	/** Holds the text without it, and with it. */
	base: string;
	text: string;
	made: Made;
	/** Holds what its field had written before. */
	last: Last | undefined;
}

/** Holds where an editing's last change is, for the next one to take its place wherever that has moved to. */
interface Last {
	/** Holds what it changed, in the text the editing started on. */
	was: TextRange;
	/** Holds what it wrote, in the `text` it left. */
	at: PlaceInRow;
	text: string;
	/** Holds the keys on the way to it there, for a value. */
	keys?: string;
}

/** Holds a change made to the text, with the rename it made, which the host followed elsewhere. */
interface Made {
	change: Change;
	rename?: Renamed;
	/** Counts the characters of its row before and after it (rowAround), which it can be taken back in alone. */
	beside: readonly [number, number];
	/**
	 * Holds the keys on the way to the value changed (keysAround), before the change and after it: a field written anew
	 * has none of its own before. Unset for a change of more than a value.
	 */
	keys?: readonly [string, string];
}

const REFUSED = {
	format: 'table.editFormat',
	place: 'table.editPlace',
	broke: 'table.editBroke',
	totals: 'table.editTotals',
	// Said with the name, where a column gets one (#make's `taken`).
	taken: 'table.editBroke',
	item: 'table.editPlace'
} as const satisfies Record<EditRefusal, PlainKey>;

/** Says why prose can't be written: only its own text can break the rest of the file. */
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
		&& (text === 'text' || text === 'hidden')
		&& typeof block === 'number'
		&& typeof at === 'number'
		&& (item === undefined || typeof item === 'number')
		? { block, part: at, item, hidden: text === 'hidden' }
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
	if (text !== 'text' && text !== 'hidden') return { block };
	return typeof part === 'number' && after.length === 4
		? { block, part, hidden: text === 'hidden' }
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

/** Adds the row it is in to a place that is one: where something is added has none. */
const withRow = (d: EditedDocument, r: TextRange): PlaceInRow =>
	r.end > r.start
		? { ...r, row: rowAround(d.text, r, d.format, d.reading) }
		: r;

/** Writes the keys on the way to the value at `r` of `text`, the document's text or another it had. */
const keysIn = (d: EditedDocument, r: TextRange, text = d.text) =>
	keysAround(text, r, d.format, d.reading);

/** Gives the row of a kept change, whose own characters are `c`'s now. */
const rowOfMade = (
	{ beside: [before, after] }: Made,
	c: Change
): TextRange => ({
	start: c.start - before,
	end: c.end + after
});

/** Gives the change that puts back what `c` replaced. */
const inverse = (c: Change): Change => ({
	start: c.start,
	end: c.start + c.text.length,
	text: c.was,
	was: c.text
});

const sameChange = (a: Change, b: Change) =>
	a.start === b.start && a.end === b.end && a.text === b.text;

/** Writes a change into the text it was made on. */
const applied = (text: string, c: Change) =>
	text.slice(0, c.start) + c.text + text.slice(c.end);

/** Finds where `r` is after the reader's own changes `steps`, one after another; undefined where one of them took it apart. */
function through(r: TextRange, steps: readonly Change[]) {
	let { start, end } = r;
	for (const c of steps) {
		const by = c.text.length - (c.end - c.start);
		// The very place written again holds what was written.
		if (start === c.start && end === c.end) end += by;
		else if (start >= c.end) {
			start += by;
			end += by;
		} else if (end > c.start) return undefined;
	}
	return { start, end };
}

/** Finds `r` of `from` in `to` where the two differ in their line ends alone: an editor holds a file's as one kind. */
function otherLineEnds(r: TextRange, from: string, to: string) {
	if (plainLineEnds(from) !== plainLineEnds(to)) return undefined;
	const at = (offset: number) =>
		writtenOffset(to, plainLineEnds(from.slice(0, offset)).length);
	return { start: at(r.start), end: at(r.end) };
}

/** Counts the reader's last changes looked through for those the page doesn't show yet. */
const LAST = 8;

/**
 * Finds where the value, the element of text or the table at `path` is written, and its row; a container by its
 * first character, one in no list without a row: what is in it may change.
 */
function rangeOf(d: EditedDocument, path: Path): PlaceInRow | undefined {
	const prose = proseAt(d, path);
	if (prose) {
		const r = proseRange(d.text, prose);
		return r && withRow(d, r);
	}
	const start = (r: TextRange | undefined) =>
		r && { start: r.start, end: r.start + 1 };
	if (d.format === 'markdown' && path[0] === 'blocks' && path.length <= 3)
		return start(markdownLayout(d.text).blocks[Number(path[1])]?.range);
	const at = readPath(d.value, path);
	const held = valueAt(queried(d.value), at);
	if (typeof held === 'object' && held !== null) {
		const r = start(locate(d.text, at, d.format, d.reading));
		const listed = at
			.slice(d.format === 'markdown' ? 2 : 0)
			.some((k) => typeof k === 'number');
		return r && listed ? withRow(d, r) : r;
	}
	const probe = editValue(d.text, at, '0', d.format, d.name, d.reading);
	return probe.refused
		? undefined
		: withRow(d, {
				start: probe.range.start,
				end: probe.range.start + probe.was.length
			});
}

/** Finds the cell or value at `r` in a markdown file's table or block of data, for one that was at `was`. */
function cellIn(text: string, r: TextRange, was: Path): Path | undefined {
	const i = markdownLayout(text).blocks.findIndex(
		({ range }) => range.start <= r.start && r.end <= range.end
	);
	const block = markdownLayout(text).blocks[i];
	if (was[2] === 'rows') {
		const row = block?.rows?.findIndex(
			(x) => x.start <= r.start && r.end <= x.end
		);
		return row === undefined || row < 0
			? undefined
			: ['blocks', i, 'rows', row, ...was.slice(4)];
	}
	const fence = i < 0 ? undefined : fenceCode(text, i);
	if (!fence) return undefined;
	const { code, format } = fence;
	const inside = Math.min(r.start + 1, r.end) - code.start;
	return [
		'blocks',
		i,
		'value',
		...pathAt(text.slice(code.start, code.end), inside, format)
	];
}

/** Gives the path of what is at `r` in the document as it is now, for something that was at `was`. */
function pathOf(d: EditedDocument, r: TextRange, was: Path): Path | undefined {
	if (d.format === 'markdown' && was[0] === 'blocks') {
		if ((was[2] === 'text' || was[2] === 'hidden') && was.length > 3) {
			const at = proseFound(d.text, r, was.length === 5);
			return (
				at && [
					'blocks',
					at.block,
					at.hidden ? 'hidden' : 'text',
					at.part,
					...(at.item === undefined ? [] : [at.item])
				]
			);
		}
		if (was.length <= 3) {
			const i = markdownLayout(d.text).blocks.findIndex(
				(b) => b.range.start === r.start
			);
			return i < 0 ? undefined : ['blocks', i, ...was.slice(2)];
		}
		return cellIn(d.text, r, was);
	}
	return pathAt(d.text, Math.min(r.start + 1, r.end), d.format, d.reading);
}

export class ValueEdits implements ValueEditing {
	readonly #doc: () => EditedDocument;
	/** Holds the document's own edits, where these are ones started on a text (`started`). */
	readonly #whole: ValueEdits;
	/** Holds the document as it was when these edits started; unset, they go by the one shown. */
	readonly #from: EditedDocument | undefined;
	/** Holds what these edits wrote last; unset, they wrote nothing yet. */
	#last: Last | undefined;
	/** Holds the text the changes kept below were made to, one after another. */
	#known = '';
	/** Holds the last text written while the host still gives the one before: it may take a moment. */
	#written: { shown: string; text: string } | undefined;
	/** Ends once the last write has: each works on what the one before left. */
	#writing: Promise<unknown> = Promise.resolve();
	/** Holds the changes made, the last one last: what Undo takes back. */
	#done: Made[] = [];
	/** Holds the change the host has yet to answer for: its text may show before that. */
	#sent: Made | undefined;
	/** Holds what is typed so far in the field that is open; the last change of `#done` too. */
	#live: Live | undefined;
	/** Says the host kept from the page what was typed (ViewerDoc.asTyped), until the field is done. */
	#held = false;
	/** Says the change being made holds what is typed so far. */
	#isTyping = false;
	/** Holds the changes taken back, for Redo; a new change empties it. */
	#undone: Made[] = [];

	constructor(doc: () => EditedDocument, whole?: ValueEdits) {
		this.#doc = doc;
		this.#whole = whole ?? this;
		// Read whole: its fields may be getters of what shows.
		this.#from = whole && { ...whole.#newest() };
	}

	started(): ValueEditing {
		return new ValueEdits(this.#doc, this.#whole);
	}

	/** Holds how to finish each field open on the document. */
	// Asked when something is clicked, not state anything shows.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	#fields = new Set<() => Promise<boolean>>();

	get asTyped() {
		return !!this.#doc().asTyped;
	}
	typed(make: () => Promise<string | undefined>) {
		this.#isTyping = true;
		try {
			return make();
		} finally {
			this.#isTyping = false;
		}
	}
	takeBack(open = false) {
		const whole = this.#whole;
		return whole.#inTurn(async () => {
			const live = whole.#standing(this);
			if (live) await whole.#withoutLive(live);
			if (!open) whole.#settle();
		});
	}
	keep() {
		const whole = this.#whole;
		return whole.#inTurn(() => {
			if (whole.#live?.by === this) whole.#live = undefined;
			return Promise.resolve();
		});
	}
	/** Has the host give the page what was typed: its field is done. */
	#settle() {
		if (!this.#held) return;
		this.#held = false;
		this.#doc().asTyped?.settled();
	}
	get behind() {
		const { text } = this.#doc();
		return !!this.#whole.#sent || this.#text() !== text;
	}

	/** Gives what is typed so far by the field of `by`, while the text is as that left it: changed elsewhere since, it is a change like any other. */
	#standing(by: ValueEdits): Live | undefined {
		const live = this.#live;
		if (live?.by !== by) return undefined;
		if (this.#text() === live.text) return live;
		this.#live = undefined;
		return undefined;
	}

	/** Takes what is typed so far out of the text; resolves to what went wrong. */
	async #withoutLive(live: Live): Promise<string | undefined> {
		const d = this.#doc();
		const { change } = live.made;
		const problem = await d.write?.({
			...change,
			text: change.was,
			of: live.base,
			row: rowOfMade(live.made, change),
			over: true
		});
		if (problem !== undefined) return problem;
		this.#done.pop();
		this.#live = undefined;
		live.by.#last = live.last;
		this.#wroteText(d, live.base);
		return undefined;
	}

	get typing() {
		return this.#whole.#fields.size > 0;
	}
	opened(finish: () => Promise<boolean>) {
		const fields = this.#whole.#fields;
		fields.add(finish);
		return () => void fields.delete(finish);
	}
	async finish() {
		const whole = this.#whole;
		for (const finish of [...whole.#fields])
			if (!(await finish())) return false;
		await whole.#writing;
		return true;
	}

	/** Gives the document the paths given here are of. */
	#paths(): EditedDocument {
		return this.#from ?? this.#newest();
	}

	/** Gives the text the host has now, as far as the page knows. */
	#text(): string {
		const { text, latest = text } = this.#doc();
		const whole = this.#whole;
		const w = whole.#written;
		if (!w) return latest;
		if (latest === w.text) {
			// The host has shown it: whatever it gives from now on is newer.
			whole.#written = undefined;
			return latest;
		}
		// It may show the text between two of the reader's own changes, made faster than it answers.
		return w.shown === latest || this.#ownSteps(latest, w.text)
			? w.text
			: latest;
	}

	/**
	 * Gives the document as the page shows it, with the text of now where only values of it were written since:
	 * they moved nothing on the page, so its paths are that text's too.
	 */
	#newest(): EditedDocument {
		const d = this.#doc();
		const text = this.#text();
		return this.#valuesWritten(d.text, text) ? { ...d, text } : d;
	}

	/** Lists the reader's own changes that alone lead from the text `from` to `to`; undefined where none do. */
	#ownSteps(from: string, to: string): Made[] | undefined {
		if (from === to) return undefined;
		const whole = this.#whole;
		const done = whole.#sent ? [...whole.#done, whole.#sent] : whole.#done;
		for (let i = done.length - 1; i >= Math.max(0, done.length - LAST); i--) {
			let text = from;
			for (let j = i; j < done.length; j++) {
				const { change } = done[j];
				if (text.slice(change.start, change.end) !== change.was) break;
				text = applied(text, change);
				if (text === to) return done.slice(i, j + 1);
			}
		}
		return undefined;
	}

	/** Tells whether the reader's own changes of values alone lead from the text `from` to `to`. */
	#valuesWritten(from: string, to: string) {
		const steps = this.#ownSteps(from, to);
		return !!steps?.every((made) => made.keys !== undefined);
	}

	/**
	 * Finds where `r` of the text `from` is in `to`: past the reader's own changes by their places, which are
	 * known, though they are in its own row; past anyone else's only where its whole row still stands (rangeAfter).
	 */
	#after(r: PlaceInRow, from: string, to: string): TextRange | undefined {
		const steps = this.#ownSteps(from, to);
		if (steps)
			return through(
				r,
				steps.map((made) => made.change)
			);
		return otherLineEnds(r, from, to) ?? rangeAfter(r, from, to);
	}

	now(path: Path): Path | undefined {
		const from = this.#from;
		const d = this.#doc();
		if (!from || from.text === d.text || !path.length) return path;
		const last = this.#last;
		if (last) {
			// The page has the text these left, or one before it: it names things as it did.
			if (last.text === d.text || this.#ownSteps(d.text, last.text))
				return path;
			const r = this.#after(last.at, last.text, d.text);
			return (r && this.#moved(from, r, path)) ?? path;
		}
		// The one place of its kind.
		if (isFrontMatter(from, path)) return path;
		// The page has yet to show the text these started on: it still names things as it did.
		if (this.#valuesWritten(d.text, from.text)) return path;
		const was = rangeOf(from, path);
		const r = was && this.#after(was, from.text, d.text);
		return r && this.#moved(from, r, path);
	}

	/** Gives `path` of the document `from` as it is now that what it names is at `r`; undefined where that is something else. */
	#moved(from: EditedDocument, r: TextRange, path: Path): Path | undefined {
		const at = pathOf(this.#doc(), r, path);
		const before = readPath(from.value, path);
		if (at?.length !== before.length) return undefined;
		// Only places in lists move: a field of another name is another field.
		const skipped = at.length - path.length;
		return at.every((k, i) => k === before[i] || typeof k === 'number')
			? path.map((k, i) => (typeof k === 'number' ? at[i + skipped] : k))
			: undefined;
	}

	proseWritten(offset: number) {
		const last = this.#last;
		const { text } = this.#doc();
		const r =
			last
			&& (last.text === text ? last.at : this.#after(last.at, last.text, text));
		if (!r) return undefined;
		const written = text.slice(r.start, r.end);
		// The empty lines set a new element apart: they aren't of what was typed.
		const start = r.start + (/^\s*\n/.exec(written)?.[0].length ?? 0);
		const place = start + writtenOffset(text.slice(start), offset);
		const held = proseHeld(text, Math.min(place, r.end));
		return (
			held && {
				at: ['blocks', held.block, held.hidden ? 'hidden' : 'text', held.part],
				offset: plainLineEnds(text.slice(held.start, place)).length
			}
		);
	}

	get on() {
		const d = this.#doc();
		return d.on && !!d.write;
	}

	written(shown: Path): string | undefined {
		const d = this.#paths();
		return (
			this.#numbers(shown)
			?? writtenValue(
				d.text,
				readPath(d.value, shown),
				d.format,
				d.name,
				d.reading
			)
		);
	}

	/** Gives the list of numbers shown at `shown` as a field holds it; undefined for any other value. */
	#numbers(shown: Path): string | undefined {
		const d = this.#paths();
		const at = readPath(d.value, shown);
		return isNumberList(valueAt(queried(d.value), at))
			? writtenNumbers(d.text, at, d.format)
			: undefined;
	}

	*columnSamples(shown: Path, fits: (value: unknown) => boolean) {
		const d = this.#paths();
		const at = readPath(d.value, shown);
		const rows = valueAt(queried(d.value), at.slice(0, -2));
		const column = at.at(-1);
		if (!Array.isArray(rows) || typeof column !== 'string') return;
		for (const [row, r] of rows.entries()) {
			const value = valueAt(r, [column]);
			if (!fits(value)) continue;
			const written = this.written([...shown.slice(0, -2), row, column]);
			if (written !== undefined) yield { value, written };
		}
	}

	turnsToText(shown: Path, to: string): boolean {
		const d = this.#paths();
		return numberTurnsText(
			d.text,
			readPath(d.value, shown),
			to,
			d.format,
			d.reading
		);
	}

	refused(shown: Path, value: unknown): string | undefined {
		const d = this.#paths();
		const at = readPath(d.value, shown);
		// Something else is there: the page made this value up, or shows it by a path of its own.
		if (!Object.is(valueAt(queried(d.value), at), value))
			return t(REFUSED.place);
		if (this.written(shown) !== undefined)
			return this.#holdsSeveral(d, at) ? t('table.editSeveral') : undefined;
		const probe = editValue(d.text, at, '0', d.format, d.name, d.reading);
		return t(REFUSED[probe.refused ?? 'place']);
	}

	/**
	 * Tells whether the item at `at`'s end leaves out a field that is a list or an object in the first other item of
	 * its JSON list that has it: a text typed there would be of another kind.
	 */
	#holdsSeveral(d: EditedDocument, at: Path): boolean {
		const document = queried(d.value);
		if ((valueAt(document, at) ?? undefined) !== undefined) return false;
		const list = valueAt(document, at.slice(0, -2));
		if (!isObjectList(list) || !inJson(d.text, at, d.format)) return false;
		const key = [at.at(-1)!];
		const other = list.find(
			(v) => (valueAt(v, key) ?? undefined) !== undefined
		);
		return typeof valueAt(other, key) === 'object';
	}

	write(shown: Path, to: string): Promise<string | undefined> {
		if (this.#numbers(shown) !== undefined) {
			const numbers = numbersTyped(to);
			if (typeof numbers === 'string')
				return Promise.resolve(
					t(
						numbers === 'empty' ? 'table.editNumbersEmpty' : 'table.editNumbers'
					)
				);
			return this.#make(
				(d) => editNumbers(d.text, readPath(d.value, shown), numbers, d.format),
				{ value: true }
			);
		}
		return this.#make(
			(d) =>
				editValue(
					d.text,
					readPath(d.value, shown),
					to,
					d.format,
					d.name,
					d.reading
				),
			{ value: true }
		);
	}

	table(table: Path): string[] | undefined {
		const d = this.#paths();
		return tableColumns(d.text, table, d.format, d.reading);
	}
	newItemField(table: Path): string | undefined {
		const columns = this.table(table);
		if (columns) return columns[0];
		const d = this.#paths();
		const at = readPath(d.value, table);
		if (!inJson(d.text, at, d.format)) return undefined;
		return newItemField(valueAt(queried(d.value), at));
	}
	item(shown: Path): { refused?: string } | undefined {
		const d = this.#paths();
		const key = shown.at(-1);
		if (this.table(shown.slice(0, -1)))
			return typeof key === 'number' ? {} : undefined;
		const at = readPath(d.value, shown);
		if (!inJson(d.text, at, d.format)) return undefined;
		const holder = valueAt(queried(d.value), at.slice(0, -1));
		if (isPlainObject(holder))
			return valueAt(holder, [at.at(-1)!]) === undefined
				? undefined
				: { refused: t('table.deleteKeyed') };
		return isObjectList(holder) && typeof at.at(-1) === 'number'
			? {}
			: undefined;
	}
	addItem = (table: Path, field: string, value: string) =>
		this.#make((d) => {
			const at = readPath(d.value, table);
			return inJson(d.text, at, d.format)
				? addItem(d.text, at, field, value, d.format)
				: addRow(
						d.text,
						table,
						{ [field]: value },
						d.format,
						undefined,
						d.reading
					);
		});
	deleteItem = (item: Path) =>
		this.#make((d) => {
			const at = readPath(d.value, item);
			return inJson(d.text, at, d.format)
				? deleteItem(d.text, at, d.format)
				: deleteRow(d.text, item, d.format, d.reading);
		});
	addColumn = (table: Path, name: string, after: string) =>
		this.#make(
			(d) => addColumn(d.text, table, name, d.format, after, d.reading),
			{ taken: name }
		);
	deleteColumn = (table: Path, column: string) =>
		this.#make((d) => deleteColumn(d.text, table, column, d.format, d.reading));
	renameColumn = (table: Path, column: string, to: string) =>
		this.#make(
			(d) => renameColumn(d.text, table, column, to, d.format, d.reading),
			{
				rename: columnRenamed(this.#paths().value, table, column, to),
				taken: to
			}
		);

	prose(part: Path): string | undefined {
		const d = this.#paths();
		if (isFrontMatter(d, part)) return frontMatterSource(d.text);
		const at = proseAt(d, part);
		return at && proseSource(d.text, at);
	}
	writeProse = (part: Path, to: string) =>
		isFrontMatter(this.#paths(), part)
			? this.#make((d) => editFrontMatter(d.text, to), {
					refused: FRONT_MATTER_REFUSED
				})
			: this.#make(
					(d) => {
						const at = proseAt(d, part);
						return at ? editProse(d.text, at, to) : { refused: 'place' };
					},
					{
						rename: this.#blockRenamed(part, to),
						refused: PROSE_REFUSED,
						land: true
					}
				);

	insertProse = (after: Path, to: string) =>
		this.#make(
			(d) => {
				const at = insertAt(d, after);
				return at ? insertProseAt(d.text, at, to) : { refused: 'place' };
			},
			{ refused: PROSE_REFUSED, land: true }
		);

	/**
	 * Tells a data block's new name where writing `to` over the element at `part` changes the name its
	 * fence gives it (` ```csv #sales ` → `#orders`): the options that name it follow.
	 */
	#blockRenamed(part: Path, to: string): Renamed | undefined {
		const d = this.#paths();
		const at = proseAt(d, part);
		const was = at && proseSource(d.text, at);
		return was ? this.#followed(part[1], fenceRenamed(was, to)) : undefined;
	}
	/** Gives block `i`'s rename where options reach that block by its name: of two of one name, only the first. */
	#followed(i: Path[number], rename: Renamed | undefined) {
		const doc = this.#paths().value;
		return rename
			&& doc instanceof MarkdownDoc
			&& blockNamed(doc, rename.from) === i
			? rename
			: undefined;
	}
	/**
	 * Names the fenced block of data at `block` (`['blocks', 3, 'value']`): its fence's name written
	 * over, added, or taken off where `name` is empty. A name changed is followed through the options.
	 * Refused where another block has the name: options would reach only one of them.
	 */
	nameBlock = (block: Path, name: string) => {
		const d = this.#paths();
		const i = block[0] === 'blocks' ? block[1] : undefined;
		if (d.format !== 'markdown' || typeof i !== 'number')
			return Promise.resolve(t(REFUSED.place));
		const has =
			d.value instanceof MarkdownDoc ? blockNamed(d.value, name) : undefined;
		if (has !== undefined && has !== i)
			return Promise.resolve(t('value.markdownBlockNameTaken', { name }));
		const edit = nameFencedBlock(d.text, i, name);
		const rename =
			edit.refused === undefined
				? this.#followed(
						i,
						fenceRenamed(
							edit.was,
							edit.text.slice(edit.range.start, edit.range.end)
						)
					)
				: undefined;
		if (edit.refused === undefined)
			// The fence's first mark stays: the block is found by where it starts, as it is named (rangeOf).
			return this.#make(
				() => ({
					...edit,
					range: { start: edit.range.start + 1, end: edit.range.end },
					was: edit.was.slice(1)
				}),
				{ rename }
			);
		return this.#make(() => edit);
	};
	toggleTask = (part: Path, n: number) =>
		this.#make((d) => {
			const at = proseAt(d, part);
			return at ? toggleTask(d.text, at, n) : { refused: 'place' };
		});

	/**
	 * Hands the host the change an edit makes to the text its paths are of, at the place it has in the text now,
	 * and keeps it to take back; resolves to what went wrong. One after another: a write in flight leaves
	 * a text the next one goes into.
	 */
	#make(
		work: (d: EditedDocument) => TextEdit,
		{
			rename,
			refused = REFUSED,
			land = false,
			value = false,
			taken = ''
		}: {
			rename?: Renamed;
			refused?: Record<EditRefusal, PlainKey>;
			/** Has a table the change writes take the keyboard once it shows (`landing`). */
			land?: boolean;
			/** Says the change is of a value, which its keys name. */
			value?: boolean;
			/** Holds the name the change gives a column: what is said where the table has one of it. */
			taken?: string;
		} = {}
	): Promise<string | undefined> {
		const from = { ...this.#paths() };
		const edit = work(from);
		if (edit.refused)
			return Promise.resolve(
				edit.refused === 'taken'
					? t('formula.columnExists', { name: taken })
					: t(refused[edit.refused])
			);
		// Written before, the text typed back to what it was then is a change too.
		const whole = this.#whole;
		const typing = this.#isTyping;
		if (edit.text === from.text && !this.#last) {
			// Typed and taken back meanwhile, the page may still show that.
			if (!typing) whole.#settle();
			return Promise.resolve(undefined);
		}
		const { start, end } = edit.range;
		const was = withRow(from, { start, end: start + edit.was.length });
		const keys = value ? keysIn(from, was) : undefined;
		const made = whole.#inTurn(async () => {
			const d = whole.#doc();
			if (!d.write) return t(REFUSED.place);
			// Every change passes here or through #step: neither writes while Edit is off.
			if (!d.on) return t('table.editOff');
			const live = whole.#standing(this);
			const text = live ? live.base : whole.#text();
			// Of the text these started on: the document's own go by whatever shows.
			const last = this.#from && this.#last;
			const again = last && this.#again(last, live, text);
			// What it changed before and what it changes now, where one takes more than the other.
			const over = again
				? {
						start: Math.min(start, last.was.start),
						end: Math.max(was.end, last.was.end)
					}
				: was;
			const at = again
				? {
						start: again.start - (last.was.start - over.start),
						end: again.end + (over.end - last.was.end)
					}
				: whole.#after(was, from.text, text);
			const before = live ? live.made.keys?.[0] : last?.keys;
			const key = again ? before : keys;
			if (
				!at
				|| (text !== from.text && value && keysIn(from, at, text) !== key)
			)
				return t('table.editStale');
			// The row as it is now: the reader's own change may be in it too.
			const { row = at } =
				text === from.text && !again ? was : withRow({ ...from, text }, at);
			const beside = [at.start - row.start, row.end - at.end] as const;
			const change: Change = {
				...at,
				text:
					from.text.slice(over.start, start)
					+ edit.text.slice(start, end)
					+ from.text.slice(was.end, over.end),
				// As it is there now: these edits may have written there before.
				was: text.slice(at.start, at.end)
			};
			if (change.text === change.was) {
				const problem = live && (await whole.#withoutLive(live));
				if (problem === undefined && !typing) whole.#settle();
				return problem;
			}
			/** Does what follows a change that stays. */
			const settle = (next: string) => {
				if (typing) return;
				if (rename) d.renamed?.(rename, renamedLine(text, next, at.start));
				if (land)
					whole.landing = tableWritten(next, {
						start: at.start,
						end: at.start + change.text.length
					});
			};
			if (live && sameChange(live.made.change, change)) {
				if (typing) return undefined;
				whole.#live = undefined;
				whole.#settle();
				settle(live.text);
				return undefined;
			}
			const now = { start: at.start, end: at.start + change.text.length };
			const made: Made = {
				change,
				rename,
				beside,
				keys:
					key === undefined
						? undefined
						: [key, keysIn(from, now, applied(text, change))]
			};
			const next = applied(text, change);
			const earlier = this.#last;
			// Set first: the page may show the change before the host answers.
			this.#last = {
				was: over,
				at: { ...now, row: withRow({ ...from, text: next }, now).row },
				text: next,
				keys: made.keys?.[1]
			};
			// The host takes it back as it makes this one.
			if (live) whole.#done.pop();
			whole.#sent = made;
			const problem = await d
				.write({
					...change,
					of: text,
					row: { start: at.start - beside[0], end: at.end + beside[1] },
					...(typing && { live: true as const }),
					...(live && { over: true as const })
				})
				.finally(() => (whole.#sent = undefined));
			if (problem !== undefined) {
				this.#last = earlier;
				if (live) whole.#done.push(live.made);
				return problem;
			}
			if (live) whole.#known = text;
			else whole.#follow(text);
			whole.#done.push(made);
			whole.#undone = [];
			whole.#wroteText(d, next);
			whole.#live = typing
				? {
						by: this,
						base: text,
						text: next,
						made,
						last: live ? live.last : earlier
					}
				: undefined;
			if (typing) whole.#held = true;
			else whole.#settle();
			settle(next);
			return undefined;
		});
		return made;
	}

	/** Finds what these edits wrote last in `text`: with `live` standing, what is written there without it. */
	#again(last: Last, live: Live | undefined, text: string) {
		if (live) return live.made.change;
		return last.text === text ? last.at : this.#after(last.at, last.text, text);
	}

	/** Runs `work` once the write before it has ended. */
	#inTurn<T>(work: () => Promise<T>): Promise<T> {
		const run = this.#writing.then(work);
		this.#writing = run.catch(() => undefined);
		return run;
	}

	/** Remembers the text a write left, which the page shows now or in a moment. */
	#wroteText(before: EditedDocument, text: string) {
		const latest = (d: EditedDocument) => d.latest ?? d.text;
		this.#known = text;
		this.#written =
			latest(this.#doc()) === text
				? undefined
				: { shown: latest(before), text };
	}

	/**
	 * Moves the kept changes to where they are in `text`, which someone else changed since the last of them: each
	 * lies before or after what changed, or it is forgotten, and so is every one that comes after it.
	 */
	#follow(text: string) {
		const shift = shiftBetween(this.#known, text);
		if (!shift) return;
		const known = this.#known;
		this.#known = text;
		const moved = (steps: Made[], back: boolean) => {
			// The last one lies in the text known, so its row and what is beside it are compared there.
			const last = steps.at(-1);
			if (!last) return [];
			const first = back ? inverse(last.change) : last.change;
			const at = { ...first, row: rowOfMade(last, first) };
			if (!rangeAfter(at, known, text, shift)) return [];
			let { before, after } = shift;
			const out: Made[] = [];
			for (const made of steps.toReversed()) {
				const c = back ? inverse(made.change) : made.change;
				const row = rowOfMade(made, c);
				// Those before the last by their row and a character on: what is beside it is the same too.
				const on = made === last ? 0 : 1;
				const by = movedBy(
					{ start: row.start - on, end: row.end + on },
					{ before, after, by: shift.by }
				);
				if (by === undefined) break;
				// In the text this step leaves, what is alike ends at it where it lies past the change, and what
				// changed is further on by as much as it grows where it lies before.
				if (c.end <= before) {
					const grown = c.text.length - (c.end - c.start);
					before += grown;
					after = Math.max(after, c.end) + grown;
				} else before = Math.min(before, c.start);
				const { start, end } = made.change;
				out.push({
					...made,
					change: { ...made.change, start: start + by, end: end + by }
				});
			}
			return out.reverse();
		};
		this.#done = moved(this.#done, true);
		this.#undone = moved(this.#undone, false);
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
	 * Takes the last change back, or makes the last one taken back again. Text changed elsewhere since: the
	 * change is where #follow finds it, and nothing is written where it finds none.
	 */
	#step = (back: boolean) =>
		this.#inTurn(async () => {
			const d = this.#doc();
			if (!d.write || !d.on) return;
			const text = this.#text();
			this.#follow(text);
			const [from, to] = back
				? [this.#done, this.#undone]
				: [this.#undone, this.#done];
			const made = from.pop();
			if (!made) return;
			const { change, rename, keys } = made;
			const apply = back ? inverse(change) : change;
			const there =
				text.slice(apply.start, apply.end) === apply.was
				&& (!keys || keysIn(d, apply, text) === keys[back ? 1 : 0]);
			if (!there) {
				this.#done = [];
				this.#undone = [];
				return;
			}
			const row = rowOfMade(made, apply);
			if ((await d.write({ ...apply, of: text, row })) !== undefined) {
				from.push(made);
				return;
			}
			to.push(made);
			this.#wroteText(d, applied(text, apply));
			// A rename taken back is one the other way, for the host to follow as it did the first.
			const line = renamedLine(text, applied(text, apply), apply.start);
			if (rename && back)
				d.renamed?.(
					rename.kind === 'column'
						? columnRenamed(d.value, rename.table, rename.to, rename.from)
						: { ...rename, from: rename.to, to: rename.from },
					line
				);
			else if (rename) d.renamed?.(rename, line);
		});

	undo = () => this.#step(true);
	redo = () => this.#step(false);

	/**
	 * Takes Ctrl+Z and Ctrl+Shift+Z or Ctrl+Y while editing is on and no field has the keys (a field's undo is
	 * its own typing). Says whether the key was its own. What was changed is kept while editing is off.
	 */
	key(e: KeyboardEvent): boolean {
		if (!this.on) return false;
		if (!(e.ctrlKey || e.metaKey) || e.altKey) return false;
		if (typingIn(e)) return false;
		const k = e.key.toLowerCase();
		const redo = (k === 'z' && e.shiftKey) || k === 'y';
		if (!redo && k !== 'z') return false;
		e.preventDefault();
		inBackground(redo ? this.redo() : this.undo());
		return true;
	}
}
