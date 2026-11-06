// A wide table renders only the columns near the view: building cells is what a sort, a filter
// or a page turn costs, and a phone showed 4 of 120 columns while building all of them.
import { isPrimitive } from '@arbitrary-ui/core/infer/shape';

/** Tables with more columns than this render a window of them; narrower ones render all. */
export const WINDOW_FROM = 24;

/** The narrowest a column can be dragged, in px: still wide enough to grab its edge again. */
export const MIN_COLUMN_WIDTH = 40;

export interface ColumnWindow {
	/** First unpinned column to render, and one past the last. */
	start: number;
	end: number;
	/** Width of the columns left out before and after, which spacer cells stand in for. */
	before: number;
	after: number;
}

/**
 * The unpinned columns overlapping the scroll box's view, widened by `margin` px on each side
 * so a scroll doesn't show empty space before they render. `widths` are the unpinned columns'
 * widths in order; `lead` is the width of the columns before them (pinned, index, checkbox).
 */
export function columnWindow(
	widths: number[],
	scrollLeft: number,
	viewport: number,
	lead: number,
	margin: number
): ColumnWindow {
	const from = scrollLeft - margin;
	const to = scrollLeft + viewport + margin;
	let x = lead;
	let start = widths.length;
	let end = widths.length;
	let before = 0;
	for (let i = 0; i < widths.length; i++) {
		const right = x + widths[i];
		if (start === widths.length && right > from) {
			start = i;
			before = x - lead;
		}
		if (x >= to) {
			end = i;
			break;
		}
		x = right;
	}
	if (start === widths.length) before = x - lead;
	let after = 0;
	for (let i = end; i < widths.length; i++) after += widths[i];
	return { start, end: Math.max(start, end), before, after };
}

/** Roughly how many characters a value shows: a nested one shows a short summary. */
function textLength(v: unknown): number {
	if (v === null || v === undefined) return 1;
	if (!isPrimitive(v)) return 10;
	return String(v).length;
}

/** About one character of the table's text, in px; padding and the heading's icons come on top. */
const CHAR = 7.5;
const PADDING = 24;
const HEADING_ICONS = 36;

/**
 * A column's width before it has been on screen, from its heading and some of its values: only
 * the spacers use it, until the column renders and its real width is measured.
 */
export function estimateWidth(heading: string, values: unknown[]): number {
	let chars = 0;
	for (const v of values) chars = Math.max(chars, textLength(v));
	const head = heading.length * CHAR + HEADING_ICONS;
	const body = Math.min(chars, 40) * CHAR;
	return Math.round(Math.max(head, body, 48) + PADDING);
}
