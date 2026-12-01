import {
	markdownHeadings,
	type MarkdownDoc,
	type MarkdownHeading
} from '@arbitrary-ui/core/infer/markdown';
import { titleIndex } from '@arbitrary-ui/core/infer/markdown/markdown-sections';
import { fold } from '@arbitrary-ui/core/infer/fold';

/** Sets how many headings past the title a document needs before it gets an outline: two read at a glance. */
const AT_LEAST = 3;
/** Sets the entry count past which the outline has a box to filter them. */
const FILTER_FROM = 10;

/** Picks the headings under the title, by their place in `headings`: the title is listed apart, first. */
export function contentsOf(headings: MarkdownHeading[]): number[] {
	const title = titleIndex(headings);
	return headings.flatMap((_, i) => (i === title ? [] : [i]));
}

export const hasContents = (headings: MarkdownHeading[]) =>
	contentsOf(headings).length >= AT_LEAST;

/** Holds a heading of the document or of a markdown file it embeds, at its level as shown. */
export interface PlacedHeading extends MarkdownHeading {
	/** Holds the block of the embed that shows it; none for the document's own. */
	embed?: number;
}

/** Finds the level of the last heading above the document's block `block`, or 0 above the first. */
export function levelAbove(doc: MarkdownDoc, block: number): number {
	return markdownHeadings(doc).findLast((h) => h.block < block)?.level ?? 0;
}

/**
 * Finds how many levels an embedded file's headings move down so they sit under `above`, the level
 * of the heading over the embed: its shallowest one a level deeper. Never up.
 */
export function embedShift(above: number, embedded: MarkdownDoc): number {
	const levels = markdownHeadings(embedded).map((h) => h.level);
	return levels.length ? Math.max(0, above + 1 - Math.min(...levels)) : 0;
}

/**
 * Lists the document's headings with those of the markdown files it embeds (`embedded`, by the
 * embed's block) in their places, each at the level it shows at.
 */
export function placedHeadings(
	doc: MarkdownDoc,
	embedded: ReadonlyMap<number, MarkdownDoc>
): PlacedHeading[] {
	const own = markdownHeadings(doc);
	const embeds = [...embedded].sort(([a], [b]) => a - b);
	const placed: PlacedHeading[] = [];
	let next = 0;
	const addEmbedsBefore = (block: number) => {
		for (; next < embeds.length && embeds[next][0] < block; next++) {
			const [at, file] = embeds[next];
			const shift = embedShift(levelAbove(doc, at), file);
			for (const h of markdownHeadings(file))
				placed.push({ ...h, level: Math.min(6, h.level + shift), embed: at });
		}
	};
	for (const h of own) {
		addEmbedsBefore(h.block);
		placed.push(h);
	}
	addEmbedsBefore(Infinity);
	return placed;
}

/** Holds an entry of a table of contents: a heading, by its place, and the headings under it. */
export interface ContentsNode {
	i: number;
	under: ContentsNode[];
}

/**
 * Nests the headings under the title as a table of contents lists them: each under the last one
 * above it at a shallower level.
 */
export function contentsTree(headings: MarkdownHeading[]): ContentsNode[] {
	const top: ContentsNode[] = [];
	const open: { level: number; node: ContentsNode }[] = [];
	for (const i of contentsOf(headings)) {
		const node = { i, under: [] };
		const level = headings[i].level;
		while (open.length && open[open.length - 1].level >= level) open.pop();
		(open.length ? open[open.length - 1].node.under : top).push(node);
		open.push({ level, node });
	}
	return top;
}

/**
 * Finds the element the heading at `i` renders as, by its place among its block's elements, in
 * `root` (the document's rendered file) or the file its embed shows (`rootOf`).
 */
export function headingElement(
	headings: PlacedHeading[],
	i: number,
	root: HTMLElement,
	rootOf: (embed: number) => HTMLElement | undefined
): HTMLElement | undefined {
	const h = headings[i];
	const file = h.embed === undefined ? root : rootOf(h.embed);
	// The file's own blocks: an embedded file's sit inside one of the document's.
	const box = file?.querySelector(
		`:scope > .body > [data-block="${h.block}"] .au-markdown`
	);
	if (!box) return undefined;
	const parts = [...box.children].filter(
		(el) => !el.matches('section[data-footnotes]')
	);
	const el = parts[h.part];
	if (el?.matches('h1,h2,h3,h4,h5,h6')) return el as HTMLElement;
	// The text's own HTML numbers the elements differently: the block's nth heading.
	const nth = headings.filter(
		(o, j) => j < i && o.embed === h.embed && o.block === h.block
	).length;
	return parts.filter((p) => p.matches('h1,h2,h3,h4,h5,h6'))[nth] as
		HTMLElement | undefined;
}

/** Tells whether a markdown file opens with a heading, which can stand for it where it's embedded. */
export function opensWithHeading(doc: MarkdownDoc): boolean {
	const first = markdownHeadings(doc)[0];
	return first?.block === 0 && first.part === 0;
}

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
