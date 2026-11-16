import { micromark, parse, postprocess, preprocess } from 'micromark';
import {
	gfmAutolinkLiteral,
	gfmAutolinkLiteralHtml
} from 'micromark-extension-gfm-autolink-literal';
import {
	gfmFootnote,
	gfmFootnoteHtml,
	type HtmlOptions as FootnoteOptions
} from 'micromark-extension-gfm-footnote';
import {
	gfmStrikethrough,
	gfmStrikethroughHtml
} from 'micromark-extension-gfm-strikethrough';
import { gfmTable, gfmTableHtml } from 'micromark-extension-gfm-table';
import {
	gfmTaskListItem,
	gfmTaskListItemHtml
} from 'micromark-extension-gfm-task-list-item';
import { decodeNamedCharacterReference } from 'decode-named-character-reference';
import { decodeNumericCharacterReference } from 'micromark-util-decode-numeric-character-reference';
import { headerNames, typedRows } from './csv';
import type { TextRange } from './locate';
import { memoLong } from './memo';
import { syntaxHtml } from './highlight';
import { parseYaml } from './yaml';

/**
 * A markdown file, read for its data: the front matter's fields, and its text in order, with
 * each GFM table as rows to sort, filter and chart. The rest is CommonMark, shown as written.
 */
export class MarkdownDoc {
	constructor(
		/** The `---` YAML block a file may open with (Jekyll, Hugo, Obsidian, docs sites). */
		readonly frontMatter: unknown,
		readonly blocks: MarkdownBlock[]
	) {}
}

export type MarkdownBlock =
	| {
			kind: 'text';
			text: string;
			/** The link and footnote definitions written in the file's other text blocks. */
			definitions?: string;
	  }
	| {
			kind: 'table';
			rows: Record<string, unknown>[];
			/**
			 * Each column's cells written with markup (`**GitLens**`, a link): the text they show
			 * → the markdown to render. The rows hold the text, for sorting and filtering.
			 */
			markup: Record<string, Record<string, string>>;
	  };

export const isMarkdownName = (name: string) => /\.(md|markdown)$/i.test(name);

/** `---`, YAML, `---` (or `...`), at the very start: the front matter convention. */
const FRONT_MATTER =
	/^---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;

/** GFM as GitHub reads it: tables, strikethrough, task lists, bare links, footnotes. */
const GFM = () => [
	gfmTable(),
	gfmStrikethrough(),
	gfmTaskListItem(),
	gfmAutolinkLiteral(),
	gfmFootnote()
];

/** micromark's image, its attributes already escaped. */
const IMG = /<img src="([^"]*)" alt="([^"]*)"((?: title="[^"]*")?) \/>/g;
/** An address on another site: `https://…`, `http://…`, `//…`. */
const ON_WEB = /^(?:https?:)?\/\//i;

/**
 * Markdown as HTML. An image on the web is a link to it unless `webImages` (the reader's
 * choice): an <img> loads the moment it's on the page, telling its site who opened the file.
 */
export function markdownHtml(
	text: string,
	{
		webImages = false,
		definitions,
		idPrefix = 'user-content-',
		footnotes
	}: {
		webImages?: boolean;
		/** Definitions from elsewhere in the file, for the references in `text`. */
		definitions?: string;
		/** Starts every id the HTML has, to keep them unique on the page: footnotes link by id. */
		idPrefix?: string;
		/** The footnotes' heading and links back, in the reader's language. */
		footnotes?: Pick<FootnoteOptions, 'label' | 'backLabel'>;
	} = {}
): string {
	const html = micromark(definitions ? `${text}\n\n${definitions}` : text, {
		extensions: GFM(),
		htmlExtensions: [
			gfmTableHtml(),
			gfmStrikethroughHtml(),
			gfmTaskListItemHtml(),
			gfmAutolinkLiteralHtml(),
			gfmFootnoteHtml({ ...footnotes, clobberPrefix: idPrefix })
		]
	});
	return (
		html
			// The extension gives the footnotes' heading the same id everywhere.
			.replaceAll('"footnote-label"', `"${idPrefix}footnote-label"`)
			.replace(IMG, (img, src: string, alt: string, title: string) => {
				if (!ON_WEB.test(src)) return img;
				return webImages
					? `<img src="${src}" alt="${alt}"${title} referrerpolicy="no-referrer" loading="lazy" />`
					: `<a href="${src}" class="au-image-link">${alt || src}</a>`;
			})
			.replace(FENCED, (block, open: string, lang: string, code: string) => {
				const coloured = syntaxHtml(unescapeHtml(code), lang);
				return coloured === undefined
					? block
					: `${open}${coloured}</code></pre>`;
			})
	);
}

/** micromark's fenced block with a language: `<pre><code class="language-sql">…</code></pre>`. */
const FENCED =
	/(<pre><code class="language-([^"]+)">)([\s\S]*?)<\/code><\/pre>/g;

/** Undoes micromark's escaping, which covers `&`, `<`, `>` and `"`. */
const unescapeHtml = (s: string) =>
	s
		.replaceAll('&lt;', '<')
		.replaceAll('&gt;', '>')
		.replaceAll('&quot;', '"')
		.replaceAll('&amp;', '&');

export function parseMarkdown(text: string): MarkdownDoc {
	return read(text).doc;
}

/**
 * Where a markdown file's parts sit in its text, by the paths `MarkdownDoc` gives them: for
 * finding a value in the text (Alt+click) and the value at a place in it (a cursor).
 */
export interface MarkdownLayout {
	/** The front matter's YAML, without its `---` lines. */
	frontMatter?: TextRange;
	blocks: BlockLayout[];
}

export interface BlockLayout {
	range: TextRange;
	/**
	 * A text block's top-level elements (a paragraph, a heading, a code block, a list), in the
	 * order the rendered HTML has them as its elements.
	 */
	parts?: TextRange[];
	/** A table's body rows, and its columns' names in the order its cells are written. */
	rows?: TextRange[];
	columns?: string[];
}

/** The layout of a long text is asked for at every cursor move: worked out once a text. */
export const markdownLayout = memoLong((text: string) => read(text).layout);

function read(text: string): { doc: MarkdownDoc; layout: MarkdownLayout } {
	let frontMatter: unknown;
	let frontRange: TextRange | undefined;
	let body = text;
	const m = FRONT_MATTER.exec(text);
	if (m) {
		try {
			frontMatter = parseYaml(m[1]);
			body = text.slice(m[0].length);
			const start = text.indexOf('\n') + 1;
			frontRange = { start, end: start + m[1].length };
		} catch {
			// Not YAML after all: the text shows it as written.
		}
	}
	const parsed = blocks(body, text.length - body.length);
	return {
		doc: new MarkdownDoc(frontMatter, parsed.blocks),
		layout: { frontMatter: frontRange, blocks: parsed.layout }
	};
}

/** Top-level constructs that render as one element each; definitions and raw HTML don't. */
const ELEMENTS = new Set([
	'paragraph',
	'atxHeading',
	'setextHeading',
	'codeFenced',
	'codeIndented',
	'blockQuote',
	'listOrdered',
	'listUnordered',
	'thematicBreak',
	'table'
]);

/**
 * Markdown as a closed cell glimpses it: the text a reader sees, a line per line of it, with no
 * markers (`##`, `**`, `>`), list items as bullets, and each table as `tableCaption` of its rows.
 */
export function markdownGlimpse(
	text: string,
	tableCaption: (rows: number) => string
): string {
	const shown = shownText(text);
	let out = '';
	let table: { end: number; rows: number; inBody: boolean } | undefined;
	for (const [kind, token] of tokenize(text)) {
		const seen = shown(kind, token);
		if (kind === 'exit') {
			if (table && token.type === 'table' && token.end.offset === table.end) {
				out += tableCaption(table.rows);
				table = undefined;
			}
			continue;
		}
		if (table) {
			if (token.type === 'tableBody') table.inBody = true;
			else if (token.type === 'tableRow' && table.inBody) table.rows++;
			continue;
		}
		if (token.type === 'table')
			table = {
				end: token.end.offset,
				rows: 0,
				inBody: false
			};
		else if (token.type === 'lineEnding') out += '\n';
		else if (token.type === 'listItemPrefix') out += '• ';
		else if (token.type === 'taskListCheck')
			out += /x/i.test(text.slice(token.start.offset, token.end.offset))
				? '☑'
				: '☐';
		else if (token.type === 'codeFlowValue')
			out += text.slice(token.start.offset, token.end.offset);
		else if (seen !== undefined) out += seen;
	}
	return out.replace(/\n{2,}/g, '\n').trim();
}

/** micromark's tokens for `text`: CommonMark with GFM. */
const tokenize = (text: string) =>
	postprocess(
		parse({ extensions: GFM() })
			.document()
			.write(preprocess()(text, undefined, true))
	);

/**
 * A reader of inline text, fed every token in order (exits too): the text a token shows, or
 * undefined for markers, a link's destination and title, and what isn't inline text.
 */
function shownText(text: string) {
	/** Inside a link's `(destination "title")`, a footnote's `[^label]`. */
	let hidden = 0;
	/** A numeric reference's base, from its `#` or `#x` marker; named otherwise. */
	let base: number | undefined;
	return (
		kind: 'enter' | 'exit',
		token: { type: string; start: { offset: number }; end: { offset: number } }
	): string | undefined => {
		if (HIDDEN.has(token.type)) hidden += kind === 'enter' ? 1 : -1;
		if (kind === 'exit') return undefined;
		const value = text.slice(token.start.offset, token.end.offset);
		switch (token.type) {
			case 'characterReference':
				base = undefined;
				return undefined;
			case 'characterReferenceMarkerNumeric':
				base = 10;
				return undefined;
			case 'characterReferenceMarkerHexadecimal':
				base = 16;
				return undefined;
			case 'characterReferenceValue':
				if (hidden) return undefined;
				return base
					? decodeNumericCharacterReference(value, base)
					: decodeNamedCharacterReference(value) || `&${value};`;
			default:
				return !hidden && SHOWN.has(token.type) ? value : undefined;
		}
	};
}

/** Inline tokens whose text a reader doesn't see. */
const HIDDEN = new Set([
	'resource',
	'gfmFootnoteCall',
	'gfmFootnoteDefinitionLabel'
]);

/** A table cell: the text a reader sees, and the markdown it was written as. */
interface Cell {
	text: string;
	markdown: string;
}

/** Inline tokens that are text a reader sees; markers, a link's destination and title aren't. */
const SHOWN = new Set([
	'data',
	'codeTextData',
	'characterEscapeValue',
	'literalAutolinkHttp',
	'literalAutolinkWww',
	'literalAutolinkEmail',
	// Raw HTML shows as written: the renderer escapes it.
	'htmlTextData'
]);

/**
 * The text in order: what lies between tables as markdown, each table as rows of the text its
 * cells show, so sorting and filtering read `GitLens`, not `**GitLens**`. Only a table at the
 * start of its line is lifted out; one inside a list or a quote stays where it is.
 */
function blocks(
	text: string,
	/** Where `text` starts in the file: front matter comes before it. */
	base: number
): { blocks: MarkdownBlock[]; layout: BlockLayout[] } {
	const shown = shownText(text);
	const out: MarkdownBlock[] = [];
	const layout: BlockLayout[] = [];
	const at = (start: number, end: number) => ({
		start: base + start,
		end: base + end
	});
	let from = 0;
	let table: { start: number; end: number } | undefined;
	let head: Cell[] = [];
	let body: Cell[][] = [];
	let row: Cell[] | undefined;
	let cell: Cell | undefined;
	let inHead = false;
	/** How deep in the token tree: 0 at the top, where each construct is one element. */
	let depth = 0;
	let topType = '';
	/** The text block's top-level elements so far; the table's body rows. */
	let parts: TextRange[] = [];
	let rows: TextRange[] = [];
	/** Link and footnote definitions: a text block may refer to one in another. */
	const definitions: { start: number; end: number }[] = [];
	/** Each text block's place in `out` and in `text`. */
	const texts: { index: number; start: number; end: number }[] = [];
	for (const [kind, token] of tokenize(text)) {
		const start = token.start.offset;
		const end = token.end.offset;
		// Fed everywhere, in tables or not, so every exit has its enter.
		const seen = shown(kind, token);
		if (kind === 'exit') {
			depth--;
			continue;
		}
		// A paragraph sits in a top-level `content` (with any link definitions, which show
		// nothing): it counts as at the top.
		const top =
			depth === 0
			|| (depth === 1 && topType === 'content' && token.type === 'paragraph');
		if (depth === 0) topType = token.type;
		if (
			(depth === 0 && token.type === 'gfmFootnoteDefinition')
			|| (depth === 1 && topType === 'content' && token.type === 'definition')
		)
			definitions.push({ start, end });
		depth++;
		if (table && start >= table.end) flush();
		if (token.type === 'table') {
			const lineStart = text.lastIndexOf('\n', start - 1) + 1;
			const lifted = !table && lineStart === start;
			if (top && !lifted && !table) parts.push(at(start, end));
			if (!lifted) continue;
			table = { start, end };
			head = [];
			body = [];
			rows = [];
			continue;
		}
		if (!table) {
			if (top && ELEMENTS.has(token.type)) parts.push(at(start, end));
			continue;
		}
		const value = () => text.slice(start, end);
		switch (token.type) {
			case 'tableHead':
				inHead = true;
				break;
			case 'tableBody':
				inHead = false;
				break;
			// The `|---:|` row says how columns align, not what they hold.
			case 'tableDelimiterRow':
				row = undefined;
				cell = undefined;
				break;
			case 'tableRow':
				row = [];
				cell = undefined;
				if (inHead) head = row;
				else {
					body.push(row);
					rows.push(at(start, end));
				}
				break;
			case 'tableHeader':
			case 'tableData':
				cell = { text: '', markdown: '' };
				row?.push(cell);
				break;
			case 'tableContent':
				if (cell) cell.markdown = value().trim();
				break;
			default:
				if (cell && seen !== undefined) cell.text += seen;
		}
	}
	if (table) flush();
	textBlock(text.length);
	for (const t of texts) {
		const elsewhere = definitions
			.filter((d) => d.end <= t.start || d.start >= t.end)
			.map((d) => text.slice(d.start, d.end));
		const block = out[t.index];
		if (elsewhere.length && block.kind === 'text')
			block.definitions = elsewhere.join('\n\n');
	}
	return { blocks: out, layout };

	/** The text from the last table to `end`, if there is any. */
	function textBlock(end: number) {
		const before = text.slice(from, end);
		if (before.trim()) {
			texts.push({
				index: out.length,
				start: from,
				end
			});
			out.push({ kind: 'text', text: before });
			layout.push({ range: at(from, end), parts });
		}
		parts = [];
	}

	function flush() {
		const t = table!;
		textBlock(t.start);
		const shown = (c: Cell) => c.text.trim();
		const names = headerNames(head.map(shown));
		layout.push({
			range: at(t.start, t.end),
			rows,
			columns: names
		});
		const markup: Record<string, Record<string, string>> = {};
		for (const r of body)
			r.forEach((c, i) => {
				if (names[i] !== undefined && c.markdown && c.markdown !== shown(c))
					(markup[names[i]] ??= {})[shown(c)] = c.markdown;
			});
		out.push({
			kind: 'table',
			rows: typedRows(
				head.map(shown),
				body.map((r) => r.map(shown)),
				'|'
			),
			markup
		});
		from = t.end;
		table = undefined;
		row = undefined;
		cell = undefined;
	}
}
