import {
	base64ToBytes,
	bytesToBase64
} from '@arbitrary-ui/core/infer/formats/base64';
import { escapeHtml } from '@arbitrary-ui/core/infer/values/escape-html';
import type { AuiOptions, Path } from '@arbitrary-ui/core/infer/aui';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import { masked } from '@arbitrary-ui/core/infer/as-shown';
import { resolvedLanguage } from '@arbitrary-ui/core/i18n/index';
import type { ViewerSettings } from '@arbitrary-ui/viewer/types';
import { withoutFonts, withUsedFonts } from './fonts';

/**
 * Describes what an exported page shows: what the app showed of the document (exportedPart: the part the
 * select option found, masked), and how the app was showing it. The value
 * rather than the text, so the page needs no parser for YAML, CSV or logs; integers beyond 2^53
 * stay exact (written bare, read back by parseJson). `catalogs` holds the one language shown.
 */
export interface ExportedDoc extends ViewerSettings {
	title: string;
	/** Names the file the document was read from (`orders.csv`, `a + b` for a comparison), printed under it. */
	fileName?: string;
	value: unknown;
	/** Says where `value` sits in the document it was selected from; unset, it is the document, or a list of matches. */
	path?: Path;
	/** Marks that the value was read from a log (see Preview's `log`). */
	log?: boolean;
	/** Marks that the value is a markdown file's parts (MarkdownDoc), which JSON carries as a plain object. */
	markdown?: boolean;
	/** Lists where `value` holds Infinity or NaN, which JSON writes as null, to put back after reading. */
	nonFinite?: NonFinite[];
}

/**
 * Is `true` when every value of T survives JSON.stringify and JSON.parse as itself: no Map, Set,
 * Date, RegExp, function or BigInt anywhere in it. page.spec.ts holds ExportedDoc's settings to it.
 */
export type JsonSafe<T> = false extends JsonSafeEach<T> ? false : true;
type JsonSafeEach<T> = T extends string | number | boolean | null | undefined
	? true
	: T extends readonly (infer U)[]
		? JsonSafe<U>
		: T extends
					| ((...args: never[]) => unknown)
					| Date
					| RegExp
					| Map<unknown, unknown>
					| Set<unknown>
					| bigint
					| symbol
			? false
			: T extends object
				? false extends { [K in keyof T]-?: JsonSafe<T[K]> }[keyof T]
					? false
					: true
				: false;

/** Locates a non-finite number (YAML's `.inf`, `.nan`) at a path of keys and indexes into the value. */
export type NonFinite = [
	path: (string | number)[],
	number: 'Infinity' | '-Infinity' | 'NaN'
];

/** Lists the value's non-finite numbers, for {@link withNonFinite} to put back. */
export function nonFiniteOf(value: unknown): NonFinite[] {
	const out: NonFinite[] = [];
	const walk = (v: unknown, path: (string | number)[]) => {
		if (typeof v === 'number') {
			if (!Number.isFinite(v)) out.push([[...path], String(v) as NonFinite[1]]);
		} else if (Array.isArray(v)) v.forEach((x, i) => walk(x, [...path, i]));
		else if (v !== null && typeof v === 'object')
			for (const [k, x] of Object.entries(v)) walk(x, [...path, k]);
	};
	walk(value, []);
	return out;
}

/** Returns the value read back from JSON, with its non-finite numbers where they were. */
export function withNonFinite(
	value: unknown,
	nonFinite: NonFinite[] = []
): unknown {
	for (const [path, n] of nonFinite) {
		if (!path.length) return Number(n);
		let parent = value as Record<string | number, unknown>;
		for (const k of path.slice(0, -1)) parent = parent[k] as typeof parent;
		parent[path.at(-1)!] = Number(n);
	}
	return value;
}

/** Reads back the value an exported page carries, as the app had it. */
export function exportedValue(
	doc: Pick<ExportedDoc, 'value' | 'nonFinite' | 'markdown'>
): unknown {
	const value = withNonFinite(doc.value, doc.nonFinite);
	if (!doc.markdown) return value;
	const { frontMatter, blocks } = value as MarkdownDoc;
	return new MarkdownDoc(frontMatter, blocks);
}

/** Gives an exported page's title, and its file's name: the `heading` option, else the document's name. */
export const pageTitle = (auiOptions: AuiOptions, name: string) =>
	auiOptions.$?.heading?.trim() || name;

/** Names the element the page's document sits in, as JSON. */
export const DOC_ID = 'au-doc';
/** Names the element the renderer's code sits in, packed. */
export const CODE_ID = 'au-code';

/**
 * Writes JSON that can't end the script element it sits in: `<` is escaped, so neither `</script>` nor
 * `<!--` survives in it.
 */
export const scriptJson = (value: unknown) =>
	stringify(value).replaceAll('<', '\\' + 'u003c');

/** Holds the script type of a document packed as gzip in base64 text. */
export const PACKED_TYPE = 'application/gzip+base64';

function toBase64(bytes: Uint8Array): string {
	const native = (bytes as { toBase64?: () => string }).toBase64;
	return native ? native.call(bytes) : bytesToBase64(bytes);
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
	const native = (
		Uint8Array as { fromBase64?: (s: string) => Uint8Array<ArrayBuffer> }
	).fromBase64;
	return native ? native(text) : base64ToBytes(text);
}

const through = async (
	bytes: BlobPart,
	stream: CompressionStream | DecompressionStream
) => new Response(new Blob([bytes]).stream().pipeThrough(stream));

/** Gzips `text`, as base64. */
export async function pack(text: string): Promise<string> {
	const r = await through(text, new CompressionStream('gzip'));
	return toBase64(new Uint8Array(await r.arrayBuffer()));
}

/**
 * Runs the packed code as a `blob:` script. Opens faster than the same code inline (0.80 s against
 * 0.91 s at a 4× slower CPU, scripts/measure-export-open.ts), the file 0.5 MB smaller. Kept in step
 * with fromBase64 and docText.
 */
const LOADER = `(()=>{const t=document.getElementById('${CODE_ID}').textContent.trim();
const b=Uint8Array.fromBase64?Uint8Array.fromBase64(t):Uint8Array.from(atob(t),c=>c.charCodeAt(0));
new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).blob().then(js=>{
const s=document.createElement('script');s.src=URL.createObjectURL(new Blob([js],{type:'text/javascript'}));document.body.append(s)})})()`;

/** Returns a packed script's text, or a plain one's as it is. */
export async function docText(
	script: Pick<HTMLElement, 'textContent' | 'getAttribute'>
): Promise<string> {
	const text = script.textContent ?? '';
	if (script.getAttribute('type') !== PACKED_TYPE) return text;
	const bytes = fromBase64(text.trim());
	return (await through(bytes, new DecompressionStream('gzip'))).text();
}

/**
 * Builds one self-contained page: the renderer's styles inline, its code gzipped, the document beside
 * them, gzipped too (a fifth of the size, and no slower to open: measured on 100k and 1M rows)
 * unless `readable`, which leaves it as JSON a text editor can read.
 */
export async function exportHtml(
	runtime: { js: string; css: string },
	doc: ExportedDoc,
	{ readable = false }: { readable?: boolean } = {}
): Promise<string> {
	// Masked here too, so no host can export a value its options mask. A host hands over the part
	// it selected, masked (exportedPart); masking that again changes nothing.
	const carried = {
		...doc,
		value: masked(doc.value, doc.auiOptions, doc.path),
		...(doc.value instanceof MarkdownDoc && { markdown: true })
	};
	const nonFinite = nonFiniteOf(carried.value);
	const json = scriptJson(
		nonFinite.length ? { ...carried, nonFinite } : carried
	);
	// An unset format locale is the reader's, unknown here: what it writes in another script falls
	// back to a system font, as it does in the body font, which has no such subsets at all.
	const locales = [doc.format.locale, doc.language].filter(
		(l): l is string => !!l
	);
	const css =
		doc.fonts === 'system'
			? withoutFonts(runtime.css)
			: withUsedFonts(runtime.css, json, locales);
	const docScript = readable
		? `<script type="application/json" id="${DOC_ID}">${json}</script>`
		: `<script type="${PACKED_TYPE}" id="${DOC_ID}">${await pack(json)}</script>`;
	const lang = resolvedLanguage(doc.language, doc.catalogs);
	return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${escapeHtml(doc.title)}</title>
<style>${css.replace(/<\/style/gi, '<\\/style')}</style>
</head>
<body class="viewer-page">
<div id="app"></div>
${docScript}
<script type="${PACKED_TYPE}" id="${CODE_ID}">${await pack(runtime.js)}</script>
<script>${LOADER}</script>
</body>
</html>
`;
}
