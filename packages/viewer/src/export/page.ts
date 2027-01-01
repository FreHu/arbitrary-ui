import {
	base64ToBytes,
	bytesToBase64
} from '@arbitrary-ui/core/infer/formats/base64';
import { escapeHtml } from '@arbitrary-ui/core/infer/values/escape-html';
import {
	layeredOptions,
	type AuiOptions,
	type OptionLayers,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import type { DuplicateKey } from '@arbitrary-ui/core/infer/duplicates';
import type {
	FileRead,
	FileWarning
} from '@arbitrary-ui/core/input/file-warnings';
import type { DocumentPart } from '@arbitrary-ui/core/plugins';
import { fixedClock } from '@arbitrary-ui/core/infer/formula/fixed-clock';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { packColumns } from '@arbitrary-ui/core/infer/json-columns/pack';
import { unpackColumns } from '@arbitrary-ui/core/infer/json-columns/unpack';
import { isMarkdownName, MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import { embedMaxBytes } from '@arbitrary-ui/core/infer/markdown/markdown-embeds';
import {
	masked,
	placedOptions,
	wholeMasked
} from '@arbitrary-ui/core/infer/as-shown';
import { resolvedLanguage, translator } from '@arbitrary-ui/core/i18n/index';
import { inLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	documentFiles,
	FolderFiles
} from '@arbitrary-ui/core/input/document-files';
import { folderOf, folderPath } from '@arbitrary-ui/core/input/folder-path';
import { optionFiles } from '@arbitrary-ui/core/input/option-files';
import {
	carriedFiles,
	carriedNotes
} from '@arbitrary-ui/core/input/carried-files';
import { HiddenValues } from '@arbitrary-ui/core/input/hidden-values';
import {
	linksFor,
	optionsBeside,
	readData,
	type CarriedFile
} from '@arbitrary-ui/core/input/masked-file';
import { isDataName } from '@arbitrary-ui/core/infer/file-names';
import { onlyUsed, usedKeys } from '@arbitrary-ui/core/infer/used-keys';
import type { ViewerSettings } from '@arbitrary-ui/viewer/types';
import { fontFaces, withoutFonts, withUsedFonts } from './fonts';
import type { SchemaChecked } from '@arbitrary-ui/core/infer/schema/schema-file';
import type { Token } from '@arbitrary-ui/core/infer/formats/token';
import {
	carriedReads,
	embedsInPlace,
	goesAlong,
	readEmbeds,
	usingOf,
	type ReadEmbed
} from './page-embeds';
import { pageWarnings, type EmbeddedRead } from './page-warnings';
import { embedKey, type PlainChecks, type PlainEmbeds } from './plain-markdown';
import { plainPage, type PlainDoc } from './plain-page';
import { loadEmbed, type EmbedState } from '../render/markdown/markdown-embed';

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
	/** Says `value` is only what the select option found of the document (exportedPart). */
	selected?: boolean;
	/** Says `value` holds only the first items of its file, for the page to say so (PartBar). */
	part?: DocumentPart;
	/** Marks that the value was read from a log (see Preview's `log`). */
	log?: boolean;
	/** Marks that the value is a markdown file's parts (MarkdownDoc), which JSON carries as a plain object. */
	markdown?: boolean;
	/** Lists where `value` holds Infinity or NaN, which JSON writes as null, to put back after reading. */
	nonFinite?: NonFinite[];
	/** Lists what is wrong with the files it shows (fileWarnings), worded in the page's language. */
	warnings?: FileWarning[];
	/** Says what the JSON Web Token its value was read from is worth, for the page to say by its reader's clock. */
	token?: Token;
	/** Lists the keys marked as written twice, by their paths in the page. */
	duplicates?: DuplicateKey[];
	/**
	 * Lists the links to files whoever exported left out, as each text writes them, by the text's path ('' for the
	 * document): they show as words. Written in those texts as they go, so it names no file they don't.
	 */
	unlinked?: Record<string, string[]>;
	/**
	 * Holds what checking `value` against `schema` came to, where whoever exports has: the plain copy, which
	 * marks nothing, then says how many values break it, or why they weren't checked. Unset, nobody checked.
	 */
	schemaChecked?: SchemaChecked;
}

/** Holds what a host hands over to make a page: what it shows, and what reading told of its files. */
export type PageSource = Omit<
	ExportedDoc,
	'warnings' | 'token' | 'duplicates' | 'unlinked'
> & {
	/** Holds what reading the document's file told of it: the page says what is wrong with it. */
	read: FileRead;
	/** Names that file, where `fileName`, the name the page prints, isn't its name. */
	dataName?: string;
	/** Holds the same of files whose content the value holds already (the command line's embeds). */
	embedded?: readonly EmbeddedRead[];
	/** Says where each match sits, where the value is a list of several (exportedPart). */
	listed?: readonly Path[];
};

/**
 * Is `true` when every value of T survives JSON.stringify and JSON.parse as itself: no Map, Set,
 * Date, RegExp, function or BigInt anywhere in it.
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
	const { frontMatter, blocks, frontMatterError } = value as MarkdownDoc;
	return new MarkdownDoc(frontMatter, blocks, frontMatterError);
}

/** Gives an exported page's title, and its file's name: the `heading` option, else the document's name. */
export const pageTitle = (auiOptions: AuiOptions, name: string) =>
	auiOptions.$?.heading?.trim() || name;

/** Names the element the page's document sits in, as JSON. */
export const DOC_ID = 'au-doc';
/** Names the element the renderer's code sits in, packed. */
export const CODE_ID = 'au-code';
/** Names the last element of the page: without it, the file was cut off. */
export const END_ID = 'au-end';
/** Names the element that says the file is damaged. */
export const DAMAGED_ID = 'au-damaged';
/** Names the element the page shows the document in. */
export const APP_ID = 'app';
/** Names the element that holds the plain copy, for where no script runs. */
export const PLAIN_ID = 'au-plain';
/** Names the attribute of the page's html, in a dataset, that a script which ran has set. */
const RAN = 'scripts';
/** Names the element the renderer's styles sit in, packed. */
export const CSS_ID = 'au-css';
/** Names the element the page's fonts sit in, as they are: packed already, they'd gain nothing. */
export const FONTS_ID = 'au-fonts';
/** Names the element the renderer's styles are unpacked into. */
export const STYLE_ID = 'au-style';

/**
 * Clears what a browser saved with the page ("Webpage, complete" writes the page out as it stands): the
 * document as it was drawn, the styles the viewer added, anything it left beside. Drawn over, the page would
 * show it all twice, and grow with each save. The plain copy stays until the document is
 * drawn (dropPlain). Returns the element to show the document in.
 */
export function asExported(page: Document): HTMLElement {
	const app = page.getElementById(APP_ID)!;
	app.replaceChildren();
	for (const el of page.head.querySelectorAll('style'))
		if (el.id !== FONTS_ID && el.id !== STYLE_ID) el.remove();
	for (const el of [...page.body.children])
		if (
			el !== app
			&& el.localName !== 'script'
			&& el.id !== PLAIN_ID
			&& el.id !== DAMAGED_ID
		)
			el.remove();
	return app;
}

/** Drops the plain copy, once the document is drawn: a copy saved from then on holds it once. */
export const dropPlain = (page: Document) =>
	page.getElementById(PLAIN_ID)?.remove();

/**
 * Writes JSON that can't end the script element it sits in: `<` is escaped, so neither `</script>` nor
 * `<!--` survives in it.
 */
export const scriptJson = (value: unknown) =>
	stringify(value).replaceAll('<', '\\' + 'u003c');

/** Holds the script type of text packed as gzip in base64 text. */
export const PACKED_TYPE = 'application/gzip+base64';
/** Holds the script type of JSON packed by column (json-columns), then as PACKED_TYPE. */
export const COLUMNS_TYPE = 'application/vnd.arbitrary-ui.columns+gzip+base64';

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

async function gzip(text: BlobPart): Promise<Uint8Array> {
	const r = await through(text, new CompressionStream('gzip'));
	return new Uint8Array(await r.arrayBuffer());
}

/** Gzips `text` or bytes, as base64. */
export const pack = async (text: BlobPart): Promise<string> =>
	toBase64(await gzip(text));

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
	if (a.length !== b.length) return false;
	// A loop, not every(): a million rows are 200 MB.
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
	return true;
}

/**
 * Writes the document's script: packed by column, or gzipped as it is where that is smaller. What is packed
 * is unpacked and compared first, so a page never goes out with data that doesn't read back as it was.
 */
export async function documentScript(json: string): Promise<string> {
	const text = new TextEncoder().encode(json);
	const packed = packColumns(json, text.length);
	const columns =
		packed && sameBytes(unpackColumns(packed), text) ? packed : undefined;
	const [plain, small] = await Promise.all([
		gzip(text),
		columns && gzip(columns)
	]);
	const [type, bytes] =
		small && small.length < plain.length
			? [COLUMNS_TYPE, small]
			: [PACKED_TYPE, plain];
	return `<script type="${type}" id="${DOC_ID}">${toBase64(bytes)}</script>`;
}

/** Holds the script type of a file the page carries as base64 of its bytes, unpacked: a song, an image. */
export const FILE_TYPE = 'application/base64';
/** Names the attribute that holds a carried file's path from the document's folder. */
export const FILE_PATH = 'data-path';

/** Lists the files the page carries that have arrived, by their paths from the document's folder. */
export const carriedPaths = (page: Document): string[] =>
	[...page.querySelectorAll(`script[${FILE_PATH}]`)].map((s) =>
		s.getAttribute(FILE_PATH)!
	);

/** Writes a file the page carries: text gzipped, other bytes as they are, which gzip wouldn't shrink. */
async function fileScript(path: string, file: CarriedFile): Promise<string> {
	const [type, body] = file.text
		? [PACKED_TYPE, await pack(file.bytes as Uint8Array<ArrayBuffer>)]
		: [FILE_TYPE, toBase64(file.bytes)];
	return `<script type="${type}" ${FILE_PATH}="${escapeHtml(path)}">${body}</script>\n`;
}

/**
 * Reads the files an exported page carries, as the folder its document was in would give them.
 * They come after the page's code, so the page shows before a large one has arrived: a file asked
 * for before the page has read it is looked for again once the whole page has.
 */
export function carriedFile(
	page: Document
): (path: string) => Promise<Blob | undefined> {
	const loaded =
		page.readyState === 'loading'
			? new Promise((done) =>
					page.addEventListener('DOMContentLoaded', done, { once: true })
				)
			: Promise.resolve();
	const read = new Map<string, Promise<Blob | undefined>>();
	// While the page is read, a file's element holds only the part of its text read so far: it is
	// whole once the element after it has begun.
	const find = (path: string) =>
		[...page.querySelectorAll(`script[${FILE_PATH}]`)].find(
			(s) =>
				s.getAttribute(FILE_PATH) === path
				&& (page.readyState !== 'loading' || !!s.nextElementSibling)
		);
	return (written) => {
		// As the app's hosts find it: `./i/a.png` is `i/a.png`.
		const path = folderPath('', written);
		if (path === undefined) return Promise.resolve(undefined);
		const known = read.get(path);
		if (known) return known;
		const blob = (async () => {
			const script = find(path) ?? (await loaded, find(path));
			if (!script) return undefined;
			if (script.getAttribute('type') === PACKED_TYPE)
				return new Blob([await docText(script)]);
			return new Blob([fromBase64((script.textContent ?? '').trim())]);
		})();
		read.set(path, blob);
		return blob;
	};
}

/**
 * Styles a sentence the page says in place of the document, before or without its own styles; its
 * colors are the color scheme's.
 */
const SENTENCE_STYLE =
	'margin:0;padding:1rem;font:1rem/1.5 system-ui,sans-serif';

/** Says why the page can't show the document: its file is damaged, or its code fails in this browser. */
export type Stuck = 'damaged' | 'failed';

/**
 * Writes what marks the page as one whose scripts run, which hides the plain copy, and what helps the
 * reader where the page then can't draw: `auStuck(why)` says why, in the words of `says`, and shows the
 * plain copy under it. A file that ends early, as one cut off in a mail does, is found here: where the loader
 * hasn't come, nothing will draw, and the copy shows. It comes before everything that is long, and needs
 * nothing of what may be missing.
 */
const guard = (
	says: Record<Stuck, string>
) => `(()=>{const d=document,r=d.documentElement.dataset,t=${scriptJson(says)};r.${RAN}='';
const say=w=>{if(d.getElementById('${DAMAGED_ID}'))return;const p=d.createElement('p');p.id='${DAMAGED_ID}';p.setAttribute('role','alert');p.textContent=t[w];
p.style.cssText='${SENTENCE_STYLE};background:#fdecea;color:#7a1410';d.body.prepend(p)};
globalThis.auStuck=(w='damaged')=>{delete r.${RAN};d.getElementById('${STYLE_ID}')?.remove();say(w)};
d.addEventListener('DOMContentLoaded',()=>{if(!d.getElementById('${END_ID}'))globalThis.auLoads?say('damaged'):auStuck()})})()`;

/** Sets how long the page waits for its fonts before it draws without them, in milliseconds. */
const FONTS_WAIT = 1000;

/**
 * Unpacks the styles and the code, puts the styles in and at once runs the code as a script element whose
 * text it is: nothing is drawn without its styles. The page takes its color scheme and its fonts with them:
 * no light page shows before a dark one while a long document is still unpacked, and a chart measures its
 * text in the font that draws it. A policy that allows only inline scripts and styles (`script-src 'unsafe-inline'`, as GitHub's
 * pull request artifacts have) runs that, where it refuses a `blob:` script, `eval` and `new Function`.
 *
 * The code waits for the fonts the page carries: a chart measures its text as it draws. One that fails to
 * load holds nothing up, nor does one that takes longer than FONTS_WAIT.
 *
 * In a copy a browser saved, the styles go into the element saved with it, so what was drawn keeps its
 * look until it is drawn anew. The script's element goes once it has run: saved with the page, it would run
 * beside the loader's next one. Code that throws at once, as in a browser too old for it, is told of by the
 * window's error event alone. Kept in step with fromBase64 and docText.
 */
const loader = (
	scheme: ExportedDoc['colorScheme'],
	fonts: ExportedDoc['fonts']
) => `globalThis.auLoads=1;(()=>{const $=i=>document.getElementById(i),u=i=>{const t=$(i).textContent.trim();
const b=Uint8Array.fromBase64?Uint8Array.fromBase64(t):Uint8Array.from(atob(t),c=>c.charCodeAt(0));
return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text()};
const f=Promise.race([Promise.allSettled([...document.fonts].map(x=>x.load())),new Promise(r=>setTimeout(r,${FONTS_WAIT}))]);
Promise.all([u('${CSS_ID}'),u('${CODE_ID}')]).then(async([css,js])=>{
await f;const c=$('${STYLE_ID}')??document.head.appendChild(document.createElement('style'));c.id='${STYLE_ID}';c.textContent=css;
const d=document.documentElement.dataset;d.fonts='${fonts === 'system' ? 'system' : 'app'}';d.colorScheme=${scheme ? `'${scheme}'` : `matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'`};
const s=document.createElement('script');s.textContent=js;let bad;const on=()=>bad=1;
addEventListener('error',on);document.body.append(s);removeEventListener('error',on);s.remove();if(bad)auStuck('failed')}).catch(e=>{console.error(e);auStuck()})})()`;

/** Returns a packed script's text, or a plain one's as it is. */
export async function docText(
	script: Pick<HTMLElement, 'textContent' | 'getAttribute'>
): Promise<string> {
	const text = script.textContent ?? '';
	const type = script.getAttribute('type');
	if (type !== PACKED_TYPE && type !== COLUMNS_TYPE) return text;
	const unpacked = await through(
		fromBase64(text.trim()),
		new DecompressionStream('gzip')
	);
	return type === COLUMNS_TYPE
		? new TextDecoder().decode(
				unpackColumns(new Uint8Array(await unpacked.arrayBuffer()))
			)
		: unpacked.text();
}

/** Holds an exported page, and what to say of the files its document names (carriedNotes). */
export interface ExportedPage {
	/** Holds the page's text in parts, to write one after another. */
	parts: string[];
	notes: string[];
	/** Lists the files it carries only because a link leads to them, for a host that has no other place to say so. */
	linked: string[];
}

/** Says how to build an exported page. */
export interface PageOptions {
	/** Holds what masks hide in the document, where the host masked the value it hands over (exportedPart). */
	hidden?: HiddenValues;
	/** Leaves the document as JSON a text editor can read, not gzipped. */
	readable?: boolean;
	/**
	 * Gives the folder the document was read from: its files, by their paths from the document's
	 * folder, and a way to read each. The page carries those the document shows or links to (carriedFiles).
	 */
	folder?: {
		files: readonly string[];
		read: (path: string) => Promise<Uint8Array | undefined>;
		/** Lists the files whose content the document holds already (CarryingDocument.holds). */
		holds?: readonly string[];
		/** Names the linked files that go; unset, those the document links to itself (CarryingDocument.linked). */
		linked?: ReadonlySet<string>;
		/** Names the linked files whoever exports left out: links to them show as words. */
		unticked?: ReadonlySet<string>;
		/** Tells whether a markdown file among them may be read here (CarryingDocument.readable). */
		readable?: (text: string, path: string) => Promise<boolean>;
	};
}

/**
 * Builds one self-contained page: the renderer's fonts inline, its styles and code gzipped, the document
 * beside them, packed by column and gzipped too (documentScript), unless `readable`, which leaves it as JSON a text editor can read. The files it carries follow, one
 * part each: an album's worth is more text than one string holds, so a host writes the parts in turn.
 *
 * The document and each file go masked, and the options without what lists a masked
 * field's values (HiddenValues) and without those the document has no use for (usedKeys). What is wrong with the files goes along, for the page to say (pageWarnings).
 */
export async function exportParts(
	runtime: { js: string; css: string },
	source: PageSource,
	{ readable = false, folder, hidden = new HiddenValues() }: PageOptions = {}
): Promise<ExportedPage> {
	// What reading told is no part of the page as such: pageWarnings words it.
	const doc: ExportedDoc & Partial<PageSource> = { ...source };
	delete doc.read;
	delete doc.dataName;
	delete doc.embedded;
	delete doc.listed;
	// Whoever reads the page can't correct the aui file: what names nothing in it was said with the export.
	delete doc.ownKeys;
	// Masked here too, so no host can export a value its options mask. A host hands over the part
	// it selected, masked (exportedPart); masking that again changes nothing.
	let value = masked(doc.value, doc.auiOptions, doc.path);
	hidden.add(doc.value, value);
	hidden.addFields(doc.auiOptions);
	// Found in what the page shows, masked: a file a mask hides the name of stays behind.
	const reading = {
		locale: doc.format.locale ?? doc.language,
		language: doc.language
	};
	const embeds = await readEmbeds(value, folder, reading);
	const placed = placedOptions(value, doc.auiOptions, doc.path);
	// What the document has no use for stays out of the page, whoever wrote it: labels and values for other files.
	const uses = (goes: readonly ReadEmbed[]) =>
		usedKeys(
			new Set([
				...Object.keys(doc.auiOptions),
				...Object.keys(doc.ownOptions ?? {})
			]),
			{
				value,
				path: doc.path,
				auiOptions: placed,
				schemaOptions: doc.schemaOptions,
				embedded: usingOf(goes)
			}
		);
	let used = uses(embeds);
	const referred = new Map<string, ReadonlySet<string>>();
	// A link of a text to the text itself shows the page's own document, not a copy beside it.
	const itself =
		value instanceof MarkdownDoc
			? (source.dataName ?? source.fileName)
			: undefined;
	const beside = folder?.files.filter((path) => path !== itself) ?? [];
	const { files, ...carriedSaid } = folder?.files.length
		? await carriedFiles([doc.css, doc.hostCss ?? ''], beside, folder.read, {
				value,
				auiOptions: doc.auiOptions,
				hidden,
				schemaOptions: doc.schemaOptions,
				path: doc.path,
				named: optionFiles(
					onlyUsed(doc.auiOptions, used),
					'',
					new FolderFiles(folder.files)
				),
				locale: doc.format.locale,
				holds: folder.holds,
				linked: folder.linked,
				readable: folder.readable,
				referred
			})
		: {
				files: new Map<string, CarriedFile>(),
				left: [],
				unused: []
			};
	// An embed that stays behind has no use for them either.
	const along = embeds.filter((e) => goesAlong(e, files, carriedSaid.left));
	if (along.length < embeds.length) used = uses(along);
	const embedded = [...(source.embedded ?? [])];
	const inPlace =
		value instanceof MarkdownDoc
			? embedsInPlace(
					value,
					embeds,
					carriedSaid.left,
					{
						auiOptions: placed,
						ownOptions: doc.ownOptions && placedOptions(value, doc.ownOptions)
					},
					hidden
				)
			: undefined;
	if (inPlace) {
		value = inPlace.value;
		doc.schemaOptions = { ...inPlace.schemaOptions, ...doc.schemaOptions };
		embedded.push(...inPlace.embedded);
		// Another place may refer to the file too: a link to it.
		const { held } = inPlace;
		const named = new Set([
			...documentFiles(value, '', new FolderFiles(held), doc, doc.path).map(
				(f) => f.path
			),
			...[...files.keys()].flatMap((path) =>
				held.includes(path) ? [] : [...(referred.get(path) ?? [])]
			)
		]);
		const only = new Set(inPlace.held.filter((path) => !named.has(path)));
		for (const path of only) files.delete(path);
		carriedSaid.left = carriedSaid.left.filter(({ path }) => !only.has(path));
	}
	const all = { ...doc.auiOptions, ...inPlace?.auiOptions };
	const whole = wholeMasked(all);
	doc.auiOptions = {
		...onlyUsed(doc.auiOptions, used),
		...inPlace?.auiOptions
	};
	doc.ownOptions &&= onlyUsed(doc.ownOptions, used);
	const carried = {
		...withoutHidden({ ...doc, value }, hidden),
		// Counted in the data as written: a mask may change what breaks in what the page holds.
		...(hidden.any && {
			schemaChecked: doc.schemaChecked && uncounted(doc.schemaChecked)
		}),
		// Its other options and its schemas tell what a document hidden whole holds.
		...(whole && {
			auiOptions: hidden.inOptions(whole),
			schemaOptions: undefined,
			schema: undefined,
			schemaFiles: undefined
		}),
		...(value instanceof MarkdownDoc && { markdown: true }),
		// For the files it embeds alone.
		...((whole || !embedsFiles(value)) && { ownOptions: undefined })
	};
	const { format } = doc;
	// The page's data can't change, so neither does the day its formulas read: the exporter's, in the
	// page's own time zone or, without one, theirs.
	carried.format = {
		...format,
		clock: format.clock ?? fixedClock(new Date(), format.timeZone)
	};
	// An embed's file too large to show in place would only show as a link: it isn't carried.
	if (carried.value instanceof MarkdownDoc)
		for (const b of carried.value.blocks)
			if (
				b.kind === 'embed'
				&& (files.get(b.path)?.bytes.length ?? 0) > embedMaxBytes(b.path)
			)
				files.delete(b.path);
	const unlinked =
		folder?.linked
		&& (await unlinkedIn(
			carried,
			files,
			[...beside, ...(folder.unticked ?? [])],
			doc.format.locale
		));
	const { checks, ...said } = pageWarnings(
		{ ...source, auiOptions: all, embedded },
		carried.value,
		await carriedReads(embeds, files, placed, reading)
	);
	carried.value = withEmbedSchemas(carried.value, embedded);
	const nonFinite = nonFiniteOf(carried.value);
	const json = (readable ? scriptJson : stringify)({
		...carried,
		...said,
		...(unlinked && { unlinked }),
		...(nonFinite.length && { nonFinite })
	});
	// An unset format locale is the reader's, unknown here: what it writes in another script falls
	// back to a system font, as it does in the body font, which has no such subsets at all.
	const locales = [doc.format.locale, doc.language].filter(
		(l): l is string => !!l
	);
	const css =
		doc.fonts === 'system'
			? withoutFonts(runtime.css)
			: withUsedFonts(runtime.css, json, locales);
	const { faces, rules } = fontFaces(css);
	// Until its styles are in, the page is blank in the scheme it will draw in, not white before dark. In
	// the first layer, under whatever the styles say.
	const scheme = (['light', 'dark'] as const).find(
		(s) => s === doc.colorScheme
	);
	const blank = `@layer blank{:root{color-scheme:${scheme ?? 'light dark'}}}`;
	const docScript = readable
		? `<script type="application/json" id="${DOC_ID}">${json}</script>`
		: await documentScript(json);
	const lang = resolvedLanguage(doc.language, doc.catalogs);
	const say = translator(doc.language, doc.catalogs);
	const plain =
		plainCopy(
			{ ...carried, ...said },
			await embedsRead(carried.value, files, reading),
			checks
		)
		?? `<p style="${SENTENCE_STYLE}">${escapeHtml(say('document.exportNeedsScript'))}</p>`;
	const fileParts: string[] = [];
	for (const [path, file] of files)
		fileParts.push(await fileScript(path, file));
	const parts = [
		`<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${escapeHtml(carried.title)}</title>
<script>${guard({ damaged: say('document.exportDamaged'), failed: say('document.exportFailed') })}</script>
<style id="${FONTS_ID}">${blank}${HIDDEN}${faces.join('').replace(/<\/style/gi, '<\\/style')}</style>
</head>
<body class="viewer-page">
${withoutScripts(plain)}
<div id="${APP_ID}"></div>
${docScript}
<script type="${PACKED_TYPE}" id="${CSS_ID}">${await pack(rules)}</script>
<script type="${PACKED_TYPE}" id="${CODE_ID}">${await pack(runtime.js)}</script>
<script>${loader(scheme, doc.fonts)}</script>
`,
		...fileParts,
		`<script type="text/plain" id="${END_ID}"></script>
</body>
</html>
`
	];
	return {
		parts,
		notes: carriedNotes(carriedSaid),
		linked: (carriedSaid.linked ?? []).filter((path) => files.has(path))
	};
}

/**
 * Puts what the page shows where scripts don't run into it: here alone it is decided where. It stands in the
 * body as any other text, and the page hides it (HIDDEN) once a script has run: the iPhone's Files app
 * runs none, yet shows no `<noscript>` and doesn't match `@media (scripting: none)`.
 */
const withoutScripts = (html: string) => `<div id="${PLAIN_ID}">${html}</div>`;

/** Hides the plain copy where a script ran: the first in the head marks the page, before anything is painted (guard). */
const HIDDEN = `:root[data-${RAN}] #${PLAIN_ID}{display:none}`;

/**
 * Lists the links that lead to a file of `listed` which isn't among `files`, those that go, in the document and in
 * each file that goes, by its path: in markdown, and where the `link` option leads in data. Those in a file the
 * document embeds are in the document, which draws it. Undefined where there are none.
 */
async function unlinkedIn(
	doc: Pick<ExportedDoc, 'value' | 'auiOptions' | 'schemaOptions' | 'path'>,
	files: ReadonlyMap<string, CarriedFile>,
	listed: readonly string[],
	locale: string | undefined
): Promise<Record<string, string[]> | undefined> {
	const stays = new Set(listed.filter((path) => !files.has(path)));
	if (!stays.size) return undefined;
	const folder = new FolderFiles(listed);
	const out = new Map<string, Set<string>>();
	const look = (
		at: string,
		dir: string,
		value: unknown,
		options: Partial<OptionLayers>,
		place?: Path
	) => {
		for (const f of documentFiles(value, dir, folder, options, place)) {
			if (f.shown || !stays.has(f.path)) continue;
			const known = out.get(at);
			if (known) known.add(f.written);
			else out.set(at, new Set([f.written]));
		}
	};
	look('', '', doc.value, doc, doc.path);
	const embedded = new Set(
		doc.value instanceof MarkdownDoc
			? doc.value.blocks.flatMap((b) => (b.kind === 'embed' ? [b.path] : []))
			: []
	);
	const read = (path: string) => Promise.resolve(files.get(path)?.bytes);
	for (const [path, file] of files) {
		if (!file.text || file.unlooked || !isDataName(path)) continue;
		const { auiOptions } = await optionsBeside(path, read);
		const around = { value: doc.value, auiOptions: doc.auiOptions, dir: '' };
		const options = embedded.has(path)
			? layeredOptions(auiOptions, linksFor(path, around) ?? {})
			: auiOptions;
		// Data leads somewhere by an option alone.
		if (
			!isMarkdownName(path)
			&& !Object.values(options).some((o) => o.link || o.format)
		)
			continue;
		const data = await readData(path, file.bytes, auiOptions, locale);
		if (!data) continue;
		look(path, folderOf(path), data.value, { auiOptions });
		if (embedded.has(path))
			look('', folderOf(path), data.value, { auiOptions: options });
	}
	return out.size
		? Object.fromEntries([...out].map(([at, links]) => [at, [...links]]))
		: undefined;
}

/** Reads the files a markdown page embeds as it carries them, masked, by where each shows. */
async function embedsRead(
	value: unknown,
	files: ReadonlyMap<string, CarriedFile>,
	{ locale, language }: { locale: string; language: string }
): Promise<PlainEmbeds> {
	const read = new Map<string, EmbedState>();
	if (!(value instanceof MarkdownDoc)) return read;
	const file = (path: string) => {
		const bytes = files.get(path)?.bytes as Uint8Array<ArrayBuffer> | undefined;
		return Promise.resolve(bytes && new Blob([bytes]));
	};
	for (const [i, b] of value.blocks.entries()) {
		if (b.kind !== 'embed') continue;
		const at = ['blocks', i, 'value'];
		read.set(embedKey(at), await loadEmbed(file, b, at, { locale, language }));
	}
	return read;
}

/**
 * Writes the document as text and tables, in the page's language; undefined where that fails, which must not
 * cost the page.
 */
function plainCopy(
	doc: PlainDoc,
	embeds: PlainEmbeds,
	checks: PlainChecks
): string | undefined {
	try {
		return inLanguage(doc.language, doc.catalogs, () =>
			plainPage(doc, embeds, checks)
		);
	} catch (e) {
		console.error('Writing the plain copy of the page failed:', e);
		return undefined;
	}
}

/** Leaves out of a check how many values break the schema: a masked one may be among them. */
const uncounted = (checked: SchemaChecked): SchemaChecked | undefined =>
	'broken' in checked ? undefined : checked;

/** Gives each file read into its place in a markdown page the schema the page checks it against. */
function withEmbedSchemas(
	value: unknown,
	embedded: readonly EmbeddedRead[] = []
): unknown {
	if (!(value instanceof MarkdownDoc)) return value;
	const schemas = new Map(
		embedded.flatMap(({ at, schema }) =>
			at && schema
				? [[at[1], { text: schema.text, files: schema.files }] as const]
				: []
		)
	);
	if (!schemas.size) return value;
	return new MarkdownDoc(
		value.frontMatter,
		value.blocks.map((b, i) =>
			b.kind === 'data' && schemas.has(i) ? { ...b, schema: schemas.get(i) } : b
		),
		value.frontMatterError
	);
}

/** Tells whether a document is a markdown file that embeds others. */
const embedsFiles = (value: unknown) =>
	value instanceof MarkdownDoc && value.blocks.some((b) => b.kind === 'embed');

/** Leaves what lists a masked field's values out of the options a page carries. */
function withoutHidden(doc: ExportedDoc, hidden: HiddenValues): ExportedDoc {
	if (!hidden.any) return doc;
	return {
		...doc,
		auiOptions: hidden.inOptions(doc.auiOptions),
		...(doc.ownOptions && { ownOptions: hidden.inOptions(doc.ownOptions) }),
		...(doc.schemaOptions && {
			schemaOptions: hidden.inOptions(doc.schemaOptions)
		})
	};
}
