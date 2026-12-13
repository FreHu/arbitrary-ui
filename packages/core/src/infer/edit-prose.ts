// Changes the prose of a markdown file as written: one of a text block's top-level elements (a
// paragraph, a heading, a list, a quote, a code block) replaced by new markdown. As edit.ts changes
// one value: only that element's characters change, and the text is read again to prove that every
// other element and table is still where it was.
import type { TextRange } from './locate';
import { spliced, type TextEdit } from './edit';
import { markdownLayout, type MarkdownLayout } from './markdown';

/** Finds the range of element `part` of text block `block`; undefined where the layout has none (a table, the text's own HTML). */
function partRange(
	layout: MarkdownLayout,
	block: number,
	part: number
): TextRange | undefined {
	return layout.blocks[block]?.parts?.[part];
}

/**
 * Gives element `part` of text block `block` as written, its markdown: what a field opens on. Undefined
 * where the text has no such element.
 */
export function proseSource(
	text: string,
	block: number,
	part: number
): string | undefined {
	const r = partRange(markdownLayout(text), block, part);
	return r && text.slice(r.start, r.end);
}

/** Lists where each element and each table or data block is: a text block without elements (its own HTML) as a whole. */
function places(layout: MarkdownLayout): TextRange[] {
	return layout.blocks.flatMap((b) => b.parts ?? [b.range]);
}

const key = (r: TextRange) => `${r.start}:${r.end}`;

/**
 * Replaces element `part` of text block `block` with the markdown `to`, its line breaks at the end
 * dropped: the blank lines that part it from the next element stay as written. Empty `to` removes
 * the element. `to` may hold several elements (a blank line splits a paragraph in two). Refused
 * where the text has no such element, or where the rest of the file would read differently: a fence
 * left open swallows what follows, a line of `---` makes the paragraph above it a heading.
 */
export function editProse(
	text: string,
	block: number,
	part: number,
	to: string
): TextEdit {
	const layout = markdownLayout(text);
	const r = partRange(layout, block, part);
	if (!r) return { refused: 'place' };
	const by = to.replace(/\s+$/, '');
	const edit = spliced(text, r, by);
	const next = text.slice(0, r.start) + by + text.slice(r.end);
	if (next === text) return edit;
	const shift = by.length - (r.end - r.start);
	const after = new Set(places(markdownLayout(next)).map(key));
	const kept = places(layout).every(
		(p) =>
			(p.start === r.start && p.end === r.end)
			|| after.has(
				key(
					p.start >= r.end ? { start: p.start + shift, end: p.end + shift } : p
				)
			)
	);
	return kept ? edit : { refused: 'broke' };
}
