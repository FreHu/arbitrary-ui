// Masks a document's values as its `mask` options say, in the value itself rather than in how
// it's drawn: what's masked is then masked everywhere downstream, in search, copies, charts and
// exported pages, which carry the document as JSON.
import { mapChildren } from '../children';
import {
	cutShortBase64Json,
	parseBase64Json,
	parseJwt
} from '../formats/encoded';
import { repairCutJson } from '../formats/cut-json';
import { isPlainObject, valueAt } from '../guards';
import { parseJsonString, stringify } from '../json';
import { MarkdownDoc, type MarkdownBlock } from '../markdown';
import { placeBlockOptions } from '../markdown/markdown-options';
import {
	parsePattern,
	resolveOptions,
	type AuiOptions,
	type Mask,
	type Path
} from '../aui';
import { isEmpty, maskOne, REDACTED } from './mask-one';
import { writtenAt } from './written-digits';

export { maskOne, REDACTED };

/**
 * Keeps a markdown table's markup only for cells no mask changed: a masked cell's (`[ann@x.com](mailto:…)`)
 * would carry the value its mask hides into exports and copies.
 */
function markupLeft(
	{ markup, rows }: Extract<MarkdownBlock, { kind: 'table' }>,
	masked: Record<string, unknown>[]
): Record<string, Record<number, string>> {
	const left: Record<string, Record<number, string>> = {};
	for (const [column, cells] of Object.entries(markup)) {
		const kept = Object.entries(cells).filter(
			([row]) => rows[Number(row)]?.[column] === masked[Number(row)]?.[column]
		);
		if (kept.length) left[column] = Object.fromEntries(kept);
	}
	return left;
}

/**
 * Opens a text that holds JSON, as the app shows it: as it is, as base64 or cut short, or a JSON Web Token's
 * payload and header. `plain`: it can be written back as JSON. Undefined for any other text.
 */
export function openedText(
	s: string
): { parts: unknown[]; plain: boolean } | undefined {
	const plain = parseJsonString(s);
	if (plain !== undefined) return { parts: [plain], plain: true };
	const jwt = parseJwt(s);
	if (jwt) return { parts: [jwt.payload, jwt.header], plain: false };
	const value =
		parseBase64Json(s) ?? repairCutJson(cutShortBase64Json(s) ?? s)?.value;
	return value === undefined ? undefined : { parts: [value], plain: false };
}

/**
 * Tells apart the values of one comparison that look the same once masked: `••••••••`, `•••••••• (2)`. So a
 * value that changed reads as changed, and one that didn't as the same, without showing either. Values are
 * numbered field by field, wherever their items stand.
 */
class Scope {
	/** Holds the place of the comparison: its sides are a level below. */
	readonly #depth: number;
	readonly #seen = new Map<string, string[]>();

	constructor(depth: number) {
		this.#depth = depth;
	}

	/** Numbers `mask`, what shows for `value` at `path`, where another value there has the same. */
	numbered(value: string, mask: string, path: Path): string {
		const field = path
			.slice(this.#depth + 1)
			.map((p) => (typeof p === 'number' ? '*' : p));
		const key = [...field, mask].join('\u0000');
		const seen = this.#seen.get(key) ?? [];
		this.#seen.set(key, seen);
		let n = seen.indexOf(value);
		if (n < 0) n = seen.push(value) - 1;
		return n ? `${mask} (${n + 1})` : mask;
	}
}

/** Lists what a Parquet file's column summary tells of a column's values. */
const TELLS = ['min', 'max', 'values'];

/** Finds the key an opened Parquet file has its column summary under (the parquet plugin's), beside its rows. */
export const summaryKey = (v: unknown) =>
	['parquet columns', 'columns'].find((k) => {
		const s = isPlainObject(v) ? v[k] : undefined;
		return Array.isArray(s) && isPlainObject(s[0]) && 'column' in s[0];
	});

/**
 * Returns `value` with every value a `mask` option covers replaced, a list or object whole: the whole document
 * under a mask on `$`. An empty value (null, missing, '') stays empty, as it hides nothing. A new value where anything is masked;
 * `value` itself, untouched, where nothing is. `path`: where `value` sits in the document the
 * options name, when it is a part selected from one. `compares` tells where an object's values are the
 * sides of a comparison, whose masked values are told apart (Scope). `onmasked` hears of each value masked.
 */
export function maskValue(
	value: unknown,
	auiOptions: AuiOptions | undefined,
	path: Path = [],
	compares: (value: unknown, path: Path) => boolean = () => false,
	onmasked?: () => void
): unknown {
	if (!auiOptions) return value;
	if (auiOptions.$?.mask) {
		if (isEmpty(value)) return value;
		onmasked?.();
		// Of a part of it no mask's end or start shows: it belongs to the whole.
		return path.length ? REDACTED : maskOne(value, auiOptions.$.mask);
	}
	// A markdown file's blocks named in the options (`$.blocks.sales`) are masked at their places.
	if (value instanceof MarkdownDoc)
		auiOptions = placeBlockOptions(auiOptions, value);
	const names = new Set<string>();
	let byPath = false;
	for (const [pattern, fieldOptions] of Object.entries(auiOptions)) {
		if (!fieldOptions.mask) continue;
		const segments = parsePattern(pattern);
		// `$.email`, not `$[]` or `$[0]`.
		if (segments?.length === 1 && !/^(?:[$*]|\d+)$/.test(segments[0]))
			names.add(segments[0]);
		else byPath = true;
	}
	if (!names.size && !byPath) return value;

	const maskAt = (path: Path): Mask | undefined => {
		const last = path[path.length - 1];
		if (!byPath && !(typeof last === 'string' && names.has(last)))
			return undefined;
		return resolveOptions(auiOptions, path)?.mask;
	};
	let scope: Scope | undefined;
	const walk = (
		v: unknown,
		path: (string | number)[],
		depth: number
	): unknown => {
		if (depth > 500) return v;
		if (v instanceof MarkdownDoc) return markdown(v, path, depth);
		const outer = scope;
		if (!scope && compares(v, path)) scope = new Scope(path.length);
		const out = mapChildren(v, (x, k) =>
			visit(x, [...path, k], depth, writtenAt(v, k))
		);
		scope = outer;
		return summaryMasked(v, out, path, depth);
	};
	/** Takes a masked column's values out of the summary of a Parquet file `v`, given `out`, `v` with its rows masked. */
	const summaryMasked = (
		v: unknown,
		out: unknown,
		path: Path,
		depth: number
	) => {
		const key = summaryKey(v);
		const rowsKey = key && Object.keys(v as object).find((k) => k !== key);
		if (!rowsKey) return out;
		const rows = valueAt(v, [rowsKey]);
		const hides = (i: number) => {
			const column = String(valueAt(v, [key, i, 'column']));
			const masks = (x: unknown) =>
				visit(x, [...path, rowsKey, 0, column], depth) !== x;
			return (
				// The footer tells of rows that weren't read, too.
				TELLS.some((k) => masks(valueAt(v, [key, i, k])))
				|| (Array.isArray(rows)
					&& rows.some(
						(_, n) =>
							valueAt(rows, [n, column]) !== valueAt(out, [rowsKey, n, column])
					))
			);
		};
		return mapChildren(out, (part, k) =>
			k !== key
				? part
				: mapChildren(part, (s, i) =>
						isPlainObject(s) && hides(Number(i))
							? Object.fromEntries(
									Object.entries(s).filter(([name]) => !TELLS.includes(name))
								)
							: s
					)
		);
	};
	/**
	 * Masks a block the options name whole (`$.blocks[2]`), or a text one by its text: as one of text, or a data block
	 * of its kind. Undefined for a block no mask names so.
	 */
	const blockMasked = (
		b: MarkdownBlock,
		at: (string | number)[]
	): MarkdownBlock | undefined => {
		const field = b.kind === 'table' ? 'rows' : 'text';
		const named =
			maskAt(at)
			?? (b.kind === 'table' || b.kind === 'text'
				? maskAt([...at, field])
				: undefined);
		if (!named || b.kind === 'contents') return undefined;
		if (b.kind === 'data')
			return { ...b, value: REDACTED, comments: undefined };
		return { kind: 'text', text: REDACTED };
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
			const whole = byPath && blockMasked(b, at);
			if (whole) {
				changed = true;
				onmasked?.();
				return whole;
			}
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
				return { ...b, rows, markup: markupLeft(b, rows) };
			}
			return b;
		});
		return changed ? new MarkdownDoc(frontMatter, blocks) : doc;
	};
	const visit = (
		v: unknown,
		path: (string | number)[],
		depth: number,
		written?: string
	): unknown => {
		const mask = path.length ? maskAt(path) : undefined;
		if (mask) {
			if (isEmpty(v)) return v;
			onmasked?.();
			const shown = maskOne(v, mask);
			return scope?.numbered(written ?? stringify(v), shown, path) ?? shown;
		}
		// A field inside a text of JSON is masked as any other: the app opens such a text.
		const opened = typeof v === 'string' ? openedText(v) : undefined;
		if (opened) {
			const shown = opened.parts.map((x) => walk(x, path, depth + 1));
			if (shown.every((x, i) => x === opened.parts[i])) return v;
			if (opened.plain) return stringify(shown[0]);
			return scope?.numbered(v as string, REDACTED, path) ?? REDACTED;
		}
		return walk(v, path, depth + 1);
	};
	// A part from inside a value masked whole (`$.users[0].card.number` under a mask on `card`)
	// is redacted with it: selecting it mustn't show what the mask hides.
	for (let i = 1; i < path.length; i++)
		if (maskAt(path.slice(0, i))) return isEmpty(value) ? value : REDACTED;
	return visit(value, [...path], 0);
}
