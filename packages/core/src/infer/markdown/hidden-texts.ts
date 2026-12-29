// Finds the texts of a markdown file that a person could read and doesn't see on its page: comments wherever they are,
// footnotes and links' definitions nothing refers to, titles that show only under the pointer, the words after a code
// block's language, HTML that is left out with its text. Knows nothing of a page or of editing.
import type { Event } from 'micromark-util-types';
import { textParts } from './text-parts';
import { writtenTags } from './written-tags';

/** Names what a hidden text is. */
export type HiddenTextKind =
	| 'comment'
	| 'footnote'
	| 'definition'
	| 'title'
	| 'fence'
	| 'cell'
	| 'html';

export interface HiddenText {
	kind: HiddenTextKind;
	/** Holds it as it would show: a comment and a definition as written, a title's words alone. */
	text: string;
	/** Holds the hidden part it stands in, by its place among the text's (textParts); none for one inside what shows. */
	part?: number;
	/** Holds the place of the event it stands before. */
	event: number;
	/** Says it stands between two blocks, not in a line of text. */
	block?: boolean;
}

// What is never closed runs to the end, as a browser reads it, and so is looked through once.
const COMMENT = /<!--([^]*?)(?:-->|$)/g;
/** Matches what else HTML lets a page say to programs alone: `<?…?>`, `<!…>`, `<![CDATA[…]]>`. */
const DECLARED =
	/<\?([^]*?)(?:\?>|$)|<!\[CDATA\[([^]*?)(?:\]\]>|$)|<!([a-z][^>]*)(?:>|$)/gi;
/** Matches the elements whose text a page leaves out with them (safe-html.ts, by DOMPurify's own list). */
const LEFT_OUT_NAMES =
	'script|style|template|iframe|noscript|noembed|noframes|svg|math|object|video|audio|title|xmp';
const LEFT_OUT = new RegExp(
	`<(${LEFT_OUT_NAMES})\\b[^<>]*>([^]*?)(?:</\\1\\s*>|$)`,
	'gi'
);
/** Matches a tag of one in a line of text, where what is between its tags is read as text. */
const LEFT_OUT_TAG = new RegExp(`^<(/?)(${LEFT_OUT_NAMES})\\b[^>]*?(/?)>`, 'i');
/** Matches an attribute with its value. */
const ATTRIBUTE = /\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
/** Matches the attributes whose words are for the browser: addresses, looks, shapes. `alt` shows where its image doesn't. */
const NO_TEXT =
	/^(?:style|class|id|name|href|src|srcset|sizes|media|rel|type|d|points|viewbox|transform|alt|xmlns.*|on\w+|content|allow|width|height|align)$/i;

/** Tells whether a text has words: a comment of dashes hides nothing. */
const says = (s: string) => /[\p{L}\p{N}]/u.test(s);

/** Lists what a piece of HTML hides. */
function inHtml(source: string): Pick<HiddenText, 'kind' | 'text'>[] {
	const out: Pick<HiddenText, 'kind' | 'text'>[] = [];
	const html = source
		.replace(COMMENT, (whole, inside: string) => {
			if (says(inside)) out.push({ kind: 'comment', text: whole });
			return ' ';
		})
		.replace(DECLARED, (whole) => {
			if (says(whole) && !/^<!doctype html>$/i.test(whole))
				out.push({ kind: 'html', text: whole });
			return ' ';
		});
	const shown = html.replace(LEFT_OUT, (whole, _, inside: string) => {
		if (says(inside.replace(/<[^>]*>/g, ' ')))
			out.push({ kind: 'html', text: whole });
		return ' ';
	});
	const written = writtenTags(shown);
	for (const tag of shown.matchAll(/<[a-z](?:"[^"]*"|'[^']*'|[^<>"'])*>/gi)) {
		if (written(tag.index)) continue;
		for (const [, name, a, b] of tag[0].matchAll(ATTRIBUTE)) {
			const value = a ?? b ?? '';
			if (NO_TEXT.test(name) || !says(value)) continue;
			// `open="true"` is no text: one word is a setting, but for a title's.
			if (name.toLowerCase() === 'title' || /\S\s+\S/.test(value))
				out.push({ kind: 'title', text: value });
		}
	}
	return out;
}

/** Writes a label as references find it. */
const labelOf = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Lists the hidden texts of `text`, in order. `draws` as textParts takes it; `cells` is the markdown of tables lifted
 * out of the text, which may refer to its definitions.
 */
export function hiddenTexts(
	events: readonly Event[],
	text: string,
	draws: (type: string) => boolean,
	cells = ''
): HiddenText[] {
	const slice = (t: { start: { offset: number }; end: { offset: number } }) =>
		text.slice(t.start.offset, t.end.offset);
	const parts = textParts(events, text, draws).filter((p) => p.hidden);
	let next = 0;
	/** Finds the hidden part at a place of the text, asked in the text's order. */
	const partAt = (offset: number) => {
		while (next < parts.length && parts[next].end <= offset) next++;
		return next < parts.length && parts[next].start <= offset
			? next
			: undefined;
	};
	/** Holds the labels something refers to: links' and images', footnotes' with their `^`. */
	const used = new Set<string>(
		[...cells.matchAll(/\[([^\][]+)\]/g)].map((m) => labelOf(m[1]))
	);
	const links: { label: string; resource: boolean }[] = [];
	/** Holds the event after each image. */
	const ends = new Map<Event[1], number>();
	for (const [i, [kind, token]] of events.entries()) {
		const { type } = token;
		if (kind === 'enter') {
			if (type === 'link' || type === 'image')
				links.push({ label: '', resource: false });
			else if (type === 'gfmFootnoteCallString')
				used.add(`^${labelOf(slice(token))}`);
			const link = links.at(-1);
			if (!link) continue;
			if (type === 'labelText' && !link.label) link.label = slice(token);
			else if (type === 'referenceString') link.label = slice(token);
			else if (type === 'resource') link.resource = true;
		} else if (type === 'link' || type === 'image') {
			const link = links.pop()!;
			ends.set(token, i + 1);
			if (!link.resource) used.add(labelOf(link.label));
		}
	}
	const out: HiddenText[] = [];
	const add = (
		kind: HiddenTextKind,
		written: string,
		at: number,
		event: number,
		block = false
	) => {
		const part = partAt(at);
		out.push({
			kind,
			text: written.trim(),
			event,
			...(part === undefined ? block && { block } : { part })
		});
	};
	/** Holds the titles read inside a link or an image, which stand after it. */
	const titles: string[][] = [];
	/** Holds where the image ends that the events are in: its label is an attribute, no place for a mark. */
	let imageEnd = 0;
	let label = '';
	/** Holds the element open in a line of text that is left out with what is in it. */
	let leftOut: { name: string; at: number; event: number } | undefined;
	const leave = (end: number) => {
		const { at, event } = leftOut!;
		leftOut = undefined;
		const written = text.slice(at, end);
		if (says(written.replace(/<[^>]*>/g, ' '))) add('html', written, at, event);
	};
	let definition = 0;
	/** Holds the labels defined so far: of two alike the first is the one. */
	const defined = new Set<string>();
	/** Tells whether what `name` names here is what the references to it find. */
	const refersHere = (name: string) => {
		const first = !defined.has(name);
		defined.add(name);
		return first && used.has(name);
	};
	for (const [i, [kind, token]] of events.entries()) {
		const at = token.start.offset;
		if (kind === 'exit') {
			if (token.type === 'link' || token.type === 'image')
				for (const title of titles.pop() ?? []) add('title', title, at, i + 1);
			continue;
		}
		if (token.type === 'image' && i >= imageEnd)
			imageEnd = ends.get(token) ?? i;
		switch (token.type) {
			case 'link':
			case 'image':
				titles.push([]);
				break;
			case 'resourceTitleString':
				if (says(slice(token))) titles.at(-1)?.push(slice(token));
				break;
			case 'definition':
				definition = i;
				label = '';
				if (/^\s*\[[^\]]*\]:\s*<?#>?\s*["'(]/.test(slice(token)))
					add('comment', slice(token), at, i, true);
				break;
			case 'definitionLabelString':
				label = labelOf(slice(token));
				break;
			case 'definitionDestinationString':
				// The comment made of a link was listed above.
				if (slice(token) === '#') label = '';
				else if (!refersHere(label)) {
					add('definition', slice(events[definition][1]), at, definition, true);
					label = '';
				}
				break;
			case 'definitionTitleString':
				if (label && says(slice(token)))
					add('title', slice(token), at, definition, true);
				break;
			case 'gfmFootnoteDefinition': {
				const m = /^\s*\[\^([^\]]+)\]:/.exec(slice(token));
				if (m && !refersHere(`^${labelOf(m[1])}`))
					add('footnote', slice(token), at, i, true);
				break;
			}
			case 'codeFencedFenceMeta': {
				// Its name, `#sales`, shows where the block is data.
				const meta = slice(token).replace(/(?:^|\s)#[\p{L}\p{N}_-]+/gu, '');
				if (says(meta)) add('fence', meta, at, fenceOf(events, i), true);
				break;
			}
			case 'htmlText': {
				const tag = LEFT_OUT_TAG.exec(slice(token));
				const name = tag?.[2].toLowerCase();
				if (leftOut && tag?.[1] && name === leftOut.name)
					leave(token.end.offset);
				else if (!leftOut && name && !tag![1] && !tag![3])
					leftOut = { name, at, event: Math.max(i, imageEnd) };
			}
			// falls through
			case 'htmlFlow':
				for (const found of inHtml(slice(token)))
					add(
						found.kind,
						found.text,
						at,
						Math.max(i, imageEnd),
						token.type === 'htmlFlow'
					);
				break;
		}
	}
	if (leftOut) leave(text.length);
	return out.sort((a, b) => a.event - b.event);
}

/** Finds the event the code block begins with that event `i` is in. */
function fenceOf(events: readonly Event[], i: number) {
	while (
		i > 0
		&& !(events[i][0] === 'enter' && events[i][1].type === 'codeFenced')
	)
		i--;
	return i;
}
