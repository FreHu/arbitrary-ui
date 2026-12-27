// Holds what the parts of an exported page's plain copy (plain-page.ts) write with: the room left, what is to
// be said of what they leave out, and a value's text as the page shows it.
import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
import { isPlainObject, reasonOf } from '@arbitrary-ui/core/infer/guards';
import { oneLine, shorten } from '@arbitrary-ui/core/infer/shorten';
import { detectShape, summarize } from '@arbitrary-ui/core/infer/shape';
import { formatValue, type Formatted } from '@arbitrary-ui/core/infer/values';
import { escapeHtml } from '@arbitrary-ui/core/infer/values/escape-html';
import { t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import type { RenderSettings } from '../render/context';
import type { SchemaChecked } from '@arbitrary-ui/core/infer/schema/schema-file';
import { formatCount } from '@arbitrary-ui/core/i18n/intl';
import type { PlainChecks, PlainEmbeds } from './plain-markdown';

/** Limits the plain copy, in bytes: nothing can unpack it, so all of it adds to the file as it is. */
const MAX_BYTES = 200_000;
/** Limits a text in a table's cell: about four lines, so that one long text doesn't set its row far apart. */
const CELL_TEXT = 120;
/** Holds the length from which a cell's text may wrap: a shorter one stays on its line. */
const WRAPS_FROM = 32;

const encoder = new TextEncoder();

/** Says what a part of the copy leaves out of what it shows. */
export type LeftOut = 'goesOn' | 'inside' | 'pictures';

const SAID = {
	goesOn: 'plain.goesOn',
	inside: 'plain.inside',
	pictures: 'plain.pictures'
} as const satisfies Record<LeftOut, string>;

/** Writes a sentence of the page's own, set apart from the document. */
export const aside = (text: string) => `<p class="m">${escapeHtml(text)}</p>`;

/** Writes a sentence on what is wrong with the data. */
export const warned = (text: string) => `<p class="w">${escapeHtml(text)}</p>`;

/** Says how many values break a schema, or why they weren't checked; nothing where none does. */
export function checkedHtml(checked: SchemaChecked): string {
	if ('broken' in checked) {
		const { broken } = checked;
		return broken
			? warned(
					t('structure.breaks', {
						count: broken,
						n: formatCount(broken, uiLanguage())
					})
				)
			: '';
	}
	return warned(
		checked.unchecked === undefined
			? t('schemaUnchecked.lost')
			: t('schemaUnchecked.reason', { message: reasonOf(checked.unchecked) })
	);
}

/** Holds the room left for the copy, and what it comes across that the page's foot says. */
export class PlainWriter {
	#left = MAX_BYTES;
	/** Tells that something found no room: nothing is written after it. */
	full = false;
	/** Tells that a time of day was written, which the zone it is in explains. */
	timed = false;
	/** Tells how far a formula read the clock: its day, or its time too. */
	clockRead?: 'day' | 'moment';
	/** Holds the files the document embeds, by where each shows. */
	readonly embeds: PlainEmbeds;
	/** Holds what checking each of them against its schema came to. */
	readonly checks: PlainChecks;

	/** Says a JSON Schema applies to a file written here whose breaks the copy can't count. */
	schema = false;

	constructor(
		embeds: PlainEmbeds = new Map(),
		checks: PlainChecks = new Map()
	) {
		this.embeds = embeds;
		this.checks = checks;
	}

	/** Gives `html` where there is room for all of it; else nothing, and the copy ends there. */
	take(html: string): string {
		if (this.full) return '';
		const size = encoder.encode(html).length;
		if (size > this.#left) {
			this.full = true;
			return '';
		}
		this.#left -= size;
		return html;
	}

	/** Tells whether there is room for `html`. */
	fits = (html: string): boolean => encoder.encode(html).length <= this.left;

	/** Holds the bytes still free. */
	get left(): number {
		return this.full ? 0 : this.#left;
	}
}

/** Says what was left out, a sentence each. */
export const said = (out: ReadonlySet<LeftOut>): string =>
	out.size
		? aside(
				(Object.keys(SAID) as LeftOut[])
					.filter((k) => out.has(k))
					.map((k) => t(SAID[k]))
					.join(' ')
			)
		: '';

/** Holds a value's text as the page shows it, and where it leads. */
export interface Shown {
	text: string;
	href?: string;
	/** Marks what stands for no value, faint as on the page: `null`, `""`, `[]`, `·`. */
	faint?: boolean;
}

/** Picks an address a click may follow: the web, a mail, a phone. Any other stays text. */
export const followed = (href: string | undefined) =>
	href && /^(?:https?:|mailto:|tel:)/i.test(href) ? href : undefined;

/** Gives a formatted value's text, and notes what it stands for. */
function formattedText(w: PlainWriter, f: Formatted, out: Set<LeftOut>): Shown {
	if (f.kind === 'image') out.add('pictures');
	if (f.moment?.time) w.timed = true;
	return {
		text: f.text,
		href: followed(f.href),
		faint: f.kind === 'null' || !!f.hidden
	};
}

/** Lists the shapes whose values show on one line, joined. */
const JOINED = new Set(['chips', 'numbers', 'tuples']);

/**
 * Gives the text of a value that shows on a line: a plain one, an amount, a short list of plain ones.
 * Undefined for a list or an object that shows its own lines.
 */
export function inlineText(
	w: PlainWriter,
	s: RenderSettings,
	o: {
		value: unknown;
		key: string | undefined;
		parent: unknown;
		options: FieldOptions | undefined;
		out: Set<LeftOut>;
	}
): Shown | undefined {
	const { value, key, parent, options, out } = o;
	const { kind } = detectShape(value, key);
	if (JOINED.has(kind))
		return {
			text: (value as unknown[])
				.map((x) =>
					Array.isArray(x) ? `[${x.map(String).join(', ')}]` : String(x)
				)
				.join(', ')
		};
	if (kind === 'empty')
		return { text: Array.isArray(value) ? '[]' : '{}', faint: true };
	if (kind === 'ref')
		return { text: summarize(value, undefined, s.format.locale) };
	if (kind !== 'primitive' && kind !== 'money') return undefined;
	return formattedText(
		w,
		formatValue(key, value, parent, s.format, options),
		out
	);
}

/** Writes a text, as a link where it has somewhere to lead, faint where it stands for no value. */
export function linked({ text, href, faint }: Shown): string {
	const html = escapeHtml(text);
	if (href) return `<a href="${escapeHtml(href)}">${html}</a>`;
	return faint ? `<i>${html}</i>` : html;
}

/** Writes the cell of a comparison whose side lacks the field. */
export const missingCell = () =>
	`<td><i>${escapeHtml(t('common.missing'))}</i></td>`;

/** Writes a table's cell. */
export function cellHtml(
	w: PlainWriter,
	s: RenderSettings,
	o: {
		value: unknown;
		/** Formats a plain value as its column does. */
		formatted: (v: unknown) => Formatted;
		key: string;
		numeric: boolean;
		out: Set<LeftOut>;
		/** Holds what a changed value was, and formats it as its own item says: the currency may have changed too. */
		was?: { value: unknown; formatted: (v: unknown) => Formatted };
		/** The table is a comparison: a cell of several words may wrap, as a changed one does. */
		compared?: boolean;
	}
): string {
	const { value, out } = o;
	/** Gives a value on one line, cut where it is long. */
	const lineOf = (v: unknown, formatted: typeof o.formatted): Shown => {
		// As the page marks a value the item doesn't have; null and an empty text show as themselves.
		if (v === undefined)
			return o.was ? { text: '—' } : { text: '·', faint: true };
		let shown: Shown;
		if (Array.isArray(v) || isPlainObject(v)) {
			const inline = inlineText(w, s, {
				value: v,
				key: o.key,
				parent: undefined,
				options: undefined,
				out
			});
			if (!inline) out.add('inside');
			shown = inline ?? { text: summarize(v, undefined, s.format.locale) };
		} else shown = formattedText(w, formatted(v), out);
		const line = oneLine(shown.text);
		const text = shorten(line, CELL_TEXT);
		if (text !== line) out.add('goesOn');
		return { ...shown, text };
	};
	const now = lineOf(value, o.formatted);
	const was = o.was && lineOf(o.was.value, o.was.formatted);
	const length = now.text.length + (was?.text.length ?? 0);
	const classes = [
		o.numeric ? 'n' : length > WRAPS_FROM && 'l',
		o.compared && (was || /\s/.test(now.text)) && 'c'
	].filter(Boolean);
	const cls = classes.length ? ` class="${classes.join(' ')}"` : '';
	// The arrow stays by the old value, so where the two don't fit side by side, the new one goes under it.
	const html = was
		? `<s>${escapeHtml(was.text)}</s>&nbsp;→ ${linked(now)}`
		: linked(now);
	return `<td${cls}>${html}</td>`;
}
