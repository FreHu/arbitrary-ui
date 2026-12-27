// Finds the rows of a CSV written with another separator than its header, as when two exports are
// joined into one file. The rows stay as read: a warning names them, and nothing reads them again.
import Papa from '../../vendor/papaparse/papaparse';
import type { QuotedRow } from '../../vendor/papaparse/papaparse';
import { isFilled } from '../missing-words';

/** Names each separator a row may be written with in place of the header's, as messages name it. */
const SEPARATORS = {
	';': 'semicolon',
	',': 'comma',
	'\t': 'tab',
	'|': 'bar'
} as const;

type Separator = keyof typeof SEPARATORS;

/** Holds the rows written with one other separator: which, the first of them and how many. */
export interface OtherSeparator {
	separator: (typeof SEPARATORS)[Separator];
	/** Holds the index of the first of them among the rows. */
	row: number;
	/** Counts them. */
	rows: number;
}

/** Sets how many rows as wide as the header say what each column holds. */
const SAMPLE = 200;

/** Sets how many rows in a line say as much as one row whose numbers and dates fit their columns. */
const RUN = 3;

/** Matches a number, a date or a time by its characters: digits, signs and currency signs, no words. */
const FIGURE =
	/^[-+(]?[$€£¥]?\s?\d[\d\s.,:/+'-]*(?:T\d[\d:.+-]*)?Z?\s?[)%$€£¥]?$/;

/** Matches a number with commas in it, which a comma between two fields can't be told from. */
const COMMA_NUMBER = /^\s*[-+]?\d+(?:,\d+)+(?:\.\d+)?\s*$/;

/** Says what the filled cells of a column are: all figures, none of them, or both. */
type Kind = 'figures' | 'words' | 'mixed';

/** Reads what each column holds from the first rows as wide as the header that show no other separator. */
function kindsOf(
	body: string[][],
	width: number,
	mayBeOther: (cells: string[]) => boolean
): (Kind | undefined)[] {
	const kinds = new Array<Kind | undefined>(width).fill(undefined);
	let read = 0;
	for (const cells of body) {
		if (cells.length !== width || mayBeOther(cells)) continue;
		cells.forEach((c, i) => {
			const cell = c.trim();
			if (!isFilled(cell)) return;
			const kind = FIGURE.test(cell) ? 'figures' : 'words';
			kinds[i] = kinds[i] === undefined || kinds[i] === kind ? kind : 'mixed';
		});
		if (++read >= SAMPLE) break;
	}
	return kinds;
}

/**
 * Returns a row as its line was written; undefined where the first field is a value in quotes, whose
 * separators are its own. A line of quoted fields (`"4";"Dan"`) reads as one field up to the header's
 * separator: `quoted` may mark it, and its quotes are put back.
 */
function lineOf(
	cells: QuotedRow,
	delimiter: string,
	other: string
): string | undefined {
	if (!cells.quoted?.includes(0)) return cells.join(delimiter);
	return cells[0].includes(`"${other}"`)
		? [`"${cells[0]}"`, ...cells.slice(1)].join(delimiter)
		: undefined;
}

/** Splits a line at `separator`, one field more than `width` at most; one empty field past it is dropped. */
function fieldsOf(line: string, separator: string, width: number): string[] {
	const fields = line.includes('"')
		? (Papa.parse<string[]>(line, { delimiter: separator, newline: '\n' })
				.data[0] ?? [])
		: line.split(separator, width + 2);
	return fields.length === width + 1 && !fields[width].trim()
		? fields.slice(0, width)
		: fields;
}

/** Says how a row reads when split at the other separator. */
interface Reading {
	row: number;
	/** Says it has as many fields as the header. */
	full: boolean;
	/** Says it has two fields or more, no more than the header. */
	split: boolean;
	/** Says no field is a word under figures, or a figure under words. */
	fits: boolean;
	/** Says it is the header, or a figure in it stands under figures. */
	shown: boolean;
	/** Says a space follows each separator, as in prose, or the line may be one number (`1,5`). */
	loose: boolean;
	/** Says the header's separator splits it into one field. */
	single: boolean;
}

/**
 * Finds the rows written with another separator than `delimiter`, for each such separator, and marks
 * them by their index. A row is one when splitting it at the other separator gives as many fields as
 * the header, and either
 * - its numbers and dates stand in the columns that hold them, and its words don't, or it is the header; or
 * - it is one of three such rows in a line, where no row that reads well has that separator in its first
 *   field.
 * Once one is found, the rows beside it count with less: a value out of place, last fields left off. A row that is
 * merely short (exporters leave off empty fields), or a note or an address with semicolons in it,
 * is none.
 */
export function otherSeparators(
	head: string[],
	body: QuotedRow[],
	delimiter: string
): { found: OtherSeparator[]; rows: ReadonlySet<number> } {
	const rows = new Set<number>();
	const found: OtherSeparator[] = [];
	const width = head.length;
	const others = (Object.keys(SEPARATORS) as Separator[]).filter(
		(s) => s !== delimiter
	);
	const [a, b, c] = others;
	const mayBeOther = ([first = '']: string[]) =>
		first.includes(a) || first.includes(b) || first.includes(c);
	// One look at each row's first field: most files stop here.
	const candidates: number[] = [];
	if (width >= 2)
		for (let row = 0; row < body.length; row++)
			if (mayBeOther(body[row])) candidates.push(row);
	if (!candidates.some((row) => body[row].length !== width))
		return { found, rows };
	const kinds = kindsOf(body, width, mayBeOther);
	if (!kinds.some(Boolean)) return { found, rows };
	const heading = head.map((h) => h.trim());
	for (const other of others) {
		/** Counts the rows that read well as they are, with the separator in their first field. */
		let within = 0;
		const readings: Reading[] = [];
		for (const row of candidates) {
			const cells = body[row];
			if (rows.has(row) || !cells[0].includes(other)) continue;
			const line = lineOf(cells, delimiter, other);
			const written = line === undefined ? [] : fieldsOf(line, other, width);
			const fields = written.map((f) => f.trim());
			const isHead =
				fields.length === width && fields.every((f, i) => f === heading[i]);
			let fits = fields.length >= 2 && fields.length <= width;
			let shown = isHead;
			for (let i = 0; i < fields.length && fits && !isHead; i++) {
				const kind = kinds[i];
				if (!isFilled(fields[i]) || !kind || kind === 'mixed') continue;
				const figure = FIGURE.test(fields[i]);
				fits = figure === (kind === 'figures');
				if (figure && fits) shown = true;
			}
			const full = fields.length === width;
			if (cells.length === width && !(full && fits && shown)) within++;
			else
				readings.push({
					row,
					full,
					split: fields.length >= 2 && fields.length <= width,
					fits,
					shown,
					single: cells.length === 1,
					loose:
						!isHead
						&& (COMMA_NUMBER.test(line ?? '')
							|| written.slice(1).every((f) => /^\s/.test(f)))
				});
		}
		// A row as wide as the header may hold a list in its first field: it says nothing by itself.
		const telling = readings.filter(
			(r) => r.full && r.fits && body[r.row].length !== width
		);
		const inRun = (i: number) => {
			const r = telling[i];
			return (
				r.single
				&& (r.shown || !r.loose)
				&& telling[i + RUN - 1]?.row === r.row + RUN - 1
				&& telling
					.slice(i, i + RUN)
					.every((t) => t.single && (t.shown || !t.loose))
			);
		};
		const sure = telling.find(
			(r, i) => (r.shown && !r.loose) || (!within && inRun(i))
		);
		if (!sure) continue;
		// The rows right above it that split into the header's width too, whatever is in them.
		let first = readings.indexOf(sure);
		for (let r = readings[first - 1]; r; r = readings[first - 1]) {
			if (r.row !== readings[first].row - 1 || !r.single || !r.full || r.loose)
				break;
			first--;
		}
		const changed: number[] = [];
		for (const r of readings.slice(first)) {
			const known = r.split && r.fits && r.shown;
			const below = r.split && changed.at(-1) === r.row - 1;
			if (known || (r.single && (r.full || below))) changed.push(r.row);
		}
		if (within > changed.length) continue;
		for (const row of changed) rows.add(row);
		found.push({
			separator: SEPARATORS[other],
			row: changed[0],
			rows: changed.length
		});
	}
	return { found, rows };
}
