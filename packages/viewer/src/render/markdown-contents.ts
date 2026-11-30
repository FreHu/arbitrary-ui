import {
	markdownHeadings,
	type MarkdownDoc,
	type MarkdownHeading
} from '@arbitrary-ui/core/infer/markdown';
import { titleIndex } from '@arbitrary-ui/core/infer/markdown-sections';
import { fold } from '@arbitrary-ui/core/infer/fold';

/** Sets how many headings past the title a document needs before it gets an outline: two read at a glance. */
const AT_LEAST = 3;
/** Sets the entry count past which the outline has a box to filter them. */
const FILTER_FROM = 10;

/** Picks the headings under the title, by their place in `markdownHeadings`: the title is listed apart, first. */
export function contentsOf(doc: MarkdownDoc): number[] {
	const headings = markdownHeadings(doc);
	const title = titleIndex(headings);
	return headings.flatMap((_, i) => (i === title ? [] : [i]));
}

export const hasContents = (doc: MarkdownDoc) =>
	contentsOf(doc).length >= AT_LEAST;

export interface ContentsLists {
	/** Holds the document's title, by its place in `headings`, or -1. */
	title: number;
	/** Holds the heading whose section is being read and which the list marks, or -1. */
	marked: number;
	/** Lists the entries shown with nothing typed in the filter box. */
	listed: number[];
	/** Lists the entries the filter box searches. */
	searched: number[];
	/** Tells whether the list has a filter box. */
	filterable: boolean;
}

/**
 * Picks the entries an outline lists: the title, then the top level under it, and the level below it
 * only inside the section being read (`reading`, the place of the last heading above the reader's line).
 * A long outline has a filter box searching every heading; a short one only what it lists.
 */
export function contentsLists(
	headings: MarkdownHeading[],
	all: number[],
	reading: number
): ContentsLists {
	const top = Math.min(...all.map((i) => headings[i].level));
	const candidates = all.filter((i) => headings[i].level <= top + 1);
	const title = titleIndex(headings);
	const withTitle = (entries: number[]) =>
		title >= 0 ? [title, ...entries] : entries;

	// Each heading's section at the top level: the nearest top-level heading up to it.
	const topOf: number[] = [];
	let last = -1;
	const inContents = new Set(all);
	headings.forEach((h, i) => {
		if (inContents.has(i) && h.level === top) last = i;
		topOf.push(last);
	});

	// The listed entry for the place being read: itself, or the heading it sits under; the title
	// while its text is read.
	const shownEntries = new Set(withTitle(candidates));
	let marked = -1;
	for (let i = reading; i >= 0; i--)
		if (shownEntries.has(i)) {
			marked = i;
			break;
		}

	const filterable = candidates.length >= FILTER_FROM;
	return {
		title,
		marked,
		listed: withTitle(
			candidates.filter(
				(i) =>
					headings[i].level === top
					|| (marked >= 0 && marked !== title && topOf[i] === topOf[marked])
			)
		),
		searched: withTitle(filterable ? all : candidates),
		filterable
	};
}

/**
 * Picks the headings a list shows for what is typed in its filter box: those out of `all` whose
 * text holds the query, case and accents aside; with nothing typed, `listed`.
 */
export function headingRows(
	headings: MarkdownHeading[],
	listed: number[],
	all: number[],
	query: string
): number[] {
	const folded = fold(query.trim());
	return folded
		? all.filter((i) => fold(headings[i].text).includes(folded))
		: listed;
}

/** Finds the level the list indents from: the shallowest of its entries, the title apart. */
export function topLevel(
	headings: MarkdownHeading[],
	all: number[],
	title: number
): number {
	return Math.min(
		...all.filter((i) => i !== title).map((i) => headings[i].level)
	);
}
