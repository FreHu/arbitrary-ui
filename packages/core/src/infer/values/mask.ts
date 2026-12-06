// Masks a document's values as its `mask` options say, in the value itself rather than in how
// it's drawn: what's masked is then masked everywhere downstream, in search, copies, charts and
// exported pages, which carry the document as JSON.
import { mapChildren } from '../children';
import { MarkdownDoc, type MarkdownBlock } from '../markdown';
import { placeBlockOptions } from '../markdown/markdown-options';
import {
	parsePattern,
	resolveOptions,
	type AuiOptions,
	type Mask,
	type Path
} from '../aui';

/**
 * Holds what a redacted value becomes: always the same length, so the mask says nothing of the
 * value's own (a 4-digit PIN and a 40-character key look alike).
 */
export const REDACTED = '••••••••';

const ALNUM = /[\p{L}\p{N}]/u;

/** Gives a quarter of the letters and digits, at most 4: a card or IBAN shows 4, a short code next to none. */
const shown = (n: number) => Math.min(4, Math.floor(n / 4));

/**
 * Turns a value into `•••• •••• •••• 4242`: the last letters and digits kept (see shown), the rest bulleted, the
 * separators where they were, so the value is still recognizable by its end and its layout. Bullets count
 * as characters, so masking the result again changes nothing (an export masks what the app masked).
 */
function keepEnd(s: string): string {
	const chars = [...s];
	let keep = shown(chars.filter((c) => c === '•' || ALNUM.test(c)).length);
	for (let i = chars.length - 1; i >= 0; i--)
		if (ALNUM.test(chars[i])) {
			if (keep > 0) keep--;
			else chars[i] = '•';
		}
	return chars.join('');
}

/** Matches a secret's kind, as services write it before the secret: `sk_live_`, `ghp_`, `xoxb-`. */
const SECRET_KIND = /^(?:[A-Za-z]{1,12}[_-])+/;

/**
 * Turns a secret into `sk_live_51Hx…`: the kind of secret and its first few characters (see shown), then a fixed
 * ending, so which key it is shows and how long it is doesn't. Without a kind, just the first few. A value
 * already ending so is one masked before, and stays as it is.
 */
function keepPrefix(s: string): string {
	if (s.endsWith('…')) return s;
	const kind = SECRET_KIND.exec(s)?.[0] ?? '';
	const body = [...s.slice(kind.length)];
	return `${kind}${body.slice(0, shown(body.length)).join('')}…`;
}

/** Turns an email into `j•••@example.com`: the first letter and the domain; anything else that isn't an email is redacted. */
function keepEmail(s: string): string {
	const at = s.lastIndexOf('@');
	if (at < 1 || at === s.length - 1) return REDACTED;
	return `${[...s][0]}•••${s.slice(at)}`;
}

/**
 * Keeps a markdown table's markup only for cells whose text is still in the rows. The markup is keyed
 * by the cell's original text (`ann@x.com` → `[ann@x.com](mailto:…)`), so a masked cell's entry would
 * carry the value its mask hides into exports and copies.
 */
function markupLeft(
	markup: Record<string, Record<string, string>>,
	rows: Record<string, unknown>[]
): Record<string, Record<string, string>> {
	const left: Record<string, Record<string, string>> = {};
	for (const [column, cells] of Object.entries(markup)) {
		const texts = new Set(rows.map((r) => String(r[column])));
		const kept = Object.entries(cells).filter(([text]) => texts.has(text));
		if (kept.length) left[column] = Object.fromEntries(kept);
	}
	return left;
}

/** Masks one value as its mask says; not for an empty one, which hides nothing. */
export function maskOne(v: unknown, mask: Mask): string {
	const s =
		typeof v === 'string' || typeof v === 'number' || typeof v === 'bigint'
			? String(v)
			: undefined;
	// A list or object, a boolean: there's no end or prefix to keep of it.
	if (s === undefined || mask === 'redact') return REDACTED;
	if (mask === 'ends') return keepEnd(s);
	if (mask === 'prefix') return keepPrefix(s);
	return keepEmail(s);
}

/**
 * Returns `value` with every value a `mask` option covers replaced, a list or object whole; an empty value
 * (null, missing, '') stays empty, as it hides nothing. A new value where anything is masked;
 * `value` itself, untouched, where nothing is. `path`: where `value` sits in the document the
 * options name, when it is a part selected from one.
 */
export function maskValue(
	value: unknown,
	auiOptions: AuiOptions | undefined,
	path: Path = []
): unknown {
	if (!auiOptions) return value;
	// A markdown file's blocks named in the options (`$.blocks.sales`) are masked at their places.
	if (value instanceof MarkdownDoc)
		auiOptions = placeBlockOptions(auiOptions, value);
	const names = new Set<string>();
	let byPath = false;
	for (const [pattern, fieldOptions] of Object.entries(auiOptions)) {
		if (!fieldOptions.mask) continue;
		const segments = parsePattern(pattern);
		if (segments?.length === 1 && segments[0] !== '$') names.add(segments[0]);
		else byPath = true;
	}
	if (!names.size && !byPath) return value;

	const maskAt = (path: Path): Mask | undefined => {
		const last = path[path.length - 1];
		if (!byPath && !(typeof last === 'string' && names.has(last)))
			return undefined;
		return resolveOptions(auiOptions, path)?.mask;
	};
	const walk = (
		v: unknown,
		path: (string | number)[],
		depth: number
	): unknown => {
		if (depth > 500) return v;
		if (v instanceof MarkdownDoc) return markdown(v, path, depth);
		return mapChildren(v, (x, k) => visit(x, [...path, k], depth));
	};
	/**
	 * Masks a markdown file's data where the options name it: its front matter, a data block's value,
	 * a table's rows (`$.blocks[3].value[].email`). The text around them has no paths to mask.
	 */
	const markdown = (
		doc: MarkdownDoc,
		path: (string | number)[],
		depth: number
	): MarkdownDoc => {
		const frontMatter = visit(doc.frontMatter, [...path, 'frontMatter'], depth);
		let changed = frontMatter !== doc.frontMatter;
		const blocks = doc.blocks.map((b, i): MarkdownBlock => {
			const at = [...path, 'blocks', i];
			if (b.kind === 'data') {
				const value = visit(b.value, [...at, 'value'], depth);
				if (value === b.value) return b;
				changed = true;
				return { ...b, value };
			}
			if (b.kind === 'table') {
				const rows = visit(b.rows, [...at, 'rows'], depth) as typeof b.rows;
				if (rows === b.rows) return b;
				changed = true;
				return { ...b, rows, markup: markupLeft(b.markup, rows) };
			}
			return b;
		});
		return changed ? new MarkdownDoc(frontMatter, blocks) : doc;
	};
	const visit = (
		v: unknown,
		path: (string | number)[],
		depth: number
	): unknown => {
		const mask = path.length ? maskAt(path) : undefined;
		if (mask)
			return v === null || v === undefined || v === '' ? v : maskOne(v, mask);
		return walk(v, path, depth + 1);
	};
	// A part from inside a value masked whole (`$.users[0].card.number` under a mask on `card`)
	// is redacted with it: selecting it mustn't show what the mask hides.
	for (let i = 1; i < path.length; i++)
		if (maskAt(path.slice(0, i)))
			return value === null || value === undefined || value === ''
				? value
				: REDACTED;
	return visit(value, [...path], 0);
}
