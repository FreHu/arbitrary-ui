// Finds the files beside a document that an exported page carries: every file the document names by
// its path (an embed, an image, a song, a shader), the aui file, schema and CSS beside each, and what
// each text file among them names in turn, each with its masks applied (masked-file.ts). Names are found in the text as written, so a part that reads a file beside the
// document needs no list of its own here: naming the file is enough.
import { t } from '../i18n/language.svelte';
import type { AuiOptions } from '../infer/aui';
import { namedLeftOut } from '../infer/left-out';
import { stringify } from '../infer/json';
import { isMarkdownName, parseMarkdown } from '../infer/markdown';
import { baseName, extensionOf } from './file-name';
import { folderOf, joinPath } from './folder-path';
import type { HiddenValues } from './hidden-values';
import {
	asCarried,
	maskedFile,
	masksFor,
	masksOf,
	optionsBeside,
	unusedMasksOf,
	type CarriedFile,
	type LeftOutFor,
	type ReadBytes
} from './masked-file';
import {
	AUI_FILE,
	companionName,
	FOLDER_AUI,
	localSchemaPath,
	sidecarNames
} from './sidecar';
import { unusedMaskText, type UnusedMask } from './sidecar-options';
import { OverReadLimit, Refusal } from './unreadable';

/** Caps a text file looked into for the names it holds; a larger one is carried, not read. */
const SCANNED_BYTES = 8 * 1024 * 1024;

/** Names at most this many of the files that can't be read. */
const NAMED_UNREAD = 3;

/** Matches a character that continues a path, so a name next to one is part of a longer name. */
const PATH_CHAR = /[\p{L}\p{N}_\-./\\%~]/u;

/** Writes the path from the folder `from` ('' for the root) to the file `to`, both from the root. */
export function relativePath(from: string, to: string): string {
	const a = from ? from.split('/') : [];
	const b = to.split('/');
	let same = 0;
	while (same < a.length && same < b.length - 1 && a[same] === b[same]) same++;
	return [...Array<string>(a.length - same).fill('..'), ...b.slice(same)].join(
		'/'
	);
}

/** Tells whether `text` names a path at `[start, end)`, not a part of a longer one. */
function standsAlone(text: string, start: number, end: number): boolean {
	let before = start;
	// `./orders.csv` names `orders.csv`.
	if (text.startsWith('./', before - 2)) before -= 2;
	if (before > 0 && PATH_CHAR.test(text[before - 1])) return false;
	const after = text[end];
	if (after === undefined) return true;
	// `orders.csv.bak` is another file; `orders.csv.` ends a sentence.
	if (after === '.') return !PATH_CHAR.test(text[end + 1] ?? ' ');
	return !PATH_CHAR.test(after);
}

/**
 * Finds which of `files` (paths from the root) the text in the folder `dir` names: by its path from
 * `dir`, from the root after a `/`, or percent-escaped as in a link (`my%20song.flac`). Only names
 * with an extension count.
 */
export function filesNamedIn(
	text: string,
	dir: string,
	files: readonly string[]
): Set<string> {
	// Each way of writing a file, by its extension then its length: one look at the text per extension.
	const byExt = new Map<string, Map<number, Map<string, string>>>();
	for (const file of files) {
		const ext = extensionOf(file);
		if (!ext) continue;
		const rel = relativePath(dir, file);
		for (const written of new Set([rel, `/${file}`, encodeURI(rel)])) {
			const lengths = byExt.get(ext) ?? new Map<number, Map<string, string>>();
			byExt.set(ext, lengths);
			const named = lengths.get(written.length) ?? new Map<string, string>();
			lengths.set(written.length, named);
			named.set(written, file);
		}
	}
	const found = new Set<string>();
	const lower = text.toLowerCase();
	for (const [ext, lengths] of byExt) {
		const tail = `.${ext}`;
		for (
			let at = lower.indexOf(tail);
			at >= 0;
			at = lower.indexOf(tail, at + 1)
		) {
			const end = at + tail.length;
			for (const [length, named] of lengths) {
				const start = end - length;
				if (start < 0) continue;
				const file = named.get(text.slice(start, end));
				if (file && standsAlone(text, start, end)) found.add(file);
			}
		}
	}
	return found;
}

/** Collects every string in a value, at any depth, for filesNamedIn to look through. */
export function stringsIn(value: unknown): string[] {
	const out: string[] = [];
	const walk = (v: unknown) => {
		if (typeof v === 'string') out.push(v);
		else if (Array.isArray(v)) for (const x of v) walk(x);
		else if (v !== null && typeof v === 'object')
			for (const [k, x] of Object.entries(v)) {
				out.push(k);
				walk(x);
			}
	};
	walk(value);
	return out;
}

/** Holds the document an export carries files for. */
export interface CarryingDocument {
	/** Holds its value as the export writes it, masked, and the options that show it, whose masks reach its files. */
	value: unknown;
	auiOptions: AuiOptions;
	/** Holds what its masks hide, and gets what the files' own hide. */
	hidden: HiddenValues;
	/** Holds the reader's locale, which an old encoding is guessed by. */
	locale?: string;
	/**
	 * Lists the files whose content the document holds already (itself, an embed read into its place): what
	 * lies beside each must read too.
	 */
	holds?: readonly string[];
}

/** Holds the files an export carries, and what it says of the others. */
export interface Carried {
	files: Map<string, CarriedFile>;
	/** Lists the files the document names that stay behind, and why. */
	left: { path: string; why: LeftOutFor }[];
	/** Lists the files carried that hold a value in the clear which a mask hides elsewhere. */
	telling: string[];
	/** Lists the masks the own aui files of the files carried set that hide nothing in them. */
	unused: UnusedMask[];
}

/** Holds a file found, while others that name it may still bring masks of theirs. */
interface Found {
	bytes: Uint8Array;
	masks: Map<string, AuiOptions>;
	result: CarriedFile | LeftOutFor;
	unused: UnusedMask[];
	/** Lists the files it names or that lie beside it. */
	names: Set<string>;
}

/** Tells what a file beside the data is: its options, its schema or CSS. Any other is data. */
function sideOf(
	path: string,
	schemas: ReadonlySet<string>
): 'aui' | 'schema' | 'css' | undefined {
	if (AUI_FILE.test(baseName(path))) return 'aui';
	if (/\.schema\.json$/i.test(path) || schemas.has(path)) return 'schema';
	return /\.css$/i.test(path) ? 'css' : undefined;
}

/** Lists where the files that go with the one at `path` would lie. */
function besideOf(path: string): string[] {
	const { aui, css, schema } = sidecarNames(path);
	const beside = (name: string) => joinPath(folderOf(path), name);
	const companion = companionName(baseName(path));
	return [
		aui,
		css,
		schema,
		beside(FOLDER_AUI),
		...(companion === undefined ? [] : [beside(companion)])
	];
}

/** Says which files stop an export, each with why it couldn't be read. */
function notExported(unread: ReadonlyMap<string, unknown>): Refusal {
	const over = [...unread.values()].find((e) => e instanceof OverReadLimit);
	const said = t('carried.notRead', {
		files: namedLeftOut([...unread.keys()], NAMED_UNREAD),
		count: unread.size
	});
	return new Refusal(
		over ? `${said} ${t('carried.overLimit', { limit: over.limit })}` : said
	);
}

/**
 * Reads the files among `files` (paths from the document's folder) that `texts` name, with the aui
 * file, schema and CSS beside each, and what each text file among them names from its own folder, to any depth.
 * Each goes with its masks applied (maskedFile): its own aui file's, its folder's, and those of what names
 * it. What lies beside the data goes without the values any mask hides. `read` gives undefined for
 * a file that isn't there, which is left out.
 *
 * Throws a Refusal that names them where files are there and can't be read: `read` throws, or gives
 * nothing of one among `files`.
 */
export async function carriedFiles(
	texts: readonly string[],
	files: readonly string[],
	read: ReadBytes,
	doc: CarryingDocument
): Promise<Carried> {
	const listed = new Set(files);
	const decoder = new TextDecoder();
	const found = new Map<string, Found>();
	const unread = new Map<string, unknown>();
	const schemas = new Set<string>();
	const first = filesNamedIn(texts.join('\n'), '', files);
	const queue: { path: string; masks?: AuiOptions }[] = [
		...[...first].map((path) => ({
			path,
			masks: masksFor(path, { ...doc, dir: '' })
		})),
		// Read, not carried: only what `first` reaches goes. What lies beside a named file that can't be read
		// is then named with it, not at the next try.
		...[...(doc.holds ?? []), ...first]
			.flatMap(besideOf)
			.filter((path) => listed.has(path))
			.map((path) => ({ path }))
	];

	/** Reads a file, and notes one that is there and can't be read: the walk goes on, to name them all. */
	const reading: ReadBytes = async (path) => {
		try {
			const bytes = await read(path);
			if (!bytes && listed.has(path)) unread.set(path, undefined);
			return bytes;
		} catch (e) {
			unread.set(path, e);
			return undefined;
		}
	};

	/** Reads a file and what it names, under the masks known for it so far. */
	const visit = async (path: string, masks: Found['masks']) => {
		const bytes = found.get(path)?.bytes ?? (await reading(path));
		if (!bytes) return;
		const names = new Set<string>();
		const f: Found = {
			bytes,
			masks,
			result: asCarried(bytes),
			unused: [],
			names
		};
		found.set(path, f);
		const side = sideOf(path, schemas);
		const own = side ? undefined : await optionsBeside(path, reading);
		if (own?.unknown) f.result = 'settings';
		else if (own)
			f.result = await maskedFile(
				path,
				bytes,
				[masksOf(own.auiOptions), ...masks.values()].filter(
					(m) => m !== undefined
				),
				own.auiOptions,
				doc.hidden,
				doc.locale,
				(value) => (f.unused = unusedMasksOf(path, value, own))
			).catch(() => 'unreadable' as const);
		if (typeof f.result === 'string') return;
		const { aui, schema, css } = sidecarNames(path);
		for (const beside of side ? [] : [aui, schema, css])
			if (listed.has(beside)) names.add(beside);
		const carried = f.result;
		if (!carried.text || carried.bytes.length > SCANNED_BYTES) return;
		const text = decoder.decode(carried.bytes);
		for (const n of filesNamedIn(text, folderOf(path), files)) names.add(n);
		const named = side ? undefined : localSchemaPath(text);
		if (named) schemas.add(joinPath(folderOf(path), named));
		// A schema's own files are parts of it.
		if (side === 'schema') for (const n of names) schemas.add(n);
		const shown = isMarkdownName(path) ? parseMarkdown(text) : undefined;
		for (const n of names)
			queue.push({
				path: n,
				// What a document masks is masked in the files of its files too.
				masks: Object.assign(
					{},
					...[own?.auiOptions ?? {}, ...masks.values()].map((auiOptions) =>
						masksFor(n, { value: shown, auiOptions, dir: folderOf(path) })
					)
				) as AuiOptions
			});
	};

	for (let next = queue.shift(); next; next = queue.shift()) {
		const { path, masks } = next;
		const known = found.get(path);
		const all = new Map(known?.masks);
		if (masks && Object.keys(masks).length) all.set(stringify(masks), masks);
		if (known && all.size === known.masks.size) continue;
		await visit(path, all);
	}
	if (unread.size) throw notExported(unread);

	// Masks found late can hide a name: only what is still named goes.
	const out: Carried = { files: new Map(), left: [], telling: [], unused: [] };
	const seen = new Set<string>();
	const waiting = [...first];
	for (let path = waiting.shift(); path !== undefined; path = waiting.shift()) {
		if (seen.has(path)) continue;
		seen.add(path);
		const f = found.get(path);
		if (!f) continue;
		const side = sideOf(path, schemas);
		const result = side ? withoutHidden(side, f.bytes, doc.hidden) : f.result;
		if (typeof result === 'string') {
			out.left.push({ path, why: result });
			continue;
		}
		if (
			!side
			&& result.text
			&& result.bytes.length <= SCANNED_BYTES
			&& doc.hidden.tellsIn(decoder.decode(result.bytes))
		)
			out.telling.push(path);
		out.files.set(path, result);
		out.unused.push(...f.unused);
		waiting.push(...f.names);
	}
	return out;
}

/** Leaves the values masks hide out of what lies beside the data. */
function withoutHidden(
	side: 'aui' | 'schema' | 'css',
	bytes: Uint8Array,
	hidden: HiddenValues
): CarriedFile | LeftOutFor {
	if (!hidden.any) return asCarried(bytes);
	const text = new TextDecoder().decode(bytes);
	const left = {
		aui: () => hidden.inAuiText(text),
		schema: () => hidden.inSchemaText(text),
		css: () => hidden.inText(text)
	}[side]();
	if (left === undefined) return 'unreadable';
	return asCarried(left === text ? bytes : new TextEncoder().encode(left));
}

/**
 * Says, a sentence each, which files an export leaves out and why, which show what is masked elsewhere, and
 * which masks of theirs hide nothing.
 */
export const carriedNotes = ({
	left,
	telling,
	unused
}: Pick<Carried, 'left' | 'telling' | 'unused'>): string[] => [
	...left.map(({ path, why }) => t(`carried.${why}` as const, { file: path })),
	...telling.map((path) => t('carried.telling', { file: path })),
	...unused.map(unusedMaskText)
];
