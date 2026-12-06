// Masks a text file as written, for what prints it (a diff of two texts): a markdown file's front
// matter, table cells and data blocks masked where the options say, each written over its own place in
// the text, the rest kept byte for byte. A text with nothing masked comes back as it was.
import type { AuiOptions, Path } from './aui';
import { isPlainObject } from './guards';
import { masked, placedOptions } from './as-shown';
import { locate, valueRange, type TextRange } from './locate';
import { MarkdownDoc, parseMarkdown } from './markdown';
import { maskOne, REDACTED } from './values/mask';

/**
 * Masks text file `text`, which sits under `key` in the document the options name (a compared file's
 * key). A markdown file's parts are masked as the app masks them, each written over the value alone
 * where the text has its exact place, else over its whole lines, so nothing masked is left in the clear.
 * Any other text has no parts: a mask on it (`$`, or its key) masks it whole.
 */
export function maskedText(
	text: string,
	key: string,
	markdown: boolean,
	auiOptions: AuiOptions | undefined
): string {
	if (!auiOptions) return text;
	// The comparison's `$` holds both texts: a mask there masks each whole.
	const whole = auiOptions.$?.mask;
	if (whole) return text && maskOne(text, whole);
	const value: unknown = markdown ? parseMarkdown(text) : text;
	const shown = (
		masked({ [key]: value }, placedOptions(value, auiOptions, [key])) as Record<
			string,
			unknown
		>
	)[key];
	if (shown === value) return text;
	if (!(shown instanceof MarkdownDoc) || !(value instanceof MarkdownDoc))
		return typeof shown === 'string' ? shown : REDACTED;
	return writtenOver(text, changes(value, shown));
}

/** Holds a value the masks changed: its place in the document, and what it reads masked. */
interface Change {
	path: Path;
	value: unknown;
}

/** Lists the values masking changed in a markdown file, by their paths in it. */
function changes(doc: MarkdownDoc, shown: MarkdownDoc): Change[] {
	const out: Change[] = [];
	const walk = (a: unknown, b: unknown, path: Path) => {
		if (a === b) return;
		const both =
			(Array.isArray(a) && Array.isArray(b))
			|| (isPlainObject(a) && isPlainObject(b));
		if (!both) {
			out.push({ path, value: b });
			return;
		}
		for (const k of Object.keys(a as object))
			walk(
				(a as Record<string, unknown>)[k],
				(b as Record<string, unknown>)[k],
				[...path, Array.isArray(a) ? Number(k) : k]
			);
	};
	walk(doc.frontMatter, shown.frontMatter, ['frontMatter']);
	doc.blocks.forEach((block, i) => {
		const masked = shown.blocks[i];
		if (block === masked) return;
		if (block.kind === 'data' && masked.kind === 'data')
			walk(block.value, masked.value, ['blocks', i, 'value']);
		else if (block.kind === 'table' && masked.kind === 'table')
			walk(block.rows, masked.rows, ['blocks', i, 'rows']);
		else out.push({ path: ['blocks', i], value: REDACTED });
	});
	return out;
}

/** Holds text to write over a range of the original. */
interface Edit extends TextRange {
	text: string;
}

/**
 * Writes each change over its value in `text`; where the text has no range of the value alone, over
 * each whole line of the part locate finds (the whole text where it finds none).
 */
function writtenOver(text: string, found: Change[]): string {
	const edits: Edit[] = found.map(({ path, value }) => {
		const exact = valueRange(text, path, 'markdown');
		const shown = typeof value === 'string' ? value : REDACTED;
		if (exact) return { ...exact, text: shown };
		const near = locate(text, path, 'markdown') ?? {
			start: 0,
			end: text.length
		};
		return redactedLines(text, near);
	});
	edits.sort((a, b) => a.start - b.start || b.end - a.end);
	// Overlapping edits (a cell's value inside its row's lines) become the lines that hold them both.
	const merged: Edit[] = [];
	for (const e of edits) {
		const last = merged.at(-1);
		if (last && e.start < last.end)
			merged[merged.length - 1] = redactedLines(text, {
				start: last.start,
				end: Math.max(last.end, e.end)
			});
		else merged.push(e);
	}
	let out = text;
	for (const e of merged.reverse())
		out = out.slice(0, e.start) + e.text + out.slice(e.end);
	return out;
}

/** Makes an edit that writes REDACTED over each line `r` touches, keeping the line breaks. */
function redactedLines(text: string, r: TextRange): Edit {
	const start = text.lastIndexOf('\n', r.start - 1) + 1;
	const next = text.indexOf('\n', Math.max(r.end - 1, start));
	const end = next < 0 ? text.length : next;
	const lines = text.slice(start, end).split('\n');
	return {
		start,
		end,
		text: lines
			.map((l) => (l.endsWith('\r') ? `${REDACTED}\r` : REDACTED))
			.join('\n')
	};
}
