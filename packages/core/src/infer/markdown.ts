import { micromark, parse, postprocess, preprocess } from 'micromark';
import { gfmTable, gfmTableHtml } from 'micromark-extension-gfm-table';
import { decodeNamedCharacterReference } from 'decode-named-character-reference';
import { decodeNumericCharacterReference } from 'micromark-util-decode-numeric-character-reference';
import { headerNames, typedRows } from './csv';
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
	| { kind: 'text'; text: string }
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

/** CommonMark and GFM tables as HTML: raw HTML in the text escaped, unsafe links dropped. */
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
	{ webImages = false }: { webImages?: boolean } = {}
): string {
	const html = micromark(text, {
		extensions: [gfmTable()],
		htmlExtensions: [gfmTableHtml()]
	});
	return html
		.replace(IMG, (img, src: string, alt: string, title: string) => {
			if (!ON_WEB.test(src)) return img;
			return webImages
				? `<img src="${src}" alt="${alt}"${title} referrerpolicy="no-referrer" loading="lazy" />`
				: `<a href="${src}" class="au-image-link">${alt || src}</a>`;
		})
		.replace(FENCED, (block, open: string, lang: string, code: string) => {
			const coloured = syntaxHtml(unescapeHtml(code), lang);
			return coloured === undefined ? block : `${open}${coloured}</code></pre>`;
		});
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
	let frontMatter: unknown;
	let body = text;
	const m = FRONT_MATTER.exec(text);
	if (m) {
		try {
			frontMatter = parseYaml(m[1]);
			body = text.slice(m[0].length);
		} catch {
			// Not YAML after all: the text shows it as written.
		}
	}
	return new MarkdownDoc(frontMatter, blocks(body));
}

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
		else if (token.type === 'codeFlowValue')
			out += text.slice(token.start.offset, token.end.offset);
		else if (seen !== undefined) out += seen;
	}
	return out.replace(/\n{2,}/g, '\n').trim();
}

/** micromark's tokens for `text`: CommonMark with GFM tables. */
const tokenize = (text: string) =>
	postprocess(
		parse({ extensions: [gfmTable()] })
			.document()
			.write(preprocess()(text, undefined, true))
	);

/**
 * A reader of inline text, fed every token in order (exits too): the text a token shows, or
 * undefined for markers, a link's destination and title, and what isn't inline text.
 */
function shownText(text: string) {
	/** Inside a link's `(destination "title")`. */
	let hidden = 0;
	/** A numeric reference's base, from its `#` or `#x` marker; named otherwise. */
	let base: number | undefined;
	return (
		kind: 'enter' | 'exit',
		token: { type: string; start: { offset: number }; end: { offset: number } }
	): string | undefined => {
		if (token.type === 'resource') hidden += kind === 'enter' ? 1 : -1;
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
	// Raw HTML shows as written: the renderer escapes it.
	'htmlTextData'
]);

/**
 * The text in order: what lies between tables as markdown, each table as rows of the text its
 * cells show, so sorting and filtering read `GitLens`, not `**GitLens**`. Only a table at the
 * start of its line is lifted out; one inside a list or a quote stays where it is.
 */
function blocks(text: string): MarkdownBlock[] {
	const shown = shownText(text);
	const out: MarkdownBlock[] = [];
	let from = 0;
	let table: { start: number; end: number } | undefined;
	let head: Cell[] = [];
	let body: Cell[][] = [];
	let row: Cell[] | undefined;
	let cell: Cell | undefined;
	let inHead = false;
	for (const [kind, token] of tokenize(text)) {
		const start = token.start.offset;
		const end = token.end.offset;
		// Fed everywhere, in tables or not, so every exit has its enter.
		const seen = shown(kind, token);
		if (kind === 'exit') continue;
		if (table && start >= table.end) flush();
		if (token.type === 'table') {
			const lineStart = text.lastIndexOf('\n', start - 1) + 1;
			if (table || lineStart !== start) continue;
			table = { start, end };
			head = [];
			body = [];
			continue;
		}
		if (!table) continue;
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
				else body.push(row);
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
	const rest = text.slice(from);
	if (rest.trim()) out.push({ kind: 'text', text: rest });
	return out;

	function flush() {
		const t = table!;
		const before = text.slice(from, t.start);
		if (before.trim()) out.push({ kind: 'text', text: before });
		const shown = (c: Cell) => c.text.trim();
		const names = headerNames(head.map(shown));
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
