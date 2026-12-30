// Finds the changes made to a file but not saved, one per value, and whether they still fit the file as it is now.
import { delimitedLayout } from '@arbitrary-ui/core/infer/formats/csv';
import { rangeAfter } from '@arbitrary-ui/core/infer/text-shift';
import { diffLines } from 'diff/lib/diff/line.js';
import type { Edit } from './protocol';

/** Matches what a changed word ends at, for a change to show `planned` to `done`, not `planne` to `one`. */
const EDGE = /[\s",:[\]{}|;]/;
/** Caps the lines that differ before a file counts as changed whole, such as one sorted anew. */
const MAX_DIFFERENT = 5000;

/** Finds the one range two texts differ in, widened to whole words. */
function changed(was: string, now: string, at: number, line: number): Edit {
	const shorter = Math.min(was.length, now.length);
	let start = 0;
	while (start < shorter && was[start] === now[start]) start++;
	let tail = 0;
	while (tail < shorter - start && was.at(-1 - tail) === now.at(-1 - tail))
		tail++;
	while (start > 0 && !EDGE.test(was[start - 1])) start--;
	while (tail > 0 && !EDGE.test(was.at(-tail)!)) tail--;
	const blank = (s: string) => !s.slice(start, s.length - tail).trim();
	// A blank turned to a mark says nothing alone: a ticked box is `[ ]` to `[x]`.
	if (was.length === now.length && blank(was) !== blank(now)) {
		start = Math.max(0, start - 1);
		tail = Math.max(0, tail - 1);
	}
	return {
		line,
		was: was.slice(start, was.length - tail),
		now: now.slice(start, now.length - tail),
		start: at + start,
		end: at + was.length - tail
	};
}

/** Lists the values of a line, each by where it starts. */
export type ValuesOf = (line: string) => { start: number; text: string }[];

const matching =
	(values: RegExp): ValuesOf =>
	(line) =>
		[...line.matchAll(values)].map((m) => ({ start: m.index, text: m[0] }));

/** Lists a CSV row's fields, a quoted one whole. */
const fieldsBy =
	(delimiter: string): ValuesOf =>
	(line) => {
		const out: ReturnType<ValuesOf> = [];
		let start = 0;
		let quoted = false;
		for (let i = 0; i <= line.length; i++) {
			if (line[i] === '"') quoted = !quoted;
			if (i < line.length && (quoted || line[i] !== delimiter)) continue;
			out.push({ start, text: line.slice(start, i) });
			start = i + 1;
		}
		return out;
	};

const CELLS = matching(/(?:[^|\\]|\\.)+/g);
const JSON_VALUES = matching(/"(?:[^"\\]|\\.)*"|[^\s",:[\]{}]+/g);

/** Tells how to find the values of a line in the file `name`, which holds `text`. */
export function valuesIn(name: string, text: string): ValuesOf {
	if (/\.(csv|tsv)$/i.test(name))
		return fieldsBy(delimitedLayout(text, { rows: 1 }).delimiter);
	if (!/\.(md|markdown)$/i.test(name)) return JSON_VALUES;
	// A line of markdown that is no table's row is one value.
	return (line) =>
		/^\s*\|/.test(line) ? CELLS(line) : [{ start: 0, text: line }];
}

/** Lists the changes that make line `now` of `was`: one per value, or one for the line where values came or went. */
function changesInLine(
	was: string,
	now: string,
	at: number,
	line: number,
	values: ValuesOf
): Edit[] {
	const [before, after] = [values(was), values(now)];
	const whole = [changed(was, now, at, line)];
	if (before.length !== after.length) return whole;
	const edits = before.flatMap(({ start, text }, i) =>
		text === after[i].text ? [] : [changed(text, after[i].text, start, line)]
	);
	return applied(was, edits) === now
		? edits.map((e) => ({ ...e, start: at + e.start, end: at + e.end }))
		: whole;
}

const breaksIn = (text: string) => text.split('\n').length - 1;

/**
 * Lists what turns `from` into `to`, in the order of their places: a change per value, or one for lines together
 * where some were added or taken out.
 */
export function editsBetween(
	from: string,
	to: string,
	values: ValuesOf
): Edit[] {
	if (from === to) return [];
	const parts = diffLines(from, to, { maxEditLength: MAX_DIFFERENT }) ?? [
		{ value: from, removed: true, added: false },
		{ value: to, removed: false, added: true }
	];
	const edits: Edit[] = [];
	let at = 0;
	let line = 1;
	let was = '';
	let now = '';
	/** Lists the changes of the lines met since the last that stayed. */
	const close = () => {
		const [before, after] = [was.split('\n'), now.split('\n')];
		if (before.length === after.length) {
			let start = at;
			for (const [i, text] of before.entries()) {
				if (text !== after[i])
					edits.push(...changesInLine(text, after[i], start, line + i, values));
				start += text.length + 1;
			}
		} else {
			const e = changed(was, now, at, line);
			edits.push({ ...e, line: line + breaksIn(from.slice(at, e.start)) });
		}
		at += was.length;
		line += breaksIn(was);
		was = now = '';
	};
	for (const p of parts) {
		if (p.removed) was += p.value;
		else if (p.added) now += p.value;
		else {
			if (was || now) close();
			at += p.value.length;
			line += breaksIn(p.value);
		}
	}
	if (was || now) close();
	return edits;
}

/** Makes `edits`, in the order of their places, in `text`. */
export const applied = (text: string, edits: readonly Edit[]) =>
	edits.reduceRight(
		(t, e) => t.slice(0, e.start) + e.now + t.slice(e.end),
		text
	);

/** Finds where each of `edits` to `from` goes in `to`; or the first whose place changed too. */
export function moved(
	edits: readonly Edit[],
	from: string,
	to: string,
	values: ValuesOf
): { edits: Edit[] } | { clash: Edit } {
	const theirs = editsBetween(from, to, values);
	/** Moves a place by what changed on the lines before it; undefined where its own lines changed. */
	const byLines = ({ start, end }: Edit) => {
		const first = from.lastIndexOf('\n', start - 1) + 1;
		const last = from.indexOf('\n', end);
		let by = 0;
		for (const t of theirs) {
			const before = t.end < first || (t.end === first && t.now.endsWith('\n'));
			if (before) by += t.now.length - t.was.length;
			else if (last < 0 || t.start <= last) return undefined;
		}
		return { start: start + by, end: end + by };
	};
	const out: Edit[] = [];
	for (const e of edits) {
		const at = rangeAfter(e, from, to) ?? byLines(e);
		if (!at || to.slice(at.start, at.end) !== e.was) return { clash: e };
		out.push({ ...e, ...at, line: breaksIn(to.slice(0, at.start)) + 1 });
	}
	return { edits: out };
}
