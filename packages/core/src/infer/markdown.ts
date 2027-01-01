import { compile as compileTokens, micromark } from 'micromark';
import { gfmAutolinkLiteralHtml } from 'micromark-extension-gfm-autolink-literal';
import {
	gfmFootnoteHtml,
	type HtmlOptions as FootnoteOptions
} from 'micromark-extension-gfm-footnote';
import { gfmStrikethroughHtml } from 'micromark-extension-gfm-strikethrough';
import { gfmTableHtml } from 'micromark-extension-gfm-table';
import { gfmTaskListItemHtml } from 'micromark-extension-gfm-task-list-item';
import type { UnreadByName, UnreadColumn } from './source-strings';
import type { Marks } from './values/numerals';
import type { SourceWriting } from './values/source-locale';
import { decodeNamedCharacterReference } from 'decode-named-character-reference';
import { decodeNumericCharacterReference } from 'micromark-util-decode-numeric-character-reference';
import {
	headerNames,
	looksDelimited,
	readingKey,
	typedRows,
	type ReadOptions
} from './formats/csv';
import { readerKindOf, type ReaderKind } from './file-names';
import { decodeBase64, decodedStart } from './formats/encoded';
import type { TextFormat, TextRange } from './locate';
import { memoLong } from './memo';
import { calloutContainersHtml } from './markdown/callout-containers';
import {
	isContentsMarker,
	isWikiImage,
	wikiHref,
	wikiLinksHtml,
	wikiShown,
	wikiTarget
} from './markdown/wiki-links-html';
import { writtenTagsHtml } from './markdown/written-tags';
import { messageOf } from './guards';
import { ownOrMade } from './record';
import { stringify } from './json';
import { hiddenTexts, type HiddenText } from './markdown/hidden-texts';
import {
	placeHtml,
	placesAsComments,
	textOfHtml,
	textParts,
	withPlaces,
	type Place,
	type HiddenKind
} from './markdown/text-parts';
import { markdownSyntax, markdownTokens } from './markdown/markdown-tokens';
import { calloutsHtml, type CalloutKind } from './markdown/callouts';
import { drawsFence, fenceFiles, markdownSyntaxes } from '../plugins';
import { escapeHtml, unescapeHtml } from './values/escape-html';
import { syntaxHtml } from './values/highlight';
import { syntaxLanguage } from './values/syntax';
import { dedentDiff } from './markdown/diff-dedent';
import { prepareSyntax } from './values/syntax';
import { parseYaml } from './formats/yaml';
import { readToml } from './formats/toml';
// A cycle: wire reads a markdown file through this module. Each only calls the other, never at load.
import { parseResponse } from './wire';
import type { AuiOptions } from './aui';
import {
	EMBED_TITLE,
	embedTarget,
	linkDefinitions,
	linkParts,
	loneLink,
	type LinkDefinition,
	type MarkdownEmbed
} from './markdown/markdown-embeds';

/**
 * Reads a markdown file for its data: the front matter's fields, and its text in order, with
 * each GFM table as rows to sort, filter and chart, each fenced block of JSON or CSV as the data
 * it holds, and each link that embeds a file beside it (markdown-embeds.ts) as the path the viewer
 * reads. The rest is CommonMark, shown as written.
 */
export class MarkdownDoc {
	/** Holds the `---` YAML block a file may open with (Jekyll, Hugo, Obsidian, docs sites). */
	readonly frontMatter: unknown;
	readonly blocks: MarkdownBlock[];
	/** Says why the front matter doesn't read, by its line in the file: `frontMatter` is its text then. */
	readonly frontMatterError?: string;

	constructor(
		frontMatter: unknown,
		blocks: MarkdownBlock[],
		frontMatterError?: string
	) {
		this.frontMatter = frontMatter;
		this.blocks = blocks;
		if (frontMatterError !== undefined)
			this.frontMatterError = frontMatterError;
	}
}

export type MarkdownBlock =
	| { kind: 'text'; text: string }
	| {
			kind: 'table';
			rows: Record<string, unknown>[];
			/**
			 * Holds each column's cells written with markup (`**GitLens**`, a link): the place of a cell's row
			 * → the markdown to render. The rows hold the text, for sorting and filtering.
			 */
			markup: Record<string, Record<number, string>>;
			/** Holds the headings of its columns written with a link, as written: their names hold the text alone. */
			links?: string[];
			/** Holds its cells past the last column, as written: a table drops them. */
			past?: string[];
			/** Lists its columns' names, as the rows key them, in the order its header writes them. */
			names: string[];
			/** Holds columns of numbers all written with the same digits after the point (see TypedRows). */
			decimals: Record<string, number>;
			/** Holds what of its cells isn't read (see TypedRows), until the reading of the file takes it over. */
			unread?: UnreadByName;
			/** Holds how the file's locale read its columns (see TypedRows), until then too. */
			readings?: Record<string, SourceWriting>;
			marks?: Record<string, Marks>;
	  }
	| {
			/**
			 * A fenced block of data (```json, ```yaml, ```csv, ```xml, ```log) that reads as a file of
			 * its language would, or one of base64 alone that decodes to such data: shown as the data.
			 */
			kind: 'data';
			/** Holds the fence's language the data was read as: `json`, `yaml`, `csv`. */
			lang: string;
			/** Tells that the block's text is base64, decoded to the data. */
			decoded?: 'base64';
			/** Holds the name its fence gives it (` ```csv #sales `), which options reach it by: `$.blocks.sales`. */
			name?: string;
			/** Holds what else its fence says after its language, which nothing shows. */
			words?: string;
			value: unknown;
			/** Marks rows read from a CSV or TSV, which stay a table at any size, as a markdown table does. */
			table?: true;
			/**
			 * Holds the options the block's text states, as its file's would (a YAML comment, a CSV
			 * heading as written), rooted at the block itself: `$[].Price`.
			 */
			comments?: AuiOptions;
			/** Lists its columns with cells that aren't read, until the reading of the file takes them over. */
			unread?: UnreadColumn[];
			/**
			 * Holds the JSON Schema of the file read into the block's place, which the page checks its values
			 * against: its text, and the files its `$ref`s reach, by path from its folder.
			 */
			schema?: { text: string; files: Record<string, string> };
	  }
	/** A table of contents other tools write alone in a paragraph (`[[_TOC_]]`, `[TOC]`, `[[toc]]`): the page's headings. */
	| { kind: 'contents' }
	| MarkdownEmbed;

/**
 * Names the file a fence's language stands for (`yaml` → `block.yaml`), when the viewer reads such
 * a file by itself as data; markdown inside markdown stays code.
 */
function fenceFile(lang: string): string | undefined {
	const name = `block.${lang}`;
	const kind = readerKindOf(name);
	return kind && kind !== 'markdown' ? name : undefined;
}

/** Matches each fence's language, at the start of a line: `typescript` in ```` ```typescript ````. */
const FENCE_LANGUAGES = /^ {0,3}(?:`{3,}|~{3,})[ \t]*([^\s`{]+)/gm;

/**
 * Starts loading what colors the text's code blocks while the document is still being read, so the
 * code shows colored sooner. A block of data (```` ```csv ````) shows as a table, not code, and a
 * block a plugin draws (```` ```mermaid ````) as its drawing: their grammars would load while the page
 * draws, for code nobody sees. Code shown later loads them then.
 */
function prepareFences(text: string) {
	for (const [, lang] of text.matchAll(FENCE_LANGUAGES))
		if (!fenceFile(lang) && !drawsFence(lang)) prepareSyntax(lang);
}

/** Tells whether a name says markdown: `.md`, `.markdown`. */
export const isMarkdownName = (name: string) =>
	readerKindOf(name) === 'markdown';

/** Matches a fence's opening line: its indent, its fence, the language its info string starts with, the rest. */
const FENCE_OPEN = /^( {0,3})(`{3,}|~{3,})[ \t]*([^\s`{]*)([^\n]*)(?:\n|$)/;
/**
 * Finds a block's name in what follows its language: `#sales`, or Pandoc's `{#sales}`. Renderers show
 * the language alone; the ones that read the rest take this as the block's id.
 */
const FENCE_NAME = /(?:^|[\s{])#([\p{L}\p{N}_-]+)/u;

/**
 * Reads a fence's opening line (` ```csv #sales `): its language, the name it gives its block, and
 * whether the block is data, which the options reach by that name. Undefined for a line that opens no fence.
 */
export function fenceOpening(
	line: string
): { lang: string; name?: string; data: boolean } | undefined {
	const open = FENCE_OPEN.exec(line);
	if (!open) return undefined;
	const name = FENCE_NAME.exec(open[4])?.[1];
	return {
		lang: open[3],
		...(name && { name }),
		data: !!fenceFile(open[3].toLowerCase())
	};
}

/** Matches what a block's name may be written with: letters, digits, `_` and `-` (FENCE_NAME). */
export const BLOCK_NAME = /^[\p{L}\p{N}_-]+$/u;

/**
 * Gives a fence's opening line with its block named `name` (` ```csv #sales `): its name written
 * over, or added after what the line has; an empty `name` takes the name off. Undefined for a line
 * that opens no fence, or a name a fence can't give.
 */
export function fenceNamed(line: string, name: string): string | undefined {
	const open = FENCE_OPEN.exec(line);
	if (!open || (name && !BLOCK_NAME.test(name))) return undefined;
	const rest = open[0].replace(/\n$/, '').length - open[4].length;
	const m = FENCE_NAME.exec(open[4]);
	if (!m) return name ? `${line.trimEnd()} #${name}` : line;
	const hash = rest + m.index + m[0].indexOf('#');
	const end = hash + 1 + m[1].length;
	if (name) return line.slice(0, hash + 1) + name + line.slice(end);
	// Taken off with the space before it.
	const from = /[ \t]/.test(line[hash - 1] ?? '') ? hash - 1 : hash;
	return line.slice(0, from) + line.slice(end);
}

/** Lists the fence languages that say nothing of what a block holds: one of base64 alone may be data. */
const PLAIN_FENCES = new Set(['', 'text', 'txt', 'plaintext', 'base64', 'b64']);
/** Matches base64, standard or URL-safe, its line breaks taken out. */
const BASE64 = /^[A-Za-z0-9+/_-]+={0,2}$/;

/**
 * Reads `text` as the viewer reads a file named `file` by itself (parseResponse); undefined when
 * that isn't data: it doesn't parse, or reads as text, a lone number or a string, which say
 * nothing a code block doesn't.
 */
function readData(
	file: string,
	text: string,
	options: ReadOptions
):
	| Pick<
			Extract<MarkdownBlock, { kind: 'data' }>,
			'value' | 'table' | 'comments' | 'unread'
	  >
	| undefined {
	let read;
	try {
		read = parseResponse(text, file, options);
	} catch {
		return undefined;
	}
	// A token in a block stays the code it is: nothing there would say its signature isn't checked.
	if (read.token) return undefined;
	const { value, csv, comments, unread } = read;
	if (value === null || typeof value !== 'object') return undefined;
	return {
		value,
		...(csv !== undefined && Array.isArray(value) && { table: true as const }),
		...(comments && { comments }),
		...(unread && { unread })
	};
}

/** Matches a control character plain text doesn't hold: binary decoded as if it were text. */
// eslint-disable-next-line no-control-regex
const CONTROL = /[\0-\x08\x0B\x0C\x0E-\x1F\x7F]/;

/**
 * Decodes base64 an export cut off at a length limit, as far as it goes. Undefined unless that reads as
 * plain text.
 */
function cutBase64Text(b64: string): string | undefined {
	const text = decodedStart(b64);
	return text && !CONTROL.test(text) ? text : undefined;
}

/**
 * Decodes a block of base64 alone (a note's pasted export) and reads it as JSON or CSV, by how the
 * text it decodes to starts; undefined when it isn't base64 or decodes to neither. Plain text that
 * happens to decode stays code, as most IDs do.
 */
function base64Data(
	code: string,
	options: ReadOptions
):
	| { lang: string; read: NonNullable<ReturnType<typeof readData>> }
	| undefined {
	const b64 = code.replace(/\s+/g, '');
	if (b64.length < 16 || !BASE64.test(b64)) return undefined;
	const text = decodeBase64(b64) ?? cutBase64Text(b64);
	if (text === undefined) return undefined;
	const start = text.trimStart()[0];
	let lang: string | undefined;
	if (start === '{' || start === '[') lang = 'json';
	else if (looksDelimited(text)) lang = 'csv';
	const read = lang && readData(`block.${lang}`, text, options);
	return lang && read ? { lang, read } : undefined;
}

/**
 * Reads a fenced block of data (```json, ```yaml, ```csv: any language the viewer reads a file of by
 * itself, see fenceFile), or of base64 alone in a fence that names no language of its own, as the
 * data it holds; undefined when it doesn't read as such: then it stays code. `written` is the block
 * as written, fences included; the closing fence may be missing, as at a file's end.
 */
function dataFence(
	written: string,
	options: ReadOptions
): Extract<MarkdownBlock, { kind: 'data' }> | undefined {
	const open = FENCE_OPEN.exec(written);
	if (!open) return undefined;
	const named = open[3].toLowerCase();
	const file = fenceFile(named);
	if (!file && !PLAIN_FENCES.has(named)) return undefined;
	const [, indent, fence] = open;
	let lines = written.slice(open[0].length).replaceAll('\r', '').split('\n');
	const close = new RegExp(`^ {0,3}${fence[0]}{${fence.length},}[ \\t]*$`);
	if (close.test(lines.at(-1) ?? '')) lines = lines.slice(0, -1);
	// CommonMark takes the opening fence's indent off each line of the block, as far as it has it.
	const unindent = new RegExp(`^ {0,${indent.length}}`);
	const code = lines.map((l) => l.replace(unindent, '')).join('\n');
	if (!code.trim()) return undefined;
	const name = FENCE_NAME.exec(open[4])?.[1];
	if (file) {
		const read = readData(file, code, options);
		if (!read) return undefined;
		const block: Extract<MarkdownBlock, { kind: 'data' }> = {
			kind: 'data',
			lang: named,
			...read
		};
		if (name) block.name = name;
		const words = open[4].replace(FENCE_NAME, '').trim();
		if (/[\p{L}\p{N}]/u.test(words)) block.words = words;
		return block;
	}
	const found = base64Data(code, options);
	return (
		found && {
			kind: 'data',
			lang: found.lang,
			decoded: 'base64',
			...found.read,
			...(name && { name })
		}
	);
}

/** Matches `---`, YAML, `---` (or `...`), at the very start: the front matter convention. */
const FRONT_MATTER =
	/^---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;
/** Matches `+++`, TOML, `+++`, at the very start: Hugo's and Zola's front matter. */
const TOML_FRONT_MATTER =
	/^\+\+\+[ \t]*\r?\n([\s\S]*?)\r?\n\+\+\+[ \t]*(?:\r?\n|$)/;

/**
 * Lists the syntaxes read: GFM as GitHub reads it (tables, strikethrough, task lists, bare links, footnotes), and the
 * callouts documentation sites write as blocks (`:::`, `!!!`).
 */
/** Lists the plugins' own syntax extensions, read along with markdownSyntax's. */
const pluginSyntax = () => markdownSyntaxes().map((m) => m.syntax());

/** Matches micromark's image, its attributes already escaped. */
const IMG = /<img src="([^"]*)" alt="([^"]*)"((?: title="[^"]*")?) \/>/g;
/** Matches an address on another site: `https://…`, `http://…`, `//…`. */
const ON_WEB = /^(?:https?:)?\/\//i;

export interface MarkdownHtmlOptions {
	/** Tells which images on the web the reader lets load (WebMedia); each other is a link to it. */
	webImages?: (src: string) => boolean;
	/** Starts every id the HTML has, to keep them unique on the page: footnotes link by id. */
	idPrefix?: string;
	/** Gives the footnotes' heading and links back, in the reader's language. */
	footnotes?: Pick<FootnoteOptions, 'label' | 'backLabel'>;
	/** Gives what a task's checkbox says it is, in the reader's language. */
	tasks?: { done: string; open: string };
	/** Gives a callout's title when its author gave none ("Warning"), in the reader's language. */
	calloutTitle?: (kind: CalloutKind) => string;
	/**
	 * Keeps the text's own HTML (`<details>`, `<kbd>`), passing the whole through this, which must
	 * leave only what is safe in the page. Without it the text's HTML shows as written.
	 */
	sanitize?: (html: string) => string;
	/** Wraps a fenced block of a recognized language in a figure with an optional caption; the code stays inside. */
	fence?: (lang: string) => { caption?: string } | undefined;
	/** Leaves a comment before each part of the text (PLACE_COMMENT), which says which one starts there. */
	markPlaces?: boolean;
	/** Moves every heading this many levels deeper, down to h6: a file embedded under a section of another. */
	headingShift?: number;
}

/**
 * Lists fenced blocks of data or drawings other tools render, by the language their fence names:
 * shown as code under a caption saying what they are, unless a plugin draws them.
 */
export const DRAWN_FENCES = [
	'abc',
	'chart',
	'd2',
	'dot',
	'flow',
	'geojson',
	'graphviz',
	'markmap',
	'math',
	'mermaid',
	'nomnoml',
	'plantuml',
	'stl',
	'svgbob',
	'topojson',
	'vega',
	'vega-lite',
	'wavedrom'
] as const;

export type DrawnFence = (typeof DRAWN_FENCES)[number];

/**
 * Turns markdown into HTML. An image on the web is a link to it unless `webImages` lets it load (the reader's
 * choice): an <img> loads the moment it's on the page, telling its site who opened the file.
 */
export const markdownHtml = (text: string, options: MarkdownHtmlOptions = {}) =>
	finish(compile(text, options), options);

/**
 * Turns a markdown file's text into HTML, in one pass so footnotes number through the whole file and
 * list once, at its end: each text block's HTML by its place in `blocks` (none for a table or a block of data).
 */
export function markdownDocHtml(
	doc: MarkdownDoc,
	options: MarkdownHtmlOptions = {}
): { blocks: (string | undefined)[]; footnotes?: string } {
	const { text: marked, events } = readAround(doc);
	TOKENS.delete(doc);
	const html = compile(marked, options, events);
	const notesAt = html.indexOf(FOOTNOTES);
	const text = notesAt < 0 ? html : html.slice(0, notesAt);
	const between = text.split(`<p>${TABLE_MARK}</p>`);
	let tables = 0;
	return {
		blocks: doc.blocks.map((b) =>
			b.kind === 'text' ? finish(between[tables], options) : void tables++
		),
		footnotes: notesAt < 0 ? undefined : finish(html.slice(notesAt), options)
	};
}

/**
 * Reads a document's text with a mark for each block lifted out of it, and keeps the tokens until markdownDocHtml has
 * compiled them.
 */
function readAround(doc: MarkdownDoc) {
	// Each text block is the text between two tables or data blocks as written: with a mark for each, the
	// file's text again. Blank lines around a mark make it a paragraph of its own.
	const text = doc.blocks
		.map((b) => (b.kind === 'text' ? b.text : `\n\n${TABLE_MARK}\n\n`))
		.join('');
	// Nothing lifted out, the text is the one the document was read from: its tokens are the ones.
	const read = TOKENS.get(doc);
	if (read?.text === text) return read;
	const around = { text, events: tokenize(text) };
	TOKENS.set(doc, around);
	return around;
}

/** Holds what a markdown text refers to. */
export interface MarkdownReference {
	/** Holds the address as written in a link or an image, or a file's name. */
	address: string;
	/** Says `address` is a file's name as it is, not an address with escapes, a query or a heading. */
	file?: true;
	/** Says the page draws it in place; else it is a link. */
	shown: boolean;
}

/** Matches what in a text's HTML isn't drawn, whatever it holds. */
const NOT_DRAWN = /<!--[^]*?-->|<(script|style|template)\b[^]*?<\/\1\s*>/gi;
/** Matches an element's opening tag and its attributes. */
const OPENING = /<[a-z][^\s/>]*((?:[^"'>]|"[^"]*"|'[^']*')*)>/gi;
/** Matches an attribute that holds an address, or several. */
const ADDRESSES =
	/\b(href|src|srcset|poster)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;

/**
 * Lists the links and images of a markdown text, or of a file's text blocks, those in its own HTML too, and the files
 * a plugin draws its fenced blocks from. Found in the HTML the page is drawn from, so what is code, a comment or a
 * sentence refers to nothing. A file's embeds, tables and blocks of data are its blocks', not its text's.
 */
export function markdownReferences(
	text: string | MarkdownDoc
): MarkdownReference[] {
	const read =
		typeof text === 'string' ? { text, events: undefined } : readAround(text);
	// Kept whole: looked through here, never put in a page.
	const html = compile(
		read.text,
		{ sanitize: (written) => written },
		read.events
	).replace(NOT_DRAWN, '');
	const out: MarkdownReference[] = [];
	for (const [, attributes] of html.matchAll(OPENING))
		for (const [, name, ...values] of attributes.matchAll(ADDRESSES)) {
			const value = unreferenced(values.find((v) => v !== undefined) ?? '');
			const kind = name.toLowerCase();
			const addresses =
				kind === 'srcset' ? srcsetCandidates(value).map((c) => c.url) : [value];
			for (const address of addresses)
				out.push({ address, shown: kind !== 'href' });
		}
	for (const [, , lang, code] of html.matchAll(FENCED))
		for (const address of fenceFiles(lang.toLowerCase(), unescapeHtml(code)))
			out.push({ address, file: true, shown: true });
	return out;
}

/** Reads the character references in an attribute of the text's own HTML: `&amp;`, `&#40;`. */
const unreferenced = (s: string) =>
	s.replace(
		/&(?:#(?:x([\da-f]{1,6})|(\d{1,7}))|(\w{1,31}));/gi,
		(written, hex?: string, decimal?: string, name?: string) =>
			name === undefined
				? decodeNumericCharacterReference(
						(hex ?? decimal)!,
						hex === undefined ? 10 : 16
					)
				: decodeNamedCharacterReference(name) || written
	);

/** Lists the candidates in a `srcset` (`a.png 1x, b.png 2x`): each address and what follows it. */
export const srcsetCandidates = (srcset: string) =>
	srcset.split(/,\s+/).flatMap((c) => {
		const [url = '', ...descriptors] = c.trim().split(/\s+/);
		return url ? [{ url, descriptors }] : [];
	});

/** Marks where a table or a data block was: a private-use character no text holds alone. */
const TABLE_MARK = String.fromCharCode(0xe000);
/** Matches the task list extension's checkbox. */
const TASK = /<input type="checkbox" disabled=""( checked="")? \/>[ \t]*/g;
/** Holds how the footnotes extension opens the list of notes. */
const FOOTNOTES = '<section data-footnotes';

/** Turns markdown into HTML: from `events`, the tokens it was already read into (tokenize), where given. */
function compile(
	text: string,
	{
		idPrefix = 'user-content-',
		footnotes,
		tasks = { done: 'Done', open: 'Not done' },
		calloutTitle = (kind) => kind.charAt(0).toUpperCase() + kind.slice(1),
		sanitize,
		markPlaces = false
	}: MarkdownHtmlOptions,
	events?: ReturnType<typeof tokenize>
): string {
	if (markPlaces) {
		const read = events ?? tokenize(text);
		events = withPlaces(read, placeNames(read, text));
	}
	const options = {
		allowDangerousHtml: !!sanitize,
		// micromark's own check drops an image's `data:` address with a link's `javascript:`;
		// the sanitizer tells them apart.
		allowDangerousProtocol: !!sanitize,
		extensions: markdownSyntax(text, pluginSyntax()),
		htmlExtensions: [
			gfmTableHtml(),
			gfmStrikethroughHtml(),
			gfmTaskListItemHtml(),
			gfmAutolinkLiteralHtml(),
			gfmFootnoteHtml({ ...footnotes, clobberPrefix: idPrefix }),
			calloutContainersHtml(calloutTitle),
			wikiLinksHtml(),
			writtenTagsHtml(text),
			placeHtml,
			...markdownSyntaxes().map((m) => m.html())
		]
	};
	const html = (
		events ? compileTokens(options)(events) : micromark(text, options)
	)
		// The extension gives the footnotes' heading the same id everywhere.
		.replaceAll('"footnote-label"', `"${idPrefix}footnote-label"`)
		// A checkbox with nothing saying what it is would be read out as just "checkbox".
		.replace(TASK, (_, checked: string) =>
			checked
				? `<input type="checkbox" disabled="" checked="" aria-label="${escapeHtml(tasks.done)}" />`
				: `<input type="checkbox" disabled="" aria-label="${escapeHtml(tasks.open)}" />`
		);
	// Before the quotes become callouts: they split the HTML at `<blockquote>`, which only
	// well-formed HTML holds as its own tags.
	const out = calloutsHtml(sanitize ? sanitize(html) : html, calloutTitle);
	return markPlaces ? placesAsComments(out) : out;
}

/**
 * Names each part of `text` by its place in its text block: `p2` for the element at 2, `x2` for one that is a block of
 * HTML, `h0` for the first the page draws nothing for, and `i12` for a hidden text inside what shows, by its event.
 * Counted anew after each table or data block lifted out of the text.
 */
function placeNames(events: ReturnType<typeof tokenize>, text: string) {
	const places = new Map<number, Place[]>();
	const put = (event: number, place: Place) => {
		const here = places.get(event);
		if (here) here.push(place);
		else places.set(event, [place]);
	};
	const parts = textParts(events, text, draws);
	const lifted = parts.filter((p) => isLifted(p, text)).map((p) => p.event);
	let before = 0;
	let named = -1;
	for (const { part, event, block = false } of hiddenTexts(
		events,
		text,
		draws
	)) {
		// Several at one place share its mark.
		if (part !== undefined || event === named) continue;
		named = event;
		while (lifted[before] < event) before++;
		put(event, { name: `i${event - (lifted[before - 1] ?? 0)}`, block });
	}
	let n = 0;
	let hidden = 0;
	for (const p of parts) {
		if (p.hidden) put(p.event, { name: `h${hidden++}`, block: true });
		else if (isLifted(p, text)) n = hidden = 0;
		else
			put(p.event, {
				name: `${p.type === 'html' ? 'x' : 'p'}${n++}`,
				block: true
			});
	}
	return places;
}

/** Tells whether a part stands for a table or data block lifted out of the text. */
const isLifted = (p: { start: number; end: number }, text: string) =>
	text.slice(p.start, p.end).trim() === TABLE_MARK;

/**
 * Turns micromark's HTML into HTML with web images as links (or not), code colored by its language, and a
 * block `fence` names in a figure, for a plugin to draw.
 */
const finish = (
	html: string,
	{ webImages = () => false, fence, headingShift = 0 }: MarkdownHtmlOptions
) =>
	shiftHeadings(html, headingShift)
		// A note app's block id (`^count-rule`) ends the paragraph or item it names, unseen.
		.replace(BLOCK_ID, '')
		.replace(IMG, (img, src: string, alt: string, title: string) => {
			if (!ON_WEB.test(src)) return img;
			return webImages(src)
				? `<img src="${src}" alt="${alt}"${title} referrerpolicy="no-referrer" loading="lazy" />`
				: `<a href="${src}" class="au-image-link">${alt || src}</a>`;
		})
		.replace(FENCED, (block, open: string, lang: string, code: string) => {
			const written = unescapeHtml(code);
			// A diff pasted from inside a function reads flush after its markers.
			const text =
				syntaxLanguage(lang) === 'diff' ? dedentDiff(written) : written;
			// Written to be shown: Shiki's notation marks its lines and words, as on the docs site it came from.
			const colored = syntaxHtml(text, lang, { notation: true });
			const shown =
				colored ?? (text === written ? undefined : escapeHtml(text));
			const pre = shown === undefined ? block : `${open}${shown}</code></pre>`;
			const figure = fence?.(lang);
			if (!figure) return pre;
			const caption = figure.caption
				? `<figcaption class="au-fence-caption">${escapeHtml(figure.caption)}</figcaption>`
				: '';
			return `<figure class="au-fence" data-lang="${lang}">${caption}${pre}</figure>`;
		})
		.replace(PRE, (pre) =>
			codeBox(pre.replace('<pre>', '<pre class="code-block">'))
		);

/** Matches a heading's opening or closing tag; code's `<` is escaped, so only elements match. */
const HEADING_TAG = /<(\/?)h([1-6])(?=[\s>])/g;

/** Moves each heading `shift` levels deeper, h6 the deepest. */
const shiftHeadings = (html: string, shift: number) =>
	shift > 0
		? html.replace(
				HEADING_TAG,
				(_, close: string, level: string) =>
					`<${close}h${Math.min(6, Number(level) + shift)}`
			)
		: html;

/**
 * Wraps a code block for the viewer's buttons (viewer's code-blocks.ts): the frame holds the
 * block and its buttons and is what fills the window, the box stays in its place meanwhile.
 * The box is the element in the text's own order; the frame inside it can move, as the HTML's
 * top-level nodes can't.
 */
const codeBox = (pre: string) =>
	`<div class="code-box"><div class="code-frame">${pre}</div></div>`;

/** Matches a block id at the end of a paragraph or list item, as Obsidian writes it: ` ^count-rule`. */
const BLOCK_ID = / \^[A-Za-z0-9-]+(?=<\/(?:p|li)>)/g;

/** Matches a code block, fenced, indented or the text's own `<pre>`. */
const PRE = /<pre>[\s\S]*?<\/pre>/g;

/** Matches micromark's fenced block with a language: `<pre><code class="language-sql">…</code></pre>`. */
const FENCED =
	/(<pre><code class="language-([^"]+)">)([\s\S]*?)<\/code><\/pre>/g;

/** Reads a markdown text; its tables' and data blocks' cells as `options` say (ReadOptions). */
export function parseMarkdown(
	text: string,
	options: ReadOptions = {}
): MarkdownDoc {
	return readOnce(text, options).doc;
}

/** Holds the file an embed shows; `titled` says its own first heading shows in place of the caption. */
export interface EmbedShown {
	value: unknown;
	titled?: boolean;
}

/**
 * Lays a markdown file out for the search: each text block's text as a list of its top-level elements'
 * text (a heading, a paragraph, a list, a quote), so a match names the element it is in, at the path
 * that element carries when rendered (`['blocks', 2, 'text', 1]`). Tables and the front matter stay as
 * they are. An embed is its caption, and the file it shows where `embeds` has it, by the block's index; an
 * embedded markdown file is laid out the same way, its own embeds staying links.
 */
export function markdownSearchShape(
	doc: MarkdownDoc,
	embeds?: ReadonlyMap<number, EmbedShown>
): {
	frontMatter: unknown;
	blocks: unknown[];
} {
	const parts = markdownParts(doc);
	return {
		frontMatter: doc.frontMatter,
		blocks: doc.blocks.map((b, i) => {
			if (b.kind === 'embed') {
				const file = embeds?.get(i);
				return {
					kind: 'embed',
					...(!file?.titled && { caption: b.caption }),
					...(file && {
						value:
							file.value instanceof MarkdownDoc
								? markdownSearchShape(file.value)
								: file.value
					})
				};
			}
			// The headings it lists are found where they are.
			if (b.kind === 'contents') return {};
			return b.kind === 'text' && parts[i]?.length
				? {
						kind: 'text',
						text: parts[i].map((p) => {
							const written = b.text.slice(p.start, p.end);
							return p.type === 'html' ? textOfHtml(written) : written;
						})
					}
				: b;
		})
	};
}

/**
 * Holds where a markdown file's parts sit in its text, by the paths `MarkdownDoc` gives them: for
 * finding a value in the text (Alt+click) and the value at a place in it (a cursor).
 */
export interface MarkdownLayout {
	/** Holds the front matter's YAML or TOML, without its `---` or `+++` lines. */
	frontMatter?: TextRange;
	/** Names what the front matter is written in; none for one that doesn't read. */
	frontMatterFormat?: 'yaml' | 'toml';
	blocks: BlockLayout[];
}

export interface BlockLayout {
	range: TextRange;
	/** Holds a text block's top-level parts in order (a paragraph, a heading, a code block, a list, a block of HTML). */
	parts?: TextRange[];
	/** Holds what a text block has that the page draws nothing for, in order: comments, definitions, footnotes. */
	hidden?: TextRange[];
	/** Says that the last part is HTML that never closes, up to the block's end: it can't be told from what follows. */
	openHtml?: true;
	/** Holds a table's body rows, and its columns' names in the order its cells are written. */
	rows?: TextRange[];
	columns?: string[];
}

/** Works out the layout of a text, asked for at every cursor move, from the one reading of it (readOnce). */
export const markdownLayout = (text: string) => readOnce(text, {}).layout;

/** Names the format a fence's code is located in, by the reader its language goes to. */
const FENCE_FORMATS: Record<ReaderKind, TextFormat | undefined> = {
	json: 'json',
	yaml: 'yaml',
	toml: 'toml',
	delimited: 'csv',
	log: 'log',
	xml: 'xml',
	markdown: undefined
};

/**
 * Finds where block `i`'s data is written, when it is a fence of data read as written: its code, between
 * the fences, and the format to find a value in it by. Undefined for any other block, and for data
 * decoded from base64 (its text isn't the data's). An indented fence's code keeps its indent here,
 * which JSON and YAML read the same; where it doesn't, the value isn't found in it.
 */
export function fenceCode(
	text: string,
	i: number
): { code: TextRange; format: TextFormat } | undefined {
	const { doc, layout } = readOnce(text, {});
	const block = doc.blocks[i];
	const range = layout.blocks[i]?.range;
	if (block?.kind !== 'data' || block.decoded || !range) return undefined;
	const written = text.slice(range.start, range.end);
	const open = FENCE_OPEN.exec(written);
	if (!open) return undefined;
	const format = FENCE_FORMATS[readerKindOf(`block.${block.lang}`)!];
	if (!format) return undefined;
	const start = range.start + open[0].length;
	const end = range.start + codeEnd(written, open);
	return { code: { start, end: Math.max(start, end) }, format };
}

/**
 * Finds where the code of the fenced block `written` ends, `open` being its opening line read by
 * FENCE_OPEN: before the closing fence's line break when the block has one, else at its text's end.
 */
function codeEnd(written: string, open: RegExpExecArray) {
	// The closing fence, when there is one, is the last line.
	const body = written.trimEnd();
	const lastBreak = body.lastIndexOf('\n');
	const last = body.slice(lastBreak + 1).trim();
	const closed =
		lastBreak >= open[0].length - 1
		&& last.length >= open[2].length
		&& [...last].every((c) => c === open[2][0]);
	return closed ? lastBreak : body.length;
}

/**
 * Reads `text` as one fenced block and nothing else (a code block's markdown, as a field edits it):
 * the language its fence names and its code, between the fences, unclosed too. Undefined for any
 * other text, and for a block with more beside it (a paragraph, a second block).
 */
export function soleFence(
	text: string
): { lang: string; code: string } | undefined {
	const open = FENCE_OPEN.exec(text);
	if (!open) return undefined;
	const { blocks } = readOnce(text, {}).layout;
	if (blocks.length !== 1 || (blocks[0].parts?.length ?? 1) !== 1)
		return undefined;
	const end = codeEnd(text, open);
	return {
		lang: open[3],
		code: text.slice(open[0].length, Math.max(open[0].length, end))
	};
}

/**
 * Reads a long text once for its document and its layout, as both are asked for when it opens:
 * tokenizing is the costly part, and some texts make it cost far more than their length.
 * Holds the last few texts read, for each way their tables' cells were read (readingKey).
 */
function readOnce(text: string, options: ReadOptions) {
	const key = readingKey(options);
	let reader = READERS.get(key);
	if (!reader) {
		reader = memoLong((t) => read(t, options), 10_000, 4);
		READERS.set(key, reader);
	}
	return reader(text);
}

/** Holds a memo of `read` per way of reading cells (readingKey): the reader changes it rarely. */
const READERS = new Map<
	string,
	(text: string) => { doc: MarkdownDoc; layout: MarkdownLayout }
>();

/**
 * Holds the tokens a document was read from, and the text they cover, while nothing asks for its HTML:
 * markdownDocHtml compiles them instead of tokenizing again, and lets them go.
 */
const TOKENS = new WeakMap<
	MarkdownDoc,
	{ text: string; events: ReturnType<typeof tokenize> }
>();

function read(
	text: string,
	options: ReadOptions
): { doc: MarkdownDoc; layout: MarkdownLayout } {
	let frontMatter: unknown;
	let frontRange: TextRange | undefined;
	let frontFormat: MarkdownLayout['frontMatterFormat'];
	let frontError: string | undefined;
	let body = text;
	const m = FRONT_MATTER.exec(text);
	const toml = m ? undefined : TOML_FRONT_MATTER.exec(text);
	const found = m ?? toml;
	if (found) {
		body = text.slice(found[0].length);
		const start = text.indexOf('\n') + 1;
		frontRange = { start, end: start + found[1].length };
		try {
			frontMatter = toml ? readToml(found[1]) : parseYaml(found[1]);
			frontFormat = toml ? 'toml' : 'yaml';
		} catch (e) {
			frontMatter = found[1];
			// The `---` above it is the file's first line.
			frontError = messageOf(e)
				.trimEnd()
				.replace(/ at line (\d+)/, (_, n) => ` at line ${Number(n) + 1}`);
		}
	}
	const parsed = blocks(body, text.length - body.length, options);
	prepareFences(body);
	const doc = new MarkdownDoc(frontMatter, parsed.blocks, frontError);
	PARTS.set(doc, parsed.parts);
	TOKENS.set(doc, { text: body, events: parsed.events });
	return {
		doc,
		layout: {
			frontMatter: frontRange,
			frontMatterFormat: frontFormat,
			blocks: parsed.layout
		}
	};
}

/**
 * Holds a text block's top-level element (a heading, a paragraph, a code block), as the rendered text
 * numbers them: what names a place in the file by the heading it sits under.
 */
export interface MarkdownPart {
	/** Names micromark's construct: `atxHeading`, `paragraph`, `codeFenced`, … or `html` for a block of HTML. */
	type: string;
	/** Holds where it is in its block's text, end exclusive. */
	start: number;
	end: number;
	/** Holds a heading's level, 1 to 6, and the text it shows (`Install` for `## **Install**`). */
	level?: number;
	text?: string;
	/** Holds the headings of the markdown inside a block of HTML. */
	headings?: { level: number; text: string; start: number }[];
	/** Holds a fenced block's language, as written on its fence. */
	lang?: string;
}

/** Holds a heading of the file, and where its element is: `['blocks', block, 'text', part]`. */
export interface MarkdownHeading {
	level: number;
	text: string;
	block: number;
	part: number;
	/** Holds where it starts in its block's text. */
	start: number;
}

/** Remembers each block's parts (a table's or a data block's undefined), as reading the file found them. */
const PARTS = new WeakMap<MarkdownDoc, (MarkdownPart[] | undefined)[]>();
const HEADINGS = new WeakMap<MarkdownDoc, MarkdownHeading[]>();

/** Holds a part of the file the page draws nothing for, as written. */
export interface HiddenPart {
	kind: HiddenKind;
	text: string;
}

/**
 * Lists the texts of each block that a person could read and doesn't see on the page (hidden-texts.ts): of a table those
 * of its cells, by row, of a data block the words on its fence. Their events and parts are counted in their block, as the marks are.
 */
export function markdownHiddenTexts(doc: MarkdownDoc): HiddenText[][] {
	const { text, events } = readAround(doc);
	const cells = doc.blocks
		.map((b) => (b.kind === 'table' ? stringify([b.rows, b.markup]) : ''))
		.join('');
	const found = hiddenTexts(events, text, draws, cells);
	/** Holds where each block's texts begin: its first event, and how many hidden parts are before. */
	const starts = [{ event: 0, hidden: 0 }];
	let hidden = 0;
	for (const p of textParts(events, text, draws))
		if (p.hidden) hidden++;
		else if (isLifted(p, text)) starts.push({ event: p.event, hidden });
	let lifted = 0;
	let next = 0;
	return doc.blocks.map((b): HiddenText[] => {
		if (b.kind !== 'text') {
			lifted++;
			if (b.kind === 'table') return hiddenInCells(b);
			return b.kind === 'data' && b.words
				? [{ kind: 'fence', text: b.words, event: 0 }]
				: [];
		}
		const start = starts[lifted];
		const end = starts[lifted + 1]?.event ?? Infinity;
		const out: HiddenText[] = [];
		for (; next < found.length && found[next].event < end; next++) {
			const h = found[next];
			out.push({
				...h,
				event: h.event - start.event,
				...(h.part !== undefined && { part: h.part - start.hidden })
			});
		}
		return out;
	});
}

/** Matches what a cell can hide something in: HTML, a link's title. */
const MAY_HIDE = /<|\s["'(][^]*\)/;

/** Lists the hidden texts of a table's cells, by row. One without markup shows as written. */
function hiddenInCells({
	markup,
	links = [],
	past = []
}: Extract<MarkdownBlock, { kind: 'table' }>): HiddenText[] {
	const inCell = (text: string) =>
		MAY_HIDE.test(text) ? hiddenTexts(tokenize(text), text, draws) : [];
	const cells = Object.values(markup)
		.flatMap((c) => Object.entries(c))
		.sort(([a], [b]) => Number(a) - Number(b));
	return [
		// HTML in a heading shows as written.
		...links.flatMap(inCell).filter((h) => h.kind === 'title'),
		...cells.flatMap(([, text]) => inCell(text)),
		...past.map((text) => ({ kind: 'cell' as const, text, event: 0 }))
	];
}

/**
 * Lists what each text block has that the page draws nothing for where it stands: comments, definitions of links,
 * footnotes. Several in a row are one. Undefined for a table or a data block.
 */
export const markdownHidden = (
	doc: MarkdownDoc
): (HiddenPart[] | undefined)[] =>
	doc.blocks.map((b) =>
		b.kind === 'text'
			? textParts(tokenize(b.text), b.text, draws).flatMap((p) =>
					p.hidden
						? [{ kind: p.hidden, text: b.text.slice(p.start, p.end) }]
						: []
				)
			: undefined
	);

/**
 * Lists each block's top-level elements, undefined for a table or a data block. A document that wasn't read here (made
 * from its blocks) has each text block read on its own.
 */
export function markdownParts(
	doc: MarkdownDoc
): (MarkdownPart[] | undefined)[] {
	let parts = PARTS.get(doc);
	if (!parts) {
		parts = doc.blocks.map((b) =>
			b.kind === 'text' ? (blocks(b.text, 0, {}).parts[0] ?? []) : undefined
		);
		PARTS.set(doc, parts);
	}
	return parts;
}

/** Lists the file's headings in order, each with the place of its element. */
export function markdownHeadings(doc: MarkdownDoc): MarkdownHeading[] {
	let headings = HEADINGS.get(doc);
	if (!headings) {
		headings = markdownParts(doc).flatMap((parts, block) =>
			(parts ?? []).flatMap((p, part) =>
				(p.level === undefined ? (p.headings ?? []) : [p]).map(
					({ level = 1, text = '', start }) => ({
						level,
						text,
						block,
						part,
						start
					})
				)
			)
		);
		HEADINGS.set(doc, headings);
	}
	return headings;
}

/** Holds a fenced block its author gave a name (` ```csv #sales `). */
export interface NamedFence {
	name: string;
	/** Holds the language it names, in lower case. */
	lang: string;
	/** Holds the place of its element, as MarkdownDoc's paths give it. */
	path: (string | number)[];
}

/** Lists the file's fenced blocks that have a name, in order: those of data, and those that stay code or a drawing. */
export function namedFences(doc: MarkdownDoc): NamedFence[] {
	const parts = markdownParts(doc);
	return doc.blocks.flatMap((b, i): NamedFence[] => {
		if (b.kind === 'data')
			return b.name === undefined
				? []
				: [{ name: b.name, lang: b.lang, path: ['blocks', i, 'value'] }];
		if (b.kind !== 'text') return [];
		return (parts[i] ?? []).flatMap((p, part) => {
			const open =
				p.type === 'codeFenced'
					? fenceOpening(b.text.slice(p.start, p.end))
					: undefined;
			return open?.name
				? [
						{
							name: open.name,
							lang: open.lang.toLowerCase(),
							path: ['blocks', i, 'text', part]
						}
					]
				: [];
		});
	});
}

/** Decides whether a construct is one an installed plugin adds that renders as one element (MarkdownSyntax.blocks). */
const pluginBlock = (type: string) =>
	markdownSyntaxes().some((m) => m.blocks?.includes(type));

/** Lists the top-level constructs that render as one element each; definitions and raw HTML don't. */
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
	'table',
	'calloutFenced',
	'calloutIndented'
]);

/** Tells whether a top-level construct shows something on the page, HTML aside (textParts). */
const draws = (type: string) => ELEMENTS.has(type) || pluginBlock(type);

/**
 * Turns markdown into what a closed cell glimpses: the text a reader sees, a line per line of it, with no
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
			// A link between notes shows its name as it closes (shownText).
			if (!table && seen !== undefined) out += seen;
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

/** Splits `text` into micromark's tokens: CommonMark with GFM, callouts and the plugins' syntax. */
const tokenize = (text: string) => markdownTokens(text, pluginSyntax());

/**
 * Reads inline text, fed every token in order (exits too), and returns the text a token shows, or
 * undefined for markers, a link's destination and title, and what isn't inline text.
 */
function shownText(text: string) {
	/** Counts the tokens open inside a link's `(destination "title")` or a footnote's `[^label]`. */
	let hidden = 0;
	/** Holds the name a link between notes shows, until its own text (`|the plan`) takes its place. */
	let wikiName: string | undefined;
	/** Holds a numeric reference's base, from its `#` or `#x` marker; named otherwise. */
	let base: number | undefined;
	return (
		kind: 'enter' | 'exit',
		token: { type: string; start: { offset: number }; end: { offset: number } }
	): string | undefined => {
		if (HIDDEN.has(token.type)) hidden += kind === 'enter' ? 1 : -1;
		if (
			kind === 'exit'
			&& (token.type === 'wikiLink' || token.type === 'wikiEmbed')
		) {
			const name = wikiName;
			wikiName = undefined;
			return hidden ? undefined : name;
		}
		if (kind === 'exit') return undefined;
		const value = text.slice(token.start.offset, token.end.offset);
		switch (token.type) {
			case 'wikiLinkTarget':
				wikiName = isContentsMarker(value) ? `[[${value}]]` : wikiShown(value);
				return undefined;
			case 'wikiLinkAlias':
				wikiName = undefined;
				return hidden ? undefined : value;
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

/**
 * Matches the tables of contents other tools write: GitLab's and Azure DevOps' `[[_TOC_]]`, GitLab's,
 * MkDocs' and Typora's `[TOC]`, VitePress' `[[toc]]`.
 */
const CONTENTS_MARKER = /^(?:\[\[_toc_\]\]|\[\[toc\]\]|\[toc\])$/i;

/**
 * Tells whether the paragraph whose enter is `events[at]` is a table of contents marker and nothing
 * else. A `[TOC]` that a definition makes a link stays the link.
 */
function contentsAt(
	events: ReturnType<typeof tokenize>,
	at: number,
	text: string
): boolean {
	const paragraph = events[at][1];
	const written = text.slice(paragraph.start.offset, paragraph.end.offset);
	if (!CONTENTS_MARKER.test(written.trim())) return false;
	for (let i = at + 1; i < events.length && events[i][1] !== paragraph; i++)
		if (events[i][1].type === 'link') return false;
	return true;
}

/**
 * Reads the paragraph whose enter is `events[at]` as an embed, when it is a link and nothing else, titled
 * exactly `embed`, to a file beside the document (embedTarget), of any kind: the viewer says why one of a
 * kind it can't read stays a link. Else undefined, and it stays a link.
 */
function embedAt(
	events: ReturnType<typeof tokenize>,
	at: number,
	text: string,
	definitions: () => Map<string, LinkDefinition>
): MarkdownEmbed | undefined {
	const wiki = wikiEmbedAt(events, at, text);
	if (wiki !== null) return wiki;
	const link = loneLink(events, at, text);
	if (!link) return undefined;
	const parts = linkParts(events, link.from, link.to, text, definitions);
	if (parts?.title !== EMBED_TITLE) return undefined;
	const target = embedTarget(parts.href, true);
	if (!target) return undefined;
	const shown = shownText(text);
	let inLabel = 0;
	let caption = '';
	for (let i = link.from; i <= link.to; i++) {
		const [kind, token] = events[i];
		const seen = shown(kind, token);
		if (token.type === 'labelText') inLabel += kind === 'enter' ? 1 : -1;
		else if (inLabel && seen !== undefined) caption += seen;
	}
	return {
		kind: 'embed',
		...target,
		href: parts.href,
		caption: caption.trim() || target.path
	};
}

/**
 * Reads the paragraph whose enter is `events[at]` as an embed when it is a note app's `![[…]]` and nothing
 * else, naming a note or a data file beside the document (embedTarget): `![[Shelf plan]]`,
 * `![[stock.csv|Stock]]`. Undefined for one that stays in the text (an image, a file of another kind);
 * null when the paragraph is no such link, for the other kinds of embed to read.
 */
function wikiEmbedAt(
	events: ReturnType<typeof tokenize>,
	at: number,
	text: string
): MarkdownEmbed | undefined | null {
	const paragraph = events[at][1];
	const embed = events[at + 1];
	if (!embed || embed[0] !== 'enter' || embed[1].type !== 'wikiEmbed')
		return null;
	const written = text
		.slice(paragraph.start.offset, paragraph.end.offset)
		.trim();
	if (text.slice(embed[1].start.offset, embed[1].end.offset) !== written)
		return null;
	let target = '';
	let alias: string | undefined;
	for (let i = at + 2; i < events.length && events[i][1] !== embed[1]; i++) {
		const [kind, token] = events[i];
		if (kind !== 'enter') continue;
		const slice = text.slice(token.start.offset, token.end.offset);
		if (token.type === 'wikiLinkTarget') target = slice;
		else if (token.type === 'wikiLinkAlias') alias = slice;
	}
	const parts = wikiTarget(target);
	if (!parts.file || isWikiImage(parts)) return undefined;
	// The note alone: a heading or a block in it (`#Zone C`, `#^id`) shows the whole note.
	const href = wikiHref({ file: parts.file });
	const found = embedTarget(href);
	if (!found) return undefined;
	return {
		kind: 'embed',
		...found,
		href,
		caption: alias?.trim() || wikiShown(target.split('#')[0])
	};
}

/** Lists the inline tokens whose text a reader doesn't see. */
const HIDDEN = new Set([
	'resource',
	'gfmFootnoteCall',
	'gfmFootnoteDefinitionLabel'
]);

/** Takes the backslash off a cell's escaped pipes, in code too: a table reads them before what is in the cell. */
const withPipes = (s: string) =>
	s.replace(/\\([\\|])/g, (both, c: string) => (c === '|' ? c : both));

/** Holds a table cell: the text a reader sees, and the markdown it was written as. */
interface Cell {
	text: string;
	markdown: string;
}

/** Lists the inline tokens that are text a reader sees; markers, a link's destination and title aren't. */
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
 * Reads the text in order: what lies between tables as markdown, each table as rows of the text its
 * cells show, so sorting and filtering read `GitLens`, not `**GitLens**`. Only a table at the
 * start of its line is lifted out; one inside a list or a quote stays where it is. A fenced block
 * of data at the top (dataFence) that reads as its language is lifted out as that data, and a
 * paragraph at the top that is one link titled `embed` (embedAt) as an embed.
 */
function blocks(
	text: string,
	/** Gives where `text` starts in the file: front matter comes before it. */
	base: number,
	options: ReadOptions
): {
	blocks: MarkdownBlock[];
	layout: BlockLayout[];
	parts: (MarkdownPart[] | undefined)[];
	/** Holds the tokens read, for the HTML to be compiled from (TOKENS). */
	events: ReturnType<typeof tokenize>;
} {
	const shown = shownText(text);
	const out: MarkdownBlock[] = [];
	const layout: BlockLayout[] = [];
	const outParts: (MarkdownPart[] | undefined)[] = [];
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
	/** Counts how deep in the token tree it is: 0 at the top, where each construct is one element. */
	let depth = 0;
	let topType = '';
	/** Collects the text block's top-level elements so far; the table's body rows. */
	let parts: TextRange[] = [];
	/** Collects the same elements, what each is, by where it is in the block's text. */
	let kinds: MarkdownPart[] = [];
	/** Holds the element last begun, or the heading in a block of HTML, while tokens inside it come. */
	let inside:
		| { part: Pick<MarkdownPart, 'text' | 'lang'>; end: number }
		| undefined;
	let rows: TextRange[] = [];
	const part = (type: string, start: number, end: number) => {
		parts.push(at(start, end));
		const p: MarkdownPart = {
			type,
			start: start - from,
			end: end - from
		};
		kinds.push(p);
		inside = { part: p, end };
		const level = levelOf(type, start, end);
		if (level !== undefined) {
			p.level = level;
			p.text = '';
		}
	};
	const levelOf = (type: string, start: number, end: number) => {
		const written = text.slice(start, end);
		if (type === 'atxHeading')
			return /^ {0,3}(#{1,6})/.exec(written)?.[1].length;
		if (type !== 'setextHeading') return undefined;
		return /=\s*$/.test(written) ? 1 : 2;
	};
	/** Holds the block of HTML begun last: what is in it is no part of its own, and no table or data is lifted out. */
	let html: { part: MarkdownPart; end: number; open?: true } | undefined;
	/** Holds where the data block last lifted out ends: the tokens inside it are its own. */
	let dataEnd: number | undefined;
	const events = tokenize(text);
	const starts = new Map(
		textParts(events, text, draws).map((p) => [p.event, p])
	);
	/** Holds the text's link definitions, read when a lone link first asks: a reference may name one below it. */
	let definitions: Map<string, LinkDefinition> | undefined;
	const embeds = text.includes(EMBED_TITLE) || text.includes('![[');
	for (let e = 0; e < events.length; e++) {
		const [kind, token] = events[e];
		const start = token.start.offset;
		const end = token.end.offset;
		// Fed everywhere, in tables or not, so every exit has its enter.
		const seen = shown(kind, token);
		if (kind === 'exit') {
			depth--;
			// A link between notes shows its name as it closes (shownText).
			if (seen === undefined) continue;
			if (table) {
				if (cell) cell.text += seen;
			} else if (inside?.part.text !== undefined && start < inside.end)
				inside.part.text += seen;
			continue;
		}
		// A paragraph sits in a top-level `content` (with any link definitions, which show
		// nothing): it counts as at the top.
		const top =
			depth === 0
			|| (depth === 1 && topType === 'content' && token.type === 'paragraph');
		if (depth === 0) topType = token.type;
		const atTop = depth === 0;
		depth++;
		if (table && start >= table.end) flush();
		const begins = starts.get(e);
		if (begins?.type === 'html') {
			part('html', start, begins.end);
			html = { part: kinds.at(-1)!, end: begins.end, open: begins.open };
			html.part.headings = [];
			continue;
		}
		const inHtml = !!html && start < html.end;
		if (token.type === 'table') {
			const lineStart = text.lastIndexOf('\n', start - 1) + 1;
			// A table inside the text's own HTML (`<details>` around it) stays in it.
			const lifted = !table && lineStart === start && !inHtml;
			if (begins && !lifted && !table) part('table', start, end);
			if (!lifted) continue;
			table = { start, end };
			head = [];
			body = [];
			rows = [];
			continue;
		}
		if (dataEnd !== undefined && start < dataEnd) continue;
		// A fenced block of data at the top is lifted out as the data it holds, as a table is.
		if (atTop && !table && !inHtml && token.type === 'codeFenced') {
			// Its place counts the text before it, which becomes a block as this one is lifted out.
			const place = out.length + (text.slice(from, start).trim() ? 1 : 0);
			const data = dataFence(text.slice(start, end), {
				...options,
				at: ['blocks', place, 'value']
			});
			if (data) {
				lift(data, start, end);
				continue;
			}
		}
		// A table of contents marker alone in its paragraph at the top is lifted out to list the headings.
		if (
			top
			&& !table
			&& !inHtml
			&& token.type === 'paragraph'
			&& contentsAt(events, e, text)
		) {
			lift({ kind: 'contents' }, start, end);
			continue;
		}
		// A link alone in its paragraph at the top, titled `embed`, is lifted out to show its file.
		if (embeds && top && !table && !inHtml && token.type === 'paragraph') {
			const embed = embedAt(
				events,
				e,
				text,
				() => (definitions ??= linkDefinitions(events, text))
			);
			if (embed) {
				lift(embed, start, end);
				continue;
			}
		}
		if (!table) {
			const level = top && inHtml ? levelOf(token.type, start, end) : undefined;
			if (begins && !begins.hidden) part(token.type, start, end);
			else if (level !== undefined) {
				const heading = { level, text: '', start: start - from };
				html!.part.headings!.push(heading);
				inside = { part: heading, end };
			} else if (inside && start < inside.end) {
				const p = inside.part;
				if (p.text !== undefined && seen !== undefined) p.text += seen;
				else if (token.type === 'codeFencedFenceInfo' && p.lang === undefined)
					p.lang = text.slice(start, end);
			}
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
				if (cell) cell.markdown = withPipes(value().trim());
				break;
			default:
				if (cell && seen !== undefined) cell.text += withPipes(seen);
		}
	}
	if (table) flush();
	textBlock(text.length);
	return {
		blocks: out,
		layout,
		parts: outParts,
		events
	};

	/** Puts a block lifted out of the text in its place, the text before it a block of its own. */
	function lift(block: MarkdownBlock, start: number, end: number) {
		textBlock(start);
		layout.push({ range: at(start, end) });
		outParts.push(undefined);
		out.push(block);
		from = end;
		dataEnd = end;
	}

	/** Takes the text from the last table or data block to `end`, if there is any. */
	function textBlock(end: number) {
		const before = text.slice(from, end);
		if (before.trim()) {
			out.push({ kind: 'text', text: before });
			layout.push({
				range: at(from, end),
				parts,
				hidden: [...starts.values()]
					.filter((p) => p.hidden && p.start >= from && p.start < end)
					.map((p) => at(p.start, p.end)),
				...(html?.open && { openHtml: true })
			});
			for (const k of kinds.flatMap((k) => [k, ...(k.headings ?? [])]))
				if (k.text !== undefined) k.text = k.text.trim();
			outParts.push(kinds);
		}
		parts = [];
		kinds = [];
		inside = undefined;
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
		outParts.push(undefined);
		const markup: Record<string, Record<number, string>> = {};
		for (const [row, r] of body.entries())
			r.forEach((c, i) => {
				if (names[i] !== undefined && c.markdown && c.markdown !== shown(c))
					ownOrMade(markup, names[i], () => ({}))[row] = c.markdown;
			});
		const past = body.flatMap((r) =>
			r.slice(names.length).flatMap((c) => c.markdown || [])
		);
		const links = head.map((c) => c.markdown).filter((m) => m.includes(']('));
		out.push({
			kind: 'table',
			...typedRows(
				head.map(shown),
				body.map((r) => r.map(shown)),
				'|',
				{ ...options, at: ['blocks', out.length, 'rows'] }
			),
			markup,
			...(links.length && { links }),
			...(past.length && { past })
		});
		from = t.end;
		table = undefined;
		row = undefined;
		cell = undefined;
	}
}
