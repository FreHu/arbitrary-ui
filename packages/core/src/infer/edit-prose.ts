// Changes the prose of a markdown file as written: one of a text block's top-level elements (a
// paragraph, a heading, a list, a quote, a code block), or one item of a list, replaced by new
// markdown; a task's box ticked or cleared. As edit.ts changes one value: only those characters
// change, and the text is read again to prove that every other element, item and table is still
// where it was.
import type { TextRange } from './locate';
import { spliced, type TextEdit } from './edit';
import {
	fenceNamed,
	fenceOpening,
	markdownLayout,
	type MarkdownLayout
} from './markdown';
import { markdownTokens } from './markdown/markdown-tokens';
import { plainLineEnds } from './text-shift';

/** Matches a line end, however it is written. */
const LINE_END = /\r\n?|\n/;

/** Gives the line end `text` is written with, its first; undefined for a text of one line. */
const lineEndOf = (text: string) => LINE_END.exec(text)?.[0];

/**
 * Writes `to`, whose lines end with `\n`, with the line ends of `was`, which it replaces in a text
 * written with `other`. In a `was` that mixes them, the lines before and after what changed keep
 * each its own.
 */
function withLineEnds(to: string, was: string, other = '\n') {
	const end = lineEndOf(was) ?? other;
	const before = was.split(LINE_END);
	const ends = was.match(new RegExp(LINE_END, 'g')) ?? [];
	const lines = plainLineEnds(to).split('\n');
	const most = Math.min(before.length, lines.length);
	let first = 0;
	while (first < most && before[first] === lines[first]) first++;
	let last = 0;
	while (last < most - first && before.at(-1 - last) === lines.at(-1 - last))
		last++;
	return lines
		.map((line, i) => {
			if (i === lines.length - 1) return line;
			const left = lines.length - i;
			if (i < first) return line + (ends[i] ?? end);
			return line + (left <= last ? ends[before.length - left] : end);
		})
		.join('');
}

/** Matches the token a list is, ordered or not. */
const LIST = new Set(['listOrdered', 'listUnordered']);

/**
 * Lists where each item of the list `source` holds starts and ends in it, nested items as part of
 * theirs; none where `source` isn't a list. An item ends where its text does: the blank lines
 * before the next item aren't its own.
 */
export function listItems(source: string): TextRange[] {
	const starts: number[] = [];
	let depth = 0;
	let first = true;
	for (const [kind, token] of markdownTokens(source)) {
		if (kind === 'exit') {
			depth--;
			continue;
		}
		if (first && !LIST.has(token.type)) return [];
		first = false;
		if (depth === 1 && token.type === 'listItemPrefix')
			starts.push(source.lastIndexOf('\n', token.start.offset - 1) + 1);
		depth++;
	}
	return starts.map((start, i) => {
		const next = starts[i + 1] ?? source.length;
		return { start, end: start + source.slice(start, next).trimEnd().length };
	});
}

/** Finds the range of element `part` of text block `block`; undefined where the layout has none (a table, the text's own HTML). */
function partRange(
	text: string,
	layout: MarkdownLayout,
	at: ProsePlace
): TextRange | undefined {
	const r = layout.blocks[at.block]?.parts?.[at.part];
	if (!r || at.item === undefined) return r;
	const item = listItems(text.slice(r.start, r.end))[at.item];
	return item && { start: r.start + item.start, end: r.start + item.end };
}

/** Names an element of a markdown file's text: its block, its place there, and an item of it when it's a list. */
export interface ProsePlace {
	block: number;
	part: number;
	item?: number;
}

/** Finds where an element of the text (or a list's item) is; undefined where the text has no such element. */
export const proseRange = (text: string, at: ProsePlace) =>
	partRange(text, markdownLayout(text), at);

/** Finds the element of the text (or the list's item) that is at `r`, or starts there where `r` is a part of it. */
export function proseAt(
	text: string,
	r: TextRange,
	item: boolean
): ProsePlace | undefined {
	for (const [block, { parts }] of markdownLayout(text).blocks.entries())
		for (const [part, p] of (parts ?? []).entries()) {
			if (r.start < p.start || r.start >= p.end) continue;
			if (!item) return p.start === r.start ? { block, part } : undefined;
			const n = listItems(text.slice(p.start, p.end)).findIndex(
				(i) => p.start + i.start === r.start
			);
			return n < 0 ? undefined : { block, part, item: n };
		}
	return undefined;
}

/**
 * Gives an element of the text (or a list's item) as written, its markdown: what a field opens on.
 * Its lines end with `\n`, as a field holds them; editProse writes them back with their own.
 * Undefined where the text has no such element.
 */
export function proseSource(text: string, at: ProsePlace): string | undefined {
	const r = partRange(text, markdownLayout(text), at);
	return r && plainLineEnds(text.slice(r.start, r.end));
}

/** Lists where each element and each table or data block is, and each list's items: a text block without elements (its own HTML) as a whole. */
function places(text: string, layout: MarkdownLayout): TextRange[] {
	return layout.blocks.flatMap((b) =>
		(b.parts ?? [b.range]).flatMap((p) => [
			p,
			...listItems(text.slice(p.start, p.end)).map((i) => ({
				start: p.start + i.start,
				end: p.start + i.end
			}))
		])
	);
}

const key = (r: TextRange) => `${r.start}:${r.end}`;

/**
 * Replaces an element of the text (or a list's item) with the markdown `to`, its line breaks at the
 * end dropped: the blank lines that part it from the next element stay as written. Empty `to`
 * removes it. `to` may hold several elements (a blank line splits a paragraph in two, a new line
 * starting `- ` adds an item). Refused where the text has no such element, or where the rest of the
 * file would read differently: a fence left open swallows what follows, a line of `---` makes the
 * paragraph above it a heading, an item that stops being one joins the list's other items to it.
 */
export function editProse(text: string, at: ProsePlace, to: string): TextEdit {
	const layout = markdownLayout(text);
	const r = partRange(text, layout, at);
	return r ? replaced(text, layout, r, to) : { refused: 'place' };
}

/**
 * Replaces `r` with `to`, its line breaks at the end dropped and the others written as in `r`, where every element, item and table
 * outside it is still where it was after: refused (`broke`) where one isn't. Also refused where
 * `still` says the new text has lost what `r` was part of.
 */
function replaced(
	text: string,
	layout: MarkdownLayout,
	r: TextRange,
	to: string,
	still: (after: MarkdownLayout) => boolean = () => true
): TextEdit {
	const by = withLineEnds(
		to.replace(/\s+$/, ''),
		text.slice(r.start, r.end),
		lineEndOf(text)
	);
	return checked(text, layout, r, by, still);
}

/**
 * Names a place to put a new element down in a markdown file: after element `part` of text block
 * `block`, after block `block` (a table, a block of data) where `part` is absent, or at the text's
 * start where `block` is.
 */
export interface ProseInsert {
	block?: number;
	part?: number;
}

/**
 * Puts the markdown `to` down as new elements at `at`, a blank line before and after it, so it
 * joins nothing around it. Nothing where `to` is blank. Refused where there is no such place, or
 * where the rest of the file would read differently, as editProse refuses.
 */
export function insertProse(
	text: string,
	at: ProseInsert,
	to: string
): TextEdit {
	const layout = markdownLayout(text);
	const { blocks } = layout;
	let offset: number | undefined;
	if (at.block === undefined)
		offset = blocks[0]?.range.start ?? text.replace(/\s+$/, '').length;
	else {
		const b = blocks[at.block];
		offset = at.part === undefined ? b?.range.end : b?.parts?.[at.part]?.end;
	}
	if (offset === undefined) return { refused: 'place' };
	const by = to.replace(/\s+$/, '').replace(/^\s*\n/, '');
	if (!by.trim()) return spliced(text, { start: offset, end: offset }, '');
	const written = withLineEnds(
		gapBefore(plainLineEnds(text.slice(0, offset)))
			+ by
			+ gapAfter(plainLineEnds(text.slice(offset))),
		'',
		lineEndOf(text)
	);
	return checked(text, layout, { start: offset, end: offset }, written);
}

/** Gives the line breaks a new element needs after `before` to stand apart: a blank line, none at the text's start. */
function gapBefore(before: string) {
	if (!before.trim() || before.endsWith('\n\n')) return '';
	return before.endsWith('\n') ? '\n' : '\n\n';
}

/** Gives the line breaks a new element needs before `after`: a blank line, one where the text ends there. */
function gapAfter(after: string) {
	if (!after) return '\n';
	// What follows keeps its own line breaks.
	if (!after.trim() || after.startsWith('\n\n')) return '';
	return after.startsWith('\n') ? '\n' : '\n\n';
}

/**
 * Replaces `r` with `by` as given, where every element, item and table outside it is still where it
 * was after: refused (`broke`) where one isn't, or where `still` says the new text lost what `r` was part of.
 */
function checked(
	text: string,
	layout: MarkdownLayout,
	r: TextRange,
	by: string,
	still: (after: MarkdownLayout) => boolean = () => true
): TextEdit {
	const edit = spliced(text, r, by);
	const next = text.slice(0, r.start) + by + text.slice(r.end);
	if (next === text) return edit;
	const shift = by.length - (r.end - r.start);
	const nextLayout = markdownLayout(next);
	const after = new Set(places(next, nextLayout).map(key));
	const kept = places(text, layout).every(
		(p) =>
			// What holds the change (the list around an item) changes with it, and what it replaces goes.
			(p.start <= r.start && p.end >= r.end)
			|| (p.start < r.end && p.end > r.start)
			|| after.has(
				key(
					p.start >= r.end ? { start: p.start + shift, end: p.end + shift } : p
				)
			)
	);
	return kept && still(nextLayout) ? edit : { refused: 'broke' };
}

/** Gives a markdown file's front matter as written, its YAML or TOML without the lines around it, each ending with `\n`; undefined where it has none. */
export function frontMatterSource(text: string): string | undefined {
	const r = markdownLayout(text).frontMatter;
	return r && plainLineEnds(text.slice(r.start, r.end));
}

/**
 * Replaces a markdown file's front matter (its YAML or TOML, the `---` or `+++` lines kept) with
 * `to`. Refused where the file has none, or where `to` doesn't read as front matter written the same
 * way: the file would show it as text.
 */
export function editFrontMatter(text: string, to: string): TextEdit {
	const layout = markdownLayout(text);
	const r = layout.frontMatter;
	if (!r) return { refused: 'place' };
	return replaced(
		text,
		layout,
		r,
		to,
		(after) => after.frontMatterFormat === layout.frontMatterFormat
	);
}

/** Matches what a task's box holds: a space when open, `x` when done. */
const TASK_VALUE = new Set([
	'taskListCheckValueChecked',
	'taskListCheckValueUnchecked'
]);

/**
 * Ticks the `n`th task's box of a list (nested lists' tasks counted in order), or clears it: its
 * `x` becomes a space, a space an `x`. Refused where the element holds no such task.
 */
export function toggleTask(text: string, at: ProsePlace, n: number): TextEdit {
	const r = partRange(text, markdownLayout(text), at);
	if (!r) return { refused: 'place' };
	const boxes = markdownTokens(text.slice(r.start, r.end)).filter(
		([kind, token]) => kind === 'enter' && TASK_VALUE.has(token.type)
	);
	const box = boxes[n]?.[1];
	if (!box) return { refused: 'place' };
	const start = r.start + box.start.offset;
	const done = box.type === 'taskListCheckValueChecked';
	return spliced(text, { start, end: start + 1 }, done ? ' ' : 'x');
}

/**
 * Names the fenced block of data that is block `block` of the text (` ```csv #sales `), which options
 * reach by its name: written over its fence's name, or after its language; an empty `name` takes the
 * name off. Refused where that block opens no fence of data, or for a name a fence can't give.
 */
export function nameBlock(text: string, block: number, name: string): TextEdit {
	const r = markdownLayout(text).blocks[block]?.range;
	if (!r) return { refused: 'place' };
	const line = text.slice(r.start, r.end).split(LINE_END, 1)[0];
	if (!fenceOpening(line)?.data) return { refused: 'place' };
	const to = fenceNamed(line, name);
	if (to === undefined) return { refused: 'place' };
	return spliced(text, { start: r.start, end: r.start + line.length }, to);
}
