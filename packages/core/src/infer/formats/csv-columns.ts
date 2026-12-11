// Finds which column each stretch of a CSV's text is in, so a text editor can color it by column:
// the fields and the delimiters between them. A quoted field may hold delimiters and line breaks,
// and `""` is a quote inside it (RFC 4180), as the web app's editor colors it (csv-language.ts).

/** Holds a stretch of the text: a field's text in `column`, or a delimiter (`column` -1). */
export interface ColumnSpan {
	start: number;
	end: number;
	column: number;
}

/** Holds where reading stands at a line's start: a field quoted above may still be open there. */
interface ScanPoint {
	/** Holds the offset reading resumes at. */
	at: number;
	/** Holds where the field read at that point began. */
	start: number;
	column: number;
	quoted: boolean;
}

/** Holds where reading stands at the text's start. */
const START: ScanPoint = { at: 0, start: 0, column: 0, quoted: false };

/** Records a point to resume from every this many lines. */
const POINT_EVERY = 1000;

/**
 * Reads `text` once and remembers where reading stood every so many lines, so the columns of any
 * stretch of it come from the nearest point before it, not from the text's start: an editor colors
 * the lines in view as they scroll. Read it again once the text changes.
 */
export class ColumnScan {
	private readonly text: string;
	private readonly delimiter: string;
	private readonly points: ScanPoint[] = [];

	constructor(text: string, delimiter: string) {
		this.text = text;
		this.delimiter = delimiter;
		scan(text, delimiter, START, text.length, {
			point: (p) => this.points.push(p)
		});
	}

	/** Lists the spans that overlap `from`..`to`, the text's offsets, each clipped to it. */
	spans(from = 0, to = this.text.length): ColumnSpan[] {
		let point = START;
		for (const p of this.points) {
			if (p.at > from) break;
			point = p;
		}
		const spans: ColumnSpan[] = [];
		scan(this.text, this.delimiter, point, to, {
			span: (start, end, column) => {
				const s = Math.max(start, from);
				const e = Math.min(end, to);
				if (e > s) spans.push({ start: s, end: e, column });
			}
		});
		return spans;
	}
}

/**
 * Lists the spans of `text` that overlap `from`..`to`, reading from its start. A span never crosses
 * a line break: an editor colors each line's part of a field on its own.
 */
export const columnSpans = (
	text: string,
	delimiter: string,
	from = 0,
	to = text.length
) => new ColumnScan(text, delimiter).spans(from, to);

/**
 * Reads `text` from `point` up to `to` (past it while a quoted field is open), telling `on.span`
 * each field's lines and each delimiter, and `on.point` where reading stands at every
 * POINT_EVERY-th line's start.
 */
function scan(
	text: string,
	delimiter: string,
	point: ScanPoint,
	to: number,
	on: {
		span?: (start: number, end: number, column: number) => void;
		point?: (p: ScanPoint) => void;
	}
) {
	let { column, quoted, start } = point;
	let lines = 0;
	/** Ends the field running from `start` at `at`, splitting it at line breaks inside quotes. */
	const field = (at: number) => {
		if (!on.span) return;
		let s = start;
		for (let i = start; i < at; i++)
			if (text[i] === '\n') {
				on.span(s, text[i - 1] === '\r' ? i - 1 : i, column);
				s = i + 1;
			}
		on.span(s, at, column);
	};
	let i = point.at;
	for (; i < text.length; i++) {
		if (i >= to && !quoted) break;
		const c = text[i];
		if (quoted) {
			if (c === '"') {
				if (text[i + 1] === '"') i++;
				else quoted = false;
			} else if (c === '\n' && ++lines % POINT_EVERY === 0)
				on.point?.({ at: i + 1, start, column, quoted });
			continue;
		}
		if (c === '"' && i === start) quoted = true;
		else if (text.startsWith(delimiter, i)) {
			field(i);
			on.span?.(i, i + delimiter.length, -1);
			i += delimiter.length - 1;
			column++;
			start = i + 1;
		} else if (c === '\n' || c === '\r') {
			field(i);
			if (c === '\r' && text[i + 1] === '\n') i++;
			column = 0;
			start = i + 1;
			if (++lines % POINT_EVERY === 0)
				on.point?.({ at: start, start, column, quoted });
		}
	}
	if (start < to) field(Math.min(text.length, Math.max(start, to)));
}
