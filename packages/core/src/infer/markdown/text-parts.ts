// Splits a markdown text into its top-level parts, by the tokens it was read into: what the page draws an element for,
// blocks of HTML whole from their opening tag to its end, and what the page draws nothing for (comments, definitions
// of links, footnotes where they are written). Knows nothing of a page or of editing.
//
// A mark in the HTML says where each part starts, so an element on the page is told by where it comes from: HTML makes
// any number of elements, and counting them would name a neighbor.
import type { Event, HtmlExtension } from 'micromark-util-types';
import { writtenTags } from './written-tags';

/** Names what a hidden part starts with. */
export type HiddenKind = 'comment' | 'definition' | 'footnote' | 'other';

export interface TextPart {
	/** Names micromark's construct (`paragraph`, `codeFenced`), or `html` for a block of HTML with all that is in it. */
	type: string;
	/** Says what it is where the page draws nothing for it; several such in a row are one part. */
	hidden?: HiddenKind;
	/** Says that its HTML never closes: where it ends on the page isn't known, so it goes on to the text's end. */
	open?: true;
	/** Holds where it is in the text, end exclusive. */
	start: number;
	end: number;
	/** Holds the place of the event it starts with. */
	event: number;
}

/** Matches HTML that is comments and nothing else. */
const COMMENTS = /^\s*(?:<!--[^]*?-->\s*)+$/;

const HIDDEN: Record<string, HiddenKind | undefined> = {
	htmlFlow: 'comment',
	definition: 'definition',
	gfmFootnoteDefinition: 'footnote'
};

/** Matches a definition of no link, which is how markdown writes a comment: `[//]: # (note)`. */
const COMMENT_LINK = /^\s*\[[^\]]*\]:\s*<?#>?\s*["'(]/;

/** Names what a part the page draws nothing for is. */
const hiddenKind = (p: TextPart, text: string): HiddenKind =>
	COMMENT_LINK.test(text.slice(p.start, p.end))
		? 'comment'
		: (HIDDEN[p.type] ?? 'other');

/** Matches elements that have no closing tag. */
const VOID =
	/^(?:area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;

/** Holds a tag of a block of HTML. */
interface Tag {
	name: string;
	closes: boolean;
}

// A `<` ends the look for a tag's end: from each of many tags left open, it would run through all the rest.

/** Lists the tags of a block of HTML that open or close an element, in order. */
function tagsOf(source: string): Tag[] {
	const html = source
		.replace(/<!--[^]*?(?:-->|$)/g, '')
		.replace(/(<(script|style|textarea)\b[^<>]*>)[^]*?(<\/\2\s*>|$)/gi, '$1$3');
	const written = writtenTags(html);
	return [
		...html.matchAll(
			/<(\/?)([a-z][\w-]*)\b(?:"[^"]*"|'[^']*'|[^<>"'])*?(\/?)>/gi
		)
	].flatMap((m) => {
		const name = m[2].toLowerCase();
		return m[3] || VOID.test(name) || written(m.index)
			? []
			: [{ name, closes: !!m[1] }];
	});
}

/** Gives the text of a block of HTML without its tags and comments, for a search. */
export function textOfHtml(source: string): string {
	const html = source.replace(/<!--[^]*?(?:-->|$)/g, ' ');
	const written = writtenTags(html);
	return html.replace(
		/<\/?[a-z](?:"[^"]*"|'[^']*'|[^<>"'])*>/gi,
		(tag, at: number) => (written(at) ? tag : ' ')
	);
}

/** Opens and closes elements in `stack`: a closing tag takes along what was left open in its element. */
function follow(stack: string[], tags: readonly Tag[]) {
	for (const { name, closes } of tags) {
		if (!closes) stack.push(name);
		else if (stack.includes(name)) stack.length = stack.lastIndexOf(name);
	}
}

/** Lists the top-level constructs of a text: a paragraph and a definition are each one, though they share a `content`. */
function constructs(events: readonly Event[], text: string) {
	/** `inline` holds the HTML in a paragraph's lines: `<br></details>` is one, and closes what is open around it. */
	const out: (TextPart & { inline: string })[] = [];
	let depth = 0;
	let inContent = false;
	for (const [event, [kind, token]] of events.entries()) {
		if (kind === 'exit') {
			depth--;
			continue;
		}
		const top = depth === 0 || (depth === 1 && inContent);
		if (depth === 0) inContent = token.type === 'content';
		depth++;
		if (token.type === 'htmlText' && out.length)
			out.at(-1)!.inline += text.slice(token.start.offset, token.end.offset);
		if (!top || token.type === 'content') continue;
		const start = token.start.offset;
		const end = token.end.offset;
		if (text.slice(start, end).trim())
			out.push({ type: token.type, start, end, event, inline: '' });
	}
	return out;
}

/**
 * Splits `text` into its parts, in order. `draws` tells whether a construct shows something, by its type: what doesn't
 * is hidden, HTML only where it is comments alone. A block of HTML runs on to the block that closes its last element,
 * the markdown between them a part of it. A `<p>` that nothing closes ends by itself, as in a browser.
 */
export function textParts(
	events: readonly Event[],
	text: string,
	draws: (type: string) => boolean
): TextPart[] {
	const all = constructs(events, text);
	/** Ends a part before the blank lines after it. */
	const trimmed = ({ type, start, end, event }: TextPart): TextPart => ({
		type,
		start,
		end: start + text.slice(start, end).trimEnd().length,
		event
	});
	const isHtml = (p: TextPart) =>
		p.type === 'htmlFlow' && !COMMENTS.test(text.slice(p.start, p.end));
	const tags = all.map((p) =>
		tagsOf(isHtml(p) ? text.slice(p.start, p.end) : p.inline)
	);
	/** Holds the last block that closes an element, by its name. */
	const closedLast = new Map<string, number>();
	for (const [i, ts] of tags.entries())
		for (const t of ts) if (t.closes) closedLast.set(t.name, i);
	/** Finds the last block of the HTML that starts with block `i`; undefined where it stays open. */
	const endOfHtml = (i: number): number | undefined => {
		const stack: string[] = [];
		for (let j = i; j < all.length; j++) {
			follow(stack, tags[j]);
			if (!stack.length) return j;
			if (stack.some((name) => (closedLast.get(name) ?? -1) <= j))
				return stack.every((name) => name === 'p') ? j : undefined;
		}
		return undefined;
	};
	const out: TextPart[] = [];
	for (let i = 0; i < all.length; i++) {
		const p = all[i];
		if (isHtml(p)) {
			const last = endOfHtml(i);
			out.push({
				...trimmed({
					...p,
					end: (last === undefined ? all.at(-1)! : all[last]).end
				}),
				type: 'html',
				...(last === undefined && { open: true })
			});
			i = last ?? all.length;
			continue;
		}
		const before = out.at(-1);
		if (draws(p.type))
			out.push({ type: p.type, start: p.start, end: p.end, event: p.event });
		else if (before?.hidden) before.end = trimmed(p).end;
		else out.push({ ...trimmed(p), hidden: hiddenKind(p, text) });
	}
	return out;
}

const PLACE = 'partPlace';

declare module 'micromark-util-types' {
	interface TokenTypeMap {
		partPlace: 'partPlace';
	}
	interface Token {
		/** Holds what the mark says (withPlaces). */
		_place?: Place;
	}
}

/** Holds what a mark says, and whether it stands between two blocks or in a line of text. */
export interface Place {
	name: string;
	block: boolean;
}

/** Puts tokens before the events `places` names, for `placeHtml` to write as marks. */
export function withPlaces(
	events: readonly Event[],
	places: ReadonlyMap<number, readonly Place[]>
): Event[] {
	return events.flatMap((e, i): Event[] => [
		...(places.get(i) ?? []).flatMap((_place): Event[] => {
			const { start } = e[1];
			const token = { type: PLACE, start, end: start, _place } as const;
			return [
				['enter', token, e[2]],
				['exit', token, e[2]]
			];
		}),
		e
	]);
}

/** Names the comment that stands in the finished HTML before a part: no element, so nothing else sees it. */
export const PLACE_COMMENT = 'au-part:';

/** Marks a place while the HTML is made: private-use characters, which a sanitizer keeps as the text they are. */
const [OPEN, CLOSE] = [0xe001, 0xe002].map((c) => String.fromCharCode(c));
/** Matches a mark, with the tags a browser put around its text where one before it was left open. */
const MARKS = new RegExp(
	`<div>(?:<[^>]+>)*${OPEN}(\\w+)${CLOSE}(?:</[^>]+>)*</div>|${OPEN}(\\w+)${CLOSE}`,
	'g'
);

/** Writes the marks into the HTML as it is made: between blocks in a `<div>`, which ends a `<p>` left open. */
export const placeHtml: HtmlExtension = {
	exit: {
		[PLACE](token) {
			const { name, block } = token._place!;
			const mark = `${OPEN}${name}${CLOSE}`;
			this.raw(block ? `<div>${mark}</div>` : mark);
		}
	}
};

/** Turns the marks into comments, once the HTML has been sanitized. */
export const placesAsComments = (html: string) =>
	html.replace(
		MARKS,
		(_, block: string, line: string) =>
			`<!--${PLACE_COMMENT}${block ?? line}-->`
	);
