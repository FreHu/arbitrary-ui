// Writes a markdown file of an exported page's plain copy (plain-page.ts): its text as HTML, its tables, its
// data and the files it embeds as values. The text's own HTML shows as written: nothing here can clean it.
import { masked, readied } from '@arbitrary-ui/core/infer/as-shown';
import { type Path, optionsAt } from '@arbitrary-ui/core/infer/aui';
import { stringify } from '@arbitrary-ui/core/infer/json';
import type { SchemaChecked } from '@arbitrary-ui/core/infer/schema/schema-file';
import {
	markdownDocHtml,
	markdownHeadings,
	markdownHtml,
	MarkdownDoc,
	type MarkdownBlock,
	type MarkdownHeading,
	type MarkdownHtmlOptions
} from '@arbitrary-ui/core/infer/markdown';
import { headingAnchors } from '@arbitrary-ui/core/infer/markdown/heading-anchors';
import {
	escapeHtml,
	unescapeHtml
} from '@arbitrary-ui/core/infer/values/escape-html';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	leftOutUnderMasks,
	schemaNote
} from '@arbitrary-ui/core/input/schema-note';
import { type RenderSettings } from '../render/context';
import {
	contentsTree,
	embedShift,
	levelAbove,
	opensWithHeading,
	type ContentsNode
} from '../render/markdown/markdown-contents';
import { overEmbed, type EmbedState } from '../render/markdown/markdown-embed';
import { drawnFence, markdownWords } from '../render/markdown/markdown-words';
import { count } from './plain-table';
import type { PlainValue } from './plain-value';
import { aside, checkedHtml, followed, type PlainWriter } from './plain-writer';

/** Holds the files a markdown page embeds, as read, by where each shows (pathKey). */
export type PlainEmbeds = ReadonlyMap<string, EmbedState>;

/**
 * Holds what checking each embedded file against its schema came to, by where it shows (embedKey). One with a
 * schema that isn't among them has a masked value, which may be one that breaks it.
 */
export type PlainChecks = ReadonlyMap<string, SchemaChecked>;

/** Names a place, for PlainEmbeds and PlainChecks. */
export const embedKey = (path: Path) => stringify(path);

type Block<K extends MarkdownBlock['kind']> = Extract<
	MarkdownBlock,
	{ kind: K }
>;

/** Holds what writing a document's blocks goes by. */
interface Context {
	w: PlainWriter;
	s: RenderSettings;
	embeds: PlainEmbeds;
	/** Writes a value a block holds. */
	value: (s: RenderSettings, p: PlainValue) => string;
	doc: MarkdownDoc;
	path: Path;
	/** Marks a file another embeds: its own embeds stay links. */
	embedded: boolean;
}

const HEADING = /<h([1-6])>([\s\S]*?)<\/h\1>/g;
const IMG = /<img\b[^>]*>/g;
const LINK = /<a\b[^>]*>/g;
/** Matches the frame the viewer's buttons need around a code block. */
const CODE_BOX =
	/<div class="code-box"><div class="code-frame">(<pre[\s\S]*?<\/pre>)<\/div><\/div>/g;
/** Matches a footnote's number in the text, which is no part of a heading's name. */
const NOTE_NUMBER = /<sup><a\b[^>]*\bdata-footnote-ref\b[^>]*>.*?<\/a><\/sup>/g;
/** Matches a tag of colored code: a `<` of the text is escaped. */
const COLOR = /<\/?span\b[^>]*>/g;

/** Reads an attribute of a tag micromark wrote. */
const attribute = (tag: string, name: string) => {
	const value = new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
	return value === undefined ? undefined : unescapeHtml(value);
};

/** Gives the text of a piece of HTML. */
const textOf = (html: string) => unescapeHtml(html.replace(/<[^>]*>/g, ''));

/** Names a picture, which the copy doesn't hold: by what it shows, else by its file. */
function pictureHtml(tag: string): string {
	const alt = attribute(tag, 'alt')?.trim();
	const src = attribute(tag, 'src') ?? '';
	const file = src.startsWith('data:') ? '' : src;
	const name = alt && file ? `${alt} (${file})` : alt || file;
	return `<span class="m">${escapeHtml(t('plain.picture', { name: name || '…' }))}</span>`;
}

/**
 * Gives markdown's HTML as the copy can hold it: pictures by name, headings links reach, links that lead
 * somewhere from any place, code without its colors. `anchors` gives each heading's, in order.
 */
function settled(
	html: string,
	prefix: string,
	reached: ReadonlySet<string>,
	anchors: string[]
): string {
	return html
		.replace(CODE_BOX, (_, pre: string) => pre.replace(COLOR, ''))
		.replace(IMG, pictureHtml)
		.replace(HEADING, (_, level: string, text: string) => {
			const id = escapeHtml(prefix + (anchors.shift() ?? ''));
			return `<h${level} id="${id}">${text}</h${level}>`;
		})
		.replace(LINK, (tag) => {
			const href = attribute(tag, 'href') ?? '';
			// What a screen reader says of a footnote's links: the way back shows only an arrow.
			const said = ['id', 'aria-label', 'aria-describedby'].flatMap((name) => {
				const own = attribute(tag, name);
				return own === undefined ? [] : [` ${name}="${escapeHtml(own)}"`];
			});
			const own = said.join('');
			if (href.startsWith('#')) {
				let anchor = href.slice(1);
				try {
					anchor = decodeURIComponent(anchor);
				} catch {
					// Not encoded: as it is written.
				}
				// A footnote's link has its prefix already.
				const to = reached.has(anchor) ? prefix + anchor : anchor;
				return `<a${own} href="#${escapeHtml(to)}">`;
			}
			// A file beside the document isn't beside the page: its name stays, as text.
			const to = followed(href);
			return to ? `<a${own} href="${escapeHtml(to)}">` : `<a${own}>`;
		});
}

/** Writes a table of contents: the headings, nested as they are in the text. */
function contentsHtml(
	w: PlainWriter,
	headings: MarkdownHeading[],
	anchors: readonly string[],
	prefix: string
): string {
	const list = (nodes: ContentsNode[]): string =>
		nodes.length
			? `<ul>${nodes
					.map(
						({ i, under }) =>
							`<li><a href="#${escapeHtml(prefix + anchors[i])}">${escapeHtml(headings[i].text)}</a>${list(under)}</li>`
					)
					.join('')}</ul>`
			: '';
	return w.take(list(contentsTree(headings)));
}

/** Writes a block of data, read as its file would be: with a document of its own for references. */
function dataHtml(c: Context, value: unknown, table: boolean, path: Path) {
	const doc = readied(value);
	const s: RenderSettings = { ...c.s, root: doc.value, ids: doc.ids };
	const given = optionsAt(s, path);
	return c.value(s, {
		value: doc.value,
		path,
		options:
			table && (!given?.view || given.view === 'auto')
				? { ...given, view: 'table' }
				: (given ?? {})
	});
}

/** Says what breaks the schema of the file shown `at` a place, as far as that is known. */
function embedCheckHtml(w: PlainWriter, at: Path): string {
	const checked = w.checks.get(embedKey(at));
	if (checked) return checkedHtml(checked);
	w.schema = true;
	return '';
}

/** Writes an embedded file: under its caption what it holds, or why it doesn't show. */
function embedHtml(c: Context, block: Block<'embed'>, i: number): string {
	const { w, path } = c;
	const at = [...path, 'blocks', i, 'value'];
	const name = block.caption;
	const line = (text: string) => w.take(`<p>${escapeHtml(text)}</p>`);
	if (c.embedded) return line(name);
	const read = c.embeds.get(embedKey(at)) ?? { kind: 'missing' };
	switch (read.kind) {
		case 'data':
		case 'markdown': {
			const { beside } = read;
			const s: RenderSettings = {
				...c.s,
				auiOptions: overEmbed(read.options, c.s),
				schemaOptions: { ...beside.schemaOptions, ...c.s.schemaOptions }
			};
			const shown = masked(
				masked(read.kind === 'data' ? read.value : read.doc, beside.masks),
				c.s.auiOptions,
				at
			);
			const inner = { ...c, s, path: at };
			const breaks =
				read.kind === 'data' && beside.schema?.trim()
					? embedCheckHtml(w, at)
					: '';
			if (shown instanceof MarkdownDoc) {
				const caption = opensWithHeading(shown) ? '' : line(name);
				const shift = embedShift(levelAbove(c.doc, i), shown);
				return (
					caption
					+ documentHtml({ ...inner, doc: shown, embedded: true }, shift)
				);
			}
			const part =
				read.kind === 'data' && read.part
					? aside(
							t('app.partShown', {
								n: count(read.part.shown),
								count: read.part.shown,
								total: count(read.part.total)
							})
						)
					: '';
			const left = leftOutUnderMasks(
				leftOutUnderMasks(read.read.schema, beside.masks),
				c.s.auiOptions,
				at
			);
			const unchecked = left
				? aside(schemaNote({ ...left, saveAs: undefined }))
				: '';
			const table = read.kind === 'data' && !!read.table;
			return (
				line(name)
				+ part
				+ unchecked
				+ breaks
				+ dataHtml(inner, shown, table, at)
			);
		}
		case 'large':
			return line(t('value.markdownEmbedTooLarge', { name }));
		case 'slow':
			return line(t('value.markdownEmbedSlow', { name }));
		case 'unreadableKind':
			return line(t('value.markdownEmbedKind', { name }));
		case 'failed':
			return line(t('value.markdownEmbedUnreadable', { name }));
		case 'missing':
		case 'loading':
			return line(t('value.markdownEmbedMissing', { name }));
		case 'self':
			return line(name);
		default:
			return read satisfies never;
	}
}

/** Writes a text as far as there is room: whole, or up to the last paragraph that fits, and the copy ends. */
function textHtml(
	w: PlainWriter,
	html: string,
	text: string,
	shorter: (text: string) => string
): string {
	if (w.fits(html)) return w.take(html);
	for (let size = w.left; size > 200; size = Math.floor(size * 0.7)) {
		const end = text.lastIndexOf('\n\n', size);
		if (end <= 0) break;
		const start = shorter(text.slice(0, end));
		if (!w.fits(start)) continue;
		const out = w.take(start);
		w.full = true;
		return out;
	}
	return w.take(html);
}

/** Writes a markdown document, its headings `shift` levels deeper. */
function documentHtml(c: Context, shift: number): string {
	const { w, s, doc, path } = c;
	// Its own prefix: no name in the text can be that of an element of the page.
	const prefix = `plain-${path.length ? `${path.join('-')}-` : ''}`;
	const options: MarkdownHtmlOptions = {
		...markdownWords(),
		// A dot is in no heading's name: a heading called "fn-1" has another id than the footnote.
		idPrefix: `${prefix}.`,
		headingShift: shift,
		fence: (lang) => {
			const kind = drawnFence(lang);
			return kind === undefined
				? undefined
				: { caption: t('plain.drawnFence', { kind }) };
		}
	};
	const { blocks, footnotes } = markdownDocHtml(doc, options);
	const names = blocks.flatMap((html) =>
		[...(html ?? '').matchAll(HEADING)].map(([, , text]) =>
			textOf(text.replace(NOTE_NUMBER, ''))
		)
	);
	const anchors = headingAnchors(names);
	const reached = new Set(anchors);
	const left = [...anchors];
	const settle = (html: string) => settled(html, prefix, reached, left);
	const { frontMatter, frontMatterError: broken } = doc;
	const front =
		frontMatter === undefined || frontMatter === null
			? ''
			: (broken ? `<pre class="w">${escapeHtml(broken)}</pre>` : '')
				+ c.value(s, {
					value: frontMatter,
					path: [...path, 'frontMatter'],
					options: broken ? { format: 'code' } : undefined
				});
	const written = doc.blocks.map((b, i): string => {
		if (w.full) return '';
		switch (b.kind) {
			case 'text': {
				const again = [...left];
				return textHtml(w, settle(blocks[i] ?? ''), b.text, (text) =>
					settled(markdownHtml(text, options), prefix, reached, [...again])
				);
			}
			case 'table': {
				const at = [...path, 'blocks', i, 'rows'];
				const given = optionsAt(s, at);
				return c.value(s, {
					value: b.rows,
					path: at,
					options:
						given?.view && given.view !== 'auto'
							? given
							: { ...given, view: 'table' }
				});
			}
			case 'data': {
				const at = [...path, 'blocks', i, 'value'];
				if (b.value instanceof MarkdownDoc)
					return documentHtml(
						{ ...c, doc: b.value, path: at, embedded: true },
						embedShift(levelAbove(doc, i), b.value)
					);
				return (
					(b.schema ? embedCheckHtml(w, at) : '')
					+ dataHtml(c, b.value, !!b.table, at)
				);
			}
			case 'embed':
				return embedHtml(c, b, i);
			case 'contents': {
				const headings = markdownHeadings(doc);
				return contentsHtml(
					w,
					headings,
					headingAnchors(headings.map((h) => h.text)),
					prefix
				);
			}
			default:
				return b satisfies never;
		}
	});
	return (
		front + written.join('') + (footnotes ? w.take(settle(footnotes)) : '')
	);
}

/** Writes a markdown file that is the document, or a value in it. */
export const plainMarkdown = (c: Omit<Context, 'embedded'>): string =>
	documentHtml({ ...c, embedded: false }, 0);
