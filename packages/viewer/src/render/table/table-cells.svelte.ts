import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	type FieldOptions,
	type Path,
	optionsAt
} from '@arbitrary-ui/core/infer/aui';
import { formulaAt } from '@arbitrary-ui/core/infer/values/cell-looks';
import { moneyOf } from '@arbitrary-ui/core/infer/values/money';
import { refOf } from '@arbitrary-ui/core/infer/schema/refs';
import {
	encodedKind,
	imageField,
	isComparedColumn,
	isPrimitive,
	isSeries,
	isShortNumberList,
	KEY_COLUMN,
	NOTE_COLUMN,
	summarize,
	type ColumnKey,
	type PivotKind,
	type Row,
	type RowKey
} from '@arbitrary-ui/core/infer/shape';
import { firstSample } from '@arbitrary-ui/core/infer/sample.svelte';
import type { TreeNode } from '@arbitrary-ui/core/infer/shapes/tree';
import {
	formatValue,
	nestedJson,
	opensBelow
} from '@arbitrary-ui/core/infer/values';
import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import { cellPath as cellPathIn, cellRef, cellTail, formatKey } from './cells';
import type { ColumnModel } from './column-model.svelte';
import { toldApart, type Comparison } from './comparison';
import {
	objectInvalidTitle,
	keyMarkAt,
	pathAttr,
	variantAt,
	type RenderSettings
} from '../context';
import type { PinOffsets } from './pins.svelte';
import type { RowView } from './row-view.svelte';
import { cellLayout, LONG_TEXT, treeIndent } from './table-view';
import { readonlyReason } from '../value-field';
import { branchNames, openBranch } from '../variants';

/** Describes what a table hands its cells: its parts, and the props that mark or place a cell. */
export interface TableCellsHost {
	settings: RenderSettings;
	columns: ColumnModel;
	rows: RowView;
	pins: () => PinOffsets;
	path: () => Path;
	pivot: () => PivotKind | false | undefined;
	/** Finds where a gathered row's cell sits in the document; unset, at the table's path. */
	placeOf: () => ((row: RowKey, c: ColumnKey) => Path | undefined) | undefined;
	/** Says why the table's values aren't written in the document's text by themselves (NotInPlace); undefined where they are. */
	elsewhere: () => string | undefined;
	/** Tells whether each row stands for several of the table's: a group. */
	gathered: () => boolean;
	/** Gives what a diff or pivot says of each cell: changed from what, let pass by a rule, expected. */
	comparison: () => Comparison | undefined;
	/** Gives the text a cell shows in place of its value's, where the caller has one. */
	cellText: () =>
		| ((row: Row, c: ColumnKey) => { text: string; title?: string } | undefined)
		| undefined;
	/** Finds the note a cell shows. */
	noteText: (row: Row, c: ColumnKey) => string | undefined;
	/** Lists the drawn rows whose text in a column is cut, as measured on the page; unset where nothing is drawn. */
	cutRows?: (c: ColumnKey) => RowKey[];
}

type Leaf = TreeNode & { kind: 'leaf' };

/** Says why a cell changed as expected: its reason, or that it was expected. */
const expectedTitle = (note: string | undefined) =>
	note ? t('compare.expectedTitle', { note }) : t('compare.expectedPlain');

/**
 * Decides what a table's data cells show and which of them open into the line below: a structure,
 * a reference, text too long for its column. Holds which cell of each row is open.
 */
export class TableCells {
	#host: TableCellsHost;

	/** Holds each row's open cell: several rows can be open at once, each showing one of its cells. */
	readonly expanded = new SvelteMap<RowKey, ColumnKey>();

	/** Holds the closed details the reader or a find opened, by row and column. */
	readonly #openedDetails = new SvelteSet<string>();

	/** Tells whether a detail that starts closed is open. */
	detailOpen(row: RowKey, c: ColumnKey) {
		return this.#openedDetails.has(`${row}\u0000${c}`);
	}

	/** Opens a detail that starts closed, or closes it. */
	openDetail(row: RowKey, c: ColumnKey, open: boolean) {
		this.#openedDetails[open ? 'add' : 'delete'](`${row}\u0000${c}`);
	}

	/**
	 * Gives what explains a comparison's key, for the key's tooltip: nothing while it is written on the line
	 * under the row. In a column of its own it may be cut or scrolled away, so the tooltip stays.
	 */
	keyNote(row: Row): string | undefined {
		const note = row.cells[NOTE_COLUMN];
		if (typeof note !== 'string') return undefined;
		const cm = this.#host.columns;
		const written =
			cm.details.includes(NOTE_COLUMN)
			&& (!cm.isClosedDetail(NOTE_COLUMN)
				|| this.detailOpen(row.key, NOTE_COLUMN));
		return written ? undefined : note;
	}

	/**
	 * Holds the column whose texts all open (expandAll): only a drawn text can tell whether its column
	 * cuts it, so each opens as its row comes into view (openWhenCut).
	 */
	#allOpen = $state<ColumnKey>();
	/** Holds the rows the reader opened or closed by hand since: they stay as they are. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- nothing that shows reads it
	readonly #byHand = new Set<RowKey>();

	constructor(host: TableCellsHost) {
		this.#host = host;
	}

	/** Gives what opens a cell's text once it is found cut, while its column is all open; else undefined. */
	openWhenCut(row: RowKey, column: ColumnKey): (() => void) | undefined {
		if (this.#allOpen !== column) return undefined;
		return () => {
			if (!this.#byHand.has(row)) this.expanded.set(row, column);
		};
	}

	/** Tells whether any row has a cell open. */
	readonly anyOpen = $derived.by(() =>
		this.#host.columns.rows.some((r) => this.openColumn(r) !== undefined)
	);

	/** Tells whether any cell (in the first rows) opens a detail row. */
	readonly expandable = $derived.by(() => {
		const cm = this.#host.columns;
		return cm.rows
			.slice(0, 100)
			.some((r) => cm.columns.some((c) => this.isComplex(r.cells[c], c)));
	});

	/** Finds what a reference in a cell names: a row elsewhere in the document, a file. */
	refTarget(v: unknown, c: ColumnKey) {
		const s = this.#host.settings;
		return cellRef(v, c, s.root, s.ids, s.format.locale, s.localFile);
	}

	/** Finds where a cell sits in the document. */
	cellPath(row: Row, c: ColumnKey): Path {
		const h = this.#host;
		return h.placeOf()?.(row.key, c) ?? cellPathIn(h.path(), row.key, c);
	}

	/** Names a cell's value as a Primitive does: by its column, or by its row key in a comparison. */
	primitiveKey(row: Row, c: ColumnKey) {
		return formatKey(this.#host.pivot() ?? false, row.key, c);
	}

	/** Tells whether a diff's row has a changed cell: it has a value from before. */
	wasIn(row: Row, c: ColumnKey): boolean {
		return !!this.#host.comparison()?.changed(row.key, c);
	}

	/** Writes the value from before, as the column shows values; a missing one as a dash. */
	wasText(row: Row, c: ColumnKey): string {
		const before = this.#host.comparison()?.before(row.key) ?? {};
		const was = before[c];
		const text = this.#otherText(c, was, before);
		if (!isPrimitive(was)) return text;
		const { kind } = this.#host.columns.formatted(c, was, before);
		const now = row.cells[c];
		return toldApart(
			was,
			{ text, kind },
			[{ value: now, text: this.#otherText(c, now, row.cells) }],
			this.#host.settings.format.locale
		);
	}

	/**
	 * Gives the options a cell shows by: in a pivot, whose column is a file and its line a field, that file's
	 * field's. The column still says what language its texts are in: translations are ICU messages.
	 */
	#optionsOf(row: Row, c: ColumnKey): FieldOptions | undefined {
		const h = this.#host;
		const placed = h.pivot() ? h.placeOf()?.(row.key, c) : undefined;
		const column = h.columns.columnOptions.get(c);
		const own = placed && optionsAt(h.settings, placed);
		if (!own) return column;
		return column?.language ? { language: column.language, ...own } : own;
	}

	/** Writes a cell that differs from one it is set against and would look the same; undefined where it doesn't. */
	#apartText(row: Row, c: ColumnKey) {
		const h = this.#host;
		const { format } = h.settings;
		const show = (at: ColumnKey) =>
			formatValue(
				this.primitiveKey(row, at),
				row.cells[at],
				h.columns.parentOf(row, at),
				format,
				this.#optionsOf(row, at),
				at
			);
		const value = row.cells[c];
		if (typeof value !== 'number' && typeof value !== 'string')
			return undefined;
		const own = show(c);
		const before = h.comparison()?.before(row.key);
		const others = h.pivot()
			? h.columns.columns
					.filter(
						(o) => o !== c && isComparedColumn(o) && isPrimitive(row.cells[o])
					)
					.map((o) => ({ value: row.cells[o], text: show(o).text }))
			: [
					{
						value: before?.[c],
						text: this.#otherText(c, before?.[c], before ?? {})
					}
				];
		const text = toldApart(value, own, others, format.locale);
		return text === own.text ? undefined : { text, title: own.title };
	}

	/**
	 * Writes a value a cell is set against, as the column shows values; a missing one as a dash, a formula
	 * without a result as itself. A list the cell shows whole (chips, a few numbers) reads as its items; one that opens below, as its summary.
	 */
	#otherText(c: ColumnKey, v: unknown, cells: Row['cells']): string {
		if (v === undefined || v === null) return formulaAt(cells, c) ?? '—';
		if (isPrimitive(v)) return this.#host.columns.formatted(c, v, cells).text;
		if (
			Array.isArray(v)
			&& v.length > 0
			&& !this.#isSparkline(c, v)
			&& !this.isComplex(v, c)
			&& v.every(isPrimitive)
		)
			return v
				.map((x) => this.#host.columns.formatted(c, x, cells).text)
				.join(', ');
		return summarize(v, undefined, this.#host.settings.format.locale);
	}

	/** Says what the column's check gives where the cell holds something else; none where it agrees or nothing checks it. */
	#checkTitle(row: Row, c: ColumnKey): string | undefined {
		const check = this.#host.columns.checked?.checks.get(c);
		const given = check?.differ.get(row.key);
		if (!check || given === undefined) return undefined;
		return check.condition
			? t('table.checkFails', { formula: check.formula })
			: t('table.checkDiffers', {
					value: this.#otherText(c, given, row.cells)
				});
	}

	/** Says a cell empty in the data shows what its column's check gives; none for any other cell. */
	#filledTitle(row: Row, c: ColumnKey): string | undefined {
		return this.#host.columns.checked?.checks.get(c)?.filled.has(row.key)
			? t('table.checkFilled')
			: undefined;
	}

	/**
	 * Says why a cell can't be changed where the host writes the text, by what is quick to tell: its
	 * column is worked out or converted, it holds several values. None for a cell that opens as a field.
	 */
	readonlyTitle(row: Row, c: ColumnKey): string | undefined {
		const { columns: cm, settings } = this.#host;
		const elsewhere = this.#host.elsewhere();
		if (elsewhere) return elsewhere;
		if (this.#host.gathered()) return t('table.editGroup');
		if (c === KEY_COLUMN) return t('table.editKey');
		if (cm.isFormula(c)) return t('table.editComputed');
		if (cm.convertedFrom.has(c)) return t('table.editConverted');
		return readonlyReason(settings, this.cellPath(row, c), row.cells[c]);
	}

	/** Says what a cell a rule let pass differs from; none for a cell no rule let pass. */
	#passedTitle(row: Row, c: ColumnKey): string | undefined {
		const passed = this.#host.comparison()?.passed(row.key, c);
		if (!passed) return undefined;
		return t('compare.passedTitle', {
			other: this.#otherText(c, passed.other, row.cells)
		});
	}

	/**
	 * Names the form a schema's `oneOf` says a cell's object takes, before its summary; the tabs
	 * for all of them show when it opens.
	 */
	formOf(row: Row, c: ColumnKey, summary: string): string | undefined {
		if (this.#host.pivot()) return undefined;
		const s = this.#host.settings;
		const p = this.cellPath(row, c);
		const v = variantAt(s, p);
		const i = v && openBranch(v);
		if (i === undefined) return undefined;
		const name = branchNames(s, p, v!.branches)[i];
		// `bank_transfer` already says Bank transfer.
		const bare = (text: string) =>
			text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
		return bare(summary).startsWith(bare(name)) ? undefined : name;
	}

	/** Tells whether text is too big for most columns (see opensBelow): a glimpse in the cell, all of it below. */
	longText(v: unknown, column: ColumnKey): v is string {
		return this.#textIn(v, column) === 'long';
	}

	/**
	 * Tells how a cell shows text that may not fit its column: `long`, a glimpse of text too big for most
	 * columns; `text`, all of it, where its two lines may cut it (clamped.ts measures that). Undefined for
	 * short text and anything else, and for text cut on one line, its whole in a tooltip (cellTail).
	 */
	#textIn(v: unknown, column: ColumnKey): 'long' | 'text' | undefined {
		if (typeof v !== 'string') return undefined;
		const { columnOptions } = this.#host.columns;
		// Short code is still code, which opens below; it is told by the option alone, for speed.
		if (v.length < LONG_TEXT && !columnOptions.get(column)?.language)
			return undefined;
		const f = this.#host.columns.formatted(column, v);
		if (opensBelow(f)) return 'long';
		return (f.kind === 'text' || f.kind === 'multiline')
			&& f.text.length > LONG_TEXT
			&& cellTail(f, columnOptions.get(column)?.ellipsis, true, false)
				=== undefined
			? 'text'
			: undefined;
	}

	/**
	 * Holds the columns whose cells keep room for the arrow before their text, all alike, so the texts of
	 * a column line up and stay in place as an arrow comes and goes. Judged on the first rows; a text
	 * further down keeps the room for itself.
	 */
	readonly #textColumns = $derived.by(() => {
		const { rows, columns } = this.#host.columns;
		const first = rows.slice(0, 1000);
		const isLong = (v: unknown) =>
			typeof v === 'string' && v.length >= LONG_TEXT;
		return columns.filter((c) =>
			first
				.map((r) => r.cells[c])
				.filter(isLong)
				.slice(0, 20)
				.some((v) => this.#textIn(v, c))
		);
	});

	/** Tells whether a value opens below as text, not as the JSON or the list it holds. */
	opensAsText(v: unknown, column: ColumnKey): v is string {
		return (
			typeof v === 'string'
			&& (this.longText(v, column)
				|| (nestedJson(v) === undefined && !encodedKind(v)))
		);
	}

	/** Tells whether a cell holds structure, or too much text: it shows a summary and opens into a line below. */
	isComplex(v: unknown, column: ColumnKey): boolean {
		if (this.refTarget(v, column)) return true;
		if (typeof v === 'string')
			return (
				nestedJson(v) !== undefined
				|| !!encodedKind(v)
				|| this.longText(v, column)
			);
		if (isPrimitive(v)) return false;
		// `{}` and `[]` show as they are; there is nothing to open.
		if (Object.keys(v as object).length === 0) return false;
		if (refOf(v) !== undefined) return false;
		if (
			isShortNumberList(v)
			|| (column !== undefined && this.#isSparkline(column, v))
			|| moneyOf(v)
		)
			return false;
		if (
			Array.isArray(v)
			&& v.length <= 5
			&& v.every((x) => typeof x === 'string' && x.length <= 24)
		)
			return false;
		return true;
	}

	/**
	 * Tells whether a card's field shows a structure, which goes under its label: an object or list, or
	 * a string that reads as one (JSON, JSON cut short, base64 JSON, a token), unless the options ask for text.
	 */
	isStructure(v: unknown, c: ColumnKey): boolean {
		return (
			!isPrimitive(v)
			|| (typeof v === 'string'
				&& this.#host.columns.columnOptions.get(c)?.format !== 'text'
				&& (nestedJson(v) !== undefined || !!encodedKind(v)))
		);
	}

	/**
	 * Finds the row's open column, if it is still shown and still holds something to open: any text, as
	 * how much of it a cell shows depends on the column's width, and a list shown as text.
	 */
	openColumn(row: Row): ColumnKey | undefined {
		const c = this.expanded.get(row.key);
		return c !== undefined
			&& this.#host.columns.columns.includes(c)
			&& (typeof row.cells[c] === 'string'
				|| this.isComplex(row.cells[c], c)
				|| this.#host.columns.listShown(row, c) !== undefined)
			? c
			: undefined;
	}

	/**
	 * Opens every row's cell of a column of objects, lists or texts at once or, when all are open,
	 * closes them. A text the column's width cuts opens as its row is drawn. Undefined for a column with nothing to open, and in a comparison, where a row
	 * opens whole. A column's menu asks on every opening, so it reads up to sampleSize() rows, as
	 * uniqueAmong does: only a read of every row may say there is nothing to open, and "all open" is
	 * judged on the rows read. Toggling reads every row, checking each text once (a column of a few
	 * statuses repeats them a million times).
	 */
	expandAll(column: ColumnKey) {
		if (this.#host.pivot()) return undefined;
		const { rows } = this.#host.columns;
		const read = firstSample(rows);
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a cache for this call, nothing reads it reactively
		const texts = new Map<string, boolean>();
		const opens = (r: Row) => {
			const v = r.cells[column];
			if (typeof v !== 'string') return this.isComplex(v, column);
			let complex = texts.get(v);
			if (complex === undefined) {
				complex = this.isComplex(v, column);
				texts.set(v, complex);
			}
			return complex;
		};
		const someOpen = read.some(opens);
		const cut = this.#host.cutRows?.(column) ?? [];
		if (!someOpen && !cut.length && read.length === rows.length)
			return undefined;
		const { expanded } = this;
		const all =
			(someOpen || cut.length > 0)
			&& cut.every((key) => expanded.get(key) === column)
			&& read.every((r) => expanded.get(r.key) === column || !opens(r));
		return {
			all,
			toggle: () => {
				this.#byHand.clear();
				this.#allOpen = all ? undefined : column;
				for (const r of rows) {
					if (all) {
						if (expanded.get(r.key) === column) expanded.delete(r.key);
					} else if (opens(r)) expanded.set(r.key, column);
				}
				if (!all) for (const key of cut) expanded.set(key, column);
			}
		};
	}

	/** Tells whether the cell shows open in the row below; a pivot's row opens whole. */
	cellOpen(row: Row, column: ColumnKey): boolean {
		return (
			this.expanded.has(row.key)
			&& (!!this.#host.pivot() || this.expanded.get(row.key) === column)
		);
	}

	/** Opens the cell, or closes it when open; other rows stay as they are. */
	toggle(row: Row, column: ColumnKey) {
		this.#byHand.add(row.key);
		if (this.cellOpen(row, column)) this.expanded.delete(row.key);
		else this.expanded.set(row.key, column);
	}

	#isSparkline(c: ColumnKey, v: unknown): v is number[] {
		return (
			this.#host.columns.columnOptions.get(c)?.view === 'sparkline'
			&& isSeries(v)
		);
	}

	/** Tells what a data cell shows, in the order the cell checks: the first that holds. */
	cellShows(line: Leaf, c: ColumnKey) {
		const row = line.row;
		const v = row.cells[c];
		if (this.#host.rows.treeOn && c === KEY_COLUMN)
			return { as: 'treeKey' } as const;
		if (v === undefined) {
			const pivot = this.#host.pivot();
			// A language without the plural form lacks nothing there.
			const lacks =
				pivot === 'missing'
					? this.#host.rows.diffs?.get(row.key)?.has(c)
					: pivot;
			return lacks && isComparedColumn(c)
				? ({ as: 'missing' } as const)
				: ({ as: 'absent' } as const);
		}
		if (typeof v === 'object' && v !== null && Object.keys(v).length === 0)
			return { as: 'empty' } as const;
		if (this.#isSparkline(c, v)) return { as: 'series', values: v } as const;
		const ref = this.refTarget(v, c);
		if (ref) return { as: 'ref', ref } as const;
		const text = this.#textIn(v, c);
		// What the check above left out isn't text: `text` is only told of a string.
		if (text) return { as: text } as const;
		if (this.isComplex(v, c)) {
			// The field of a cell's object that is the image it wraps (`imageField`).
			const image = imageField(v, this.primitiveKey(row, c));
			return image
				? ({ as: 'image', image } as const)
				: ({ as: 'complex' } as const);
		}
		const list = this.#host.columns.listShown(row, c);
		if (list !== undefined)
			return { as: list.length > LONG_TEXT ? 'joined' : 'list', list } as const;
		return isPrimitive(v)
			? ({ as: 'primitive' } as const)
			: ({ as: 'value' } as const);
	}

	/**
	 * Works out what a data cell shows and how, in one pass. One derived per cell reads each signal the
	 * table shares (the column options, the strip, the document, the path) once: a derived per attribute
	 * subscribed every cell to each several times, and a page turn removed each subscription with a
	 * scan of every cell's (see `Strip`'s note on measuring).
	 */
	cellFacts(line: Leaf, c: ColumnKey, i: number) {
		const h = this.#host;
		const s = h.settings;
		const cm = h.columns;
		const rv = h.rows;
		const pivot = h.pivot();
		const row = line.row;
		const v = row.cells[c];
		const pos = cm.colorPosition(v, i);
		const at = pivot ? undefined : this.cellPath(row, c);
		// A pivot's cell names where its side holds the value, for the search to find and mark it.
		const placed = pivot ? h.placeOf()?.(row.key, c) : at;
		const was = this.wasIn(row, c);
		const comparison = h.comparison();
		const shows = this.cellShows(line, c);
		const expectedHere = comparison?.expected(row.key, c);
		const isExpected = !!expectedHere;
		const diff =
			!isExpected
			&& ((pivot !== 'missing' && rv.diffs?.get(row.key)?.has(c)) || was);
		return {
			v,
			pos,
			// CSS gets a number: the count of a list of objects, a BigInt with every digit.
			number:
				pos === undefined
					? undefined
					: (typeof v === 'bigint' && String(v)) || String(cm.scaled(c, v)),
			pins: h.pins().attrs(c),
			invalid:
				[at && objectInvalidTitle(s, at), this.#checkTitle(row, c)]
					.filter(Boolean)
					.join('\n') || undefined,
			worked: this.#filledTitle(row, c),
			readonly:
				pivot || !this.#host.settings.edit
					? undefined
					: this.readonlyTitle(row, c),
			keyMark: at ? keyMarkAt(s, at) : undefined,
			dataPath: placed && pathAttr(s, placed),
			scaleBg: cm.cellScale(c, v, pos, cm.colorRanges[i]),
			scaled: !!cm.scaleOf(c) && pos !== undefined,
			layout: cellLayout(cm.numeric[i], v),
			treeIndent:
				c === rv.treeColumn ? treeIndent(line.depth, 1.125) : undefined,
			shown:
				c === rv.treeColumn
					? { text: line.label.join(' › '), title: undefined }
					: (h.cellText()?.(row, c)
						?? (diff ? this.#apartText(row, c) : undefined)),
			diff,
			was,
			// In a comparison's items, where the table is wider than its box: a changed value goes under what
			// it was, and a text of several words wraps, so that old and new are both on screen.
			wraps:
				!pivot
				&& !!comparison
				&& (was || (typeof v === 'string' && /\s/.test(v))),
			passed: diff ? undefined : this.#passedTitle(row, c),
			wrong: rv.wrongTitle(row, c),
			note: h.noteText(row, c),
			expected: expectedHere && expectedTitle(expectedHere.note),
			key: this.primitiveKey(row, c),
			parent: cm.parentOf(row, c),
			path: [...h.path(), row.key, c],
			fieldOptions: this.#optionsOf(row, c),
			delta: cm.signed(
				c,
				comparison?.before(row.key)?.[c],
				row.cells[c],
				row.cells
			),
			shows,
			/** Keeps the arrow's room before the value. */
			textRoom:
				shows.as === 'text'
				|| shows.as === 'long'
				|| shows.as === 'joined'
				|| this.#textColumns.includes(c)
		};
	}
}
