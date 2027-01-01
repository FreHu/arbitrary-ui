// Finds the files beside a document that an exported page carries: every file the document shows or links to
// (document-files.ts), the aui file, schema and CSS beside each, and what those among them that are documents show in
// turn, each with its masks applied (masked-file.ts). What a linked file links to stays behind. Code, logs and plain
// text that go refer to nothing.
// What options and schemas use is read from them (option-files.ts, a schema's `$ref`s), what CSS names is found in its
// text, as written or escaped (filesNamedIn).
import { t } from '../i18n/language.svelte';
import { layeredOptions, type AuiOptions, type Path } from '../infer/aui';
import { namedLeftOut } from '../infer/left-out';
import { stringify } from '../infer/json';
import type { DataUsing } from '../infer/used-keys';
import { refsLeftOut, webAddress } from '../infer/schema/schema-refs';
import { readLoosely } from '../infer/aui-edit';
import { optionFiles, type OptionFile } from './option-files';
import { isDataName } from '../infer/file-names';
import { isMarkdownName, MarkdownDoc, parseMarkdown } from '../infer/markdown';
import {
	documentFiles,
	FolderFiles,
	type DocumentFile
} from './document-files';
import { decodeStart, textIn, type ReadBytes } from './text-in';
import { baseName, extensionOf } from './file-name';
import { folderAuiFor, type GoingFile } from './folder-aui-out';
import { folderOf, joinPath, urlPath } from './folder-path';
import type { HiddenValues } from './hidden-values';
import {
	asCarried,
	linksFor,
	maskedFile,
	masksFor,
	masksOf,
	optionsBeside,
	readData,
	unusedMasksOf,
	type CarriedFile,
	type LeftOutFor
} from './masked-file';
import { AUI_FILE, companionName, FOLDER_AUI, sidecarNames } from './sidecar';
import { unusedMaskText, type UnusedMask } from './sidecar-options';
import { SCHEMA_WITHIN, schemasNamed } from './named-schema';
import { OverReadLimit, Refusal } from './unreadable';
import { assignOwn } from '../infer/record';

/** Caps a text file looked into for what it refers to; a larger one is carried, not read. */
const SCANNED_BYTES = 8 * 1024 * 1024;

/** Matches a program's log, which refers to no file: the names in it are its words. Records (`.jsonl`) are data. */
const LOG_NAME = /\.log$/i;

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

/**
 * Matches a character written as an escape: `%20` in a link (a run of them spells one letter past ASCII),
 * `\u00e9` in JSON, and a backslash before punctuation or a space, as markdown, JSON and CSS write it.
 */
const ESCAPE = /(?:%[\da-f]{2})+|\\u[\da-f]{4}|\\[ -/:-@[-`{-~]/gi;

/** Holds a text with its escapes read, and marks the characters that were written as one. */
interface Unescaped {
	text: string;
	escaped: Uint8Array;
}

/** Reads the escapes in `text`, as whoever follows a name there does; undefined where it has none. */
function unescaped(text: string): Unescaped | undefined {
	let escaped: Uint8Array | undefined;
	let shorter = 0;
	const out = text.replace(ESCAPE, (written: string, at: number) => {
		let said = written.slice(1);
		if (written.startsWith('%'))
			try {
				said = decodeURIComponent(written);
			} catch {
				return written;
			}
		else if (said.length > 1)
			said = String.fromCharCode(parseInt(said.slice(1), 16));
		// Never longer than the text as written.
		escaped ??= new Uint8Array(text.length);
		escaped.fill(1, at - shorter, at - shorter + said.length);
		shorter += written.length - said.length;
		return said;
	});
	return escaped && { text: out, escaped };
}

/**
 * Tells whether `text` names a path at `[start, end)`, not a part of a longer one. A character written as
 * an escape is part of a name, whatever it is: `My%20a.csv` names no `a.csv`.
 */
function standsAlone(
	text: string,
	start: number,
	end: number,
	escaped?: Uint8Array
): boolean {
	let before = start;
	// `./orders.csv` names `orders.csv`.
	if (text.startsWith('./', before - 2)) before -= 2;
	if (escaped?.[before - 1] || escaped?.[end]) return false;
	if (before > 0 && PATH_CHAR.test(text[before - 1])) return false;
	const after = text[end];
	if (after === undefined) return true;
	// `orders.csv.bak` is another file; `orders.csv.` ends a sentence.
	if (after === '.') return !PATH_CHAR.test(text[end + 1] ?? ' ');
	return !PATH_CHAR.test(after);
}

/**
 * Finds which of `files` (paths from the root) the text in the folder `dir` names: by its path from
 * `dir` or from the root after a `/`, as it is or with any of its characters escaped
 * (`my%20song%281%29.flac`). Only names with an extension count.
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
		for (const written of [rel, `/${file}`]) {
			const lengths = byExt.get(ext) ?? new Map<number, Map<string, string>>();
			byExt.set(ext, lengths);
			const named = lengths.get(written.length) ?? new Map<string, string>();
			lengths.set(written.length, named);
			named.set(written, file);
		}
	}
	const found = new Set<string>();
	const look = ({ text, escaped }: Partial<Unescaped> & { text: string }) => {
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
					if (file && standsAlone(text, start, end, escaped)) found.add(file);
				}
			}
		}
	};
	look({ text });
	const read = unescaped(text);
	if (read) look(read);
	return found;
}

/** Holds the document an export carries files for. */
export interface CarryingDocument {
	/** Holds its value as the export writes it, masked, and the options that show it, whose masks reach its files. */
	value: unknown;
	auiOptions: AuiOptions;
	/** Holds what its schema and the data state, under those options: a text may show as markdown by it. */
	schemaOptions?: AuiOptions;
	/** Says where the value sits in the document the options are for. */
	path?: Path;
	/** Holds what its masks hide, and gets what the files' own hide. */
	hidden: HiddenValues;
	/** Holds the reader's locale, which an old encoding is guessed by. */
	locale?: string;
	/**
	 * Lists the files whose content the document holds already (itself, an embed read into its place): what
	 * lies beside each must read too.
	 */
	holds?: readonly string[];
	/** Lists the files its options use (optionFiles). */
	named?: ReadonlyMap<string, OptionFile>;
	/**
	 * Names the linked files that go, those that linked files link to among them, by path from the root. Unset, the ones
	 * the document links to itself. What a file that goes shows always goes with it.
	 */
	linked?: ReadonlySet<string>;
	/**
	 * Tells whether a markdown file may be read here: one it refuses, which would freeze the page, goes without being
	 * looked through for what it refers to. Unset, each is read.
	 */
	readable?: (text: string, path: string) => Promise<boolean>;
	/** Gets the files each file carried brings along, by its path: for a host that may leave some of them out. */
	referred?: Map<string, ReadonlySet<string>>;
}

/** Holds the files an export carries, and what it says of the others. */
export interface Carried {
	files: Map<string, CarriedFile>;
	/** Lists the files the document shows or links to that stay behind, and why. */
	left: { path: string; why: LeftOutFor }[];
	/** Lists the files that go only because a link leads to them, where there are any. */
	linked?: string[];
	/** Lists the masks the own aui files of the files carried set that hide nothing in them. */
	unused: UnusedMask[];
	/** Holds the data files carried that a folder's `aui.json` was cut to, as they go, by path (folderAuiFor). */
	data?: Map<string, GoingFile>;
}

/**
 * Says how a file is referred to: it is a `part` of what refers to it or applies to it (a `$ref`, an aui file, a
 * schema), it is `shown` there, or only `linked`.
 */
type ReferredAs = 'part' | 'shown' | 'linked';
const STRENGTH: Record<ReferredAs, number> = { linked: 0, shown: 1, part: 2 };

/**
 * Says what a file is to the document: its `own`, as the page shows it in its place, so its links are the page's;
 * `linked`, one step away, whose links aren't followed; or `beyond`, which stays behind. One beyond is read only where
 * a mask reaches it: the document's options may list what that hides in it.
 */
type Place = 'own' | 'linked' | 'beyond';
const NEARNESS: Record<Place, number> = { beyond: 0, linked: 1, own: 2 };

/** Holds a file found, while others that refer to it may still bring masks of theirs. */
interface Found {
	bytes: Uint8Array;
	result: CarriedFile | LeftOutFor;
	unused: UnusedMask[];
	/** Holds the options that apply to it, for data. */
	auiOptions?: AuiOptions;
	/** Holds the files it refers to or that lie beside it. */
	names: Map<string, ReferredAs>;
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

/**
 * Lists the schemas named for the data file at `path` that starts with `text`, by path from the root, with its
 * folder's `aui.json` where that names the one it goes by: without it, whoever reads the export finds none.
 */
function schemasOf(
	path: string,
	text: string,
	aui: { own?: string; folder?: string } | undefined,
	listed: ReadonlySet<string>
): { schemas: string[]; folderAui?: string } {
	const { first, last } = schemasNamed({
		name: path,
		text,
		auiText: aui?.own,
		folderAuiText: aui?.folder
	});
	const at = (name: string) => joinPath(folderOf(path), name);
	const own = first.flatMap((s) => (s.path === undefined ? [] : at(s.path)));
	if (!last || [...own, sidecarNames(path).schema].some((s) => listed.has(s)))
		return { schemas: own };
	return {
		schemas: last.path === undefined ? own : [...own, at(last.path)],
		folderAui: at(FOLDER_AUI)
	};
}

/** Notes that a file is referred to, by the strongest way it is. */
function put(names: Map<string, ReferredAs>, path: string, as: ReferredAs) {
	const known = names.get(path);
	if (known === undefined || STRENGTH[as] > STRENGTH[known])
		names.set(path, as);
}

/** Says how a document refers to a file it shows or links to. */
function asReferred({ part, shown }: DocumentFile): ReferredAs {
	if (part) return 'part';
	return shown ? 'shown' : 'linked';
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
 * Reads the files among `files` (paths from the document's folder) that the document shows or links to (documentFiles)
 * and that `texts`, its CSS, name, with the aui file, schema and CSS beside each, and what each shows in turn. What a
 * linked file links to stays behind, unless the document names it among those that go (CarryingDocument.linked).
 * Each goes with its masks applied (maskedFile): its own aui file's, its folder's, and those of what names
 * it. The aui files go without the values any mask hides. `read` gives undefined for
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
	const found = new Map<string, Found>();
	const failed = new Map<string, unknown>();
	const schemas = new Set<string>();
	const addSchemas = (named: ReadonlyMap<string, OptionFile>) => {
		for (const [path, as] of named) if (as === 'schema') schemas.add(path);
	};
	const folder = new FolderFiles(files);
	if (doc.named) addSchemas(doc.named);
	/** Holds what the document itself refers to. */
	const first = new Map<string, ReferredAs>();
	for (const f of documentFiles(doc.value, '', folder, doc, doc.path))
		put(first, f.path, asReferred(f));
	for (const [path, as] of doc.named ?? [])
		put(first, path, as === 'schema' ? 'part' : as);
	for (const path of filesNamedIn(texts.join('\n'), '', files))
		put(first, path, 'part');

	/** Says what a file is that one in the place `from` refers to. */
	const placeOf = (
		from: Place | 'document',
		path: string,
		as: ReferredAs
	): Place => {
		if (from === 'beyond') return from;
		if (as === 'part') return from === 'document' ? 'own' : from;
		// A file shown inside another shown one is a link on the page: what it shows goes, what it links to doesn't.
		if (as === 'shown') return from === 'document' ? 'own' : 'linked';
		const goes = doc.linked ? doc.linked.has(path) : from !== 'linked';
		return goes ? 'linked' : 'beyond';
	};

	const places = new Map<string, Place>();
	/** Holds the masks each file gets, from every file that refers to it. */
	const masks = new Map<string, Map<string, AuiOptions>>();
	const queue = new Set<string>();
	/** Holds what a document that embeds a file says of the links in it (linksFor). */
	const links = new Map<string, AuiOptions>();
	/** Notes that `path` is referred to from `from`, and under which masks; has it read, again where that says more. */
	const refer = (
		from: Place | 'document',
		path: string,
		as: ReferredAs,
		under: AuiOptions | undefined,
		leading: AuiOptions | undefined
	) => {
		const known = masks.get(path) ?? new Map<string, AuiOptions>();
		masks.set(path, known);
		const before = known.size;
		if (under && Object.keys(under).length) known.set(stringify(under), under);
		const was = places.get(path);
		const place = placeOf(from, path, as);
		const now = was && NEARNESS[was] >= NEARNESS[place] ? was : place;
		places.set(path, now);
		if (now === 'beyond' && !known.size) return;
		const led = links.get(path) ?? {};
		const leads = layeredOptions(led, leading ?? {});
		const more = stringify(leads) !== stringify(led);
		if (more) links.set(path, leads);
		if (now !== was || known.size > before || more) queue.add(path);
	};

	const bytesRead = new Map<string, Promise<Uint8Array | undefined>>();
	/** Reads a file once, and notes one that is there and can't be read: the walk goes on, to name all that go. */
	const reading: ReadBytes = (path) => {
		const known = bytesRead.get(path);
		if (known) return known;
		const bytes = (async () => {
			try {
				const bytes = await read(path);
				if (!bytes && listed.has(path)) failed.set(path, undefined);
				return bytes;
			} catch (e) {
				failed.set(path, e);
				return undefined;
			}
		})();
		bytesRead.set(path, bytes);
		return bytes;
	};

	/** Lists the files a schema or CSS in the folder `dir` uses. */
	const sideNames = (side: 'schema' | 'css', text: string, dir: string) =>
		side === 'css'
			? filesNamedIn(text, dir, files)
			: new Set(
					refsLeftOut(text, {}).flatMap(
						(ref) => folder.at(dir, urlPath(ref)) ?? []
					)
				);
	/** Adds the files options use, read from the folder `dir`, to `names`. */
	const addOptionFiles = (
		names: Found['names'],
		options: unknown,
		dir: string
	) => {
		const used = optionFiles(options, dir, folder);
		addSchemas(used);
		for (const [path, as] of used)
			put(names, path, as === 'schema' ? 'part' : as);
	};

	/** Tells whether the file at `path` is markdown that isn't to be read here. */
	const refused = async (path: string, bytes: Uint8Array) =>
		!!doc.readable
		&& isMarkdownName(path)
		&& bytes.length <= SCANNED_BYTES
		&& !(await doc.readable(textIn(bytes), path));

	/** Reads a file and what it refers to, under the masks known for it so far. */
	const visit = async (path: string) => {
		const bytes = await reading(path);
		if (!bytes) return;
		const around = [...(masks.get(path)?.values() ?? [])];
		const names: Found['names'] = new Map();
		const f: Found = {
			bytes,
			result: asCarried(bytes),
			unused: [],
			names
		};
		found.set(path, f);
		const side = sideOf(path, schemas);
		const own = side ? undefined : await optionsBeside(path, reading);
		f.auiOptions = own?.auiOptions;
		// One that stays behind speaks for itself alone: what it masks says nothing of the files that go.
		const ownMasks =
			own && places.get(path) !== 'beyond'
				? masksOf(own.auiOptions)
				: undefined;
		const applied = [ownMasks, ...around].filter((m) => m !== undefined);
		if (own?.unknown) f.result = 'settings';
		else if (own && (await refused(path, bytes)))
			f.result = applied.length
				? 'unreadable'
				: { ...asCarried(bytes), unlooked: true };
		else if (own)
			f.result = await maskedFile(
				path,
				bytes,
				applied,
				own.auiOptions,
				doc.hidden,
				doc.locale,
				(value) => (f.unused = unusedMasksOf(path, value, own))
			).catch(() => 'unreadable' as const);
		if (typeof f.result === 'string') return;
		const shown = await addNames(path, f.result, side, own, names);
		for (const [n, as] of names)
			refer(
				places.get(path)!,
				n,
				as,
				// What a document masks is masked in the files of its files too.
				assignOwn(
					{},
					...[ownMasks ?? {}, ...around].map((auiOptions) =>
						masksFor(n, { value: shown, auiOptions, dir: folderOf(path) })
					)
				),
				own
					&& linksFor(n, {
						value: shown,
						auiOptions: own.auiOptions,
						dir: folderOf(path)
					})
			);
	};

	/** Adds to `names` what the file at `path` refers to and what lies beside it. Gives a markdown file as read. */
	const addNames = async (
		path: string,
		carried: CarriedFile,
		side: ReturnType<typeof sideOf>,
		own: Awaited<ReturnType<typeof optionsBeside>> | undefined,
		names: Found['names']
	): Promise<MarkdownDoc | undefined> => {
		const dir = folderOf(path);
		const { aui, schema, css } = sidecarNames(path);
		for (const beside of side ? [] : [aui, schema, css])
			if (listed.has(beside)) put(names, beside, 'part');
		// Its folder's options apply to it wherever it is read.
		if (own?.fromFolder) {
			put(names, joinPath(dir, FOLDER_AUI), 'part');
			addOptionFiles(names, own.auiOptions, dir);
		}
		if (!side) {
			const start = carried.text
				? decodeStart(carried.bytes, 4 * SCHEMA_WITHIN)
				: '';
			const named = schemasOf(path, start, own, listed);
			for (const n of named.schemas) schemas.add(n);
			for (const n of [...named.schemas, named.folderAui])
				if (n !== undefined && listed.has(n)) put(names, n, 'part');
		}
		if (
			!carried.text
			|| carried.unlooked
			|| carried.bytes.length > SCANNED_BYTES
		)
			return undefined;
		// It names files its folder has, not files this document shows: what applies to a file is looked through with it.
		if (baseName(path) === FOLDER_AUI) return undefined;
		const text = textIn(carried.bytes);
		if (side === 'aui') addOptionFiles(names, readLoosely(text), dir);
		else if (side)
			for (const n of sideNames(side, text, dir)) {
				put(names, n, 'part');
				// A schema's own files are parts of it.
				if (side === 'schema') schemas.add(n);
			}
		if (side || !isDataName(path) || LOG_NAME.test(path)) return undefined;
		const auiOptions = own?.auiOptions ?? {};
		const markdown = isMarkdownName(path) ? parseMarkdown(text) : undefined;
		const value =
			markdown
			?? (
				await readData(path, carried.bytes, auiOptions, doc.locale, {
					whole: true
				})
			)?.value;
		const over = links.get(path);
		for (const f of documentFiles(value, dir, folder, {
			auiOptions: over ? layeredOptions(auiOptions, over) : auiOptions
		}))
			put(names, f.path, asReferred(f));
		return markdown;
	};

	for (const [path, as] of first)
		refer(
			'document',
			path,
			as,
			masksFor(path, { ...doc, dir: '' }),
			linksFor(path, { ...doc, dir: '' })
		);
	const goes = (path: string) => (places.get(path) ?? 'beyond') !== 'beyond';
	// What lies beside a file that goes, or that the document holds, and can't be read is named too, not at the next try.
	for (const path of [...(doc.holds ?? []), ...[...first.keys()].filter(goes)])
		for (const beside of besideOf(path))
			if (listed.has(beside)) await reading(beside);
	for (const path of queue) {
		queue.delete(path);
		await visit(path);
	}
	// One that stays behind stops nothing.
	const needed = new Set(
		[...(doc.holds ?? []), ...[...places.keys()].filter(goes)].flatMap(
			(path) => [path, ...besideOf(path)]
		)
	);
	const unread = new Map([...failed].filter(([path]) => needed.has(path)));
	if (unread.size) throw notExported(unread);

	// Masks found late can hide a name: only what is still named goes.
	const out: Carried = { files: new Map(), left: [], unused: [] };
	const going = new Map<string, Place>();
	/** Holds the files that go, and whether only links lead to them. */
	const onlyLinked = new Map<string, boolean>();
	const waiting: string[] = [];
	const take = (from: Place | 'document', names: Found['names']) => {
		const brought = new Set<string>();
		for (const [path, as] of names) {
			const place = placeOf(from, path, as);
			if (place === 'beyond') continue;
			brought.add(path);
			onlyLinked.set(path, as === 'linked' && (onlyLinked.get(path) ?? true));
			const was = going.get(path);
			if (was === 'own' || was === place) continue;
			going.set(path, place);
			waiting.push(path);
		}
		return brought;
	};
	take('document', first);
	for (let path = waiting.shift(); path !== undefined; path = waiting.shift()) {
		const f = found.get(path);
		if (!f || out.left.some((l) => l.path === path)) continue;
		if (!out.files.has(path)) {
			const side = sideOf(path, schemas);
			const result =
				side === 'aui' ? withoutHidden(f.bytes, doc.hidden) : f.result;
			if (typeof result === 'string') {
				out.left.push({ path, why: result });
				continue;
			}
			out.files.set(path, result);
			out.unused.push(...f.unused);
		}
		const brought = take(going.get(path)!, f.names);
		doc.referred?.set(path, brought);
	}
	const linked = [...out.files.keys()].filter((path) => onlyLinked.get(path));
	if (linked.length) out.linked = linked;
	await cutFolderAuis();
	return out;

	/** Has each folder's `aui.json` that goes say only what applies to the files that go from its folder. */
	async function cutFolderAuis() {
		const data = new Map<string, GoingFile>();
		for (const [path, { bytes }] of [...out.files]) {
			if (baseName(path) !== FOLDER_AUI) continue;
			const dir = folderOf(path);
			for (const [name, file] of out.files) {
				const own = found.get(name)?.auiOptions;
				if (!own || folderOf(name) !== dir) continue;
				if (file.unlooked) {
					data.set(name, {
						name: baseName(name),
						value: undefined,
						auiOptions: own
					});
					continue;
				}
				const read = await readData(name, file.bytes, own, doc.locale, {
					whole: true
				});
				if (read)
					data.set(name, {
						name: baseName(name),
						value: read.value,
						auiOptions: own,
						embedded: await embeddedValues(read.value, dir, out.files, {
							optionsOf: (p) => found.get(p)?.auiOptions,
							locale: doc.locale
						})
					});
			}
			const here = [...data].flatMap(([name, f]) =>
				folderOf(name) === dir ? [f] : []
			);
			const text = folderAuiFor(
				textIn(bytes),
				here,
				(schema) => !!webAddress(schema) || out.files.has(joinPath(dir, schema))
			);
			if (text === undefined) out.files.delete(path);
			else out.files.set(path, asCarried(new TextEncoder().encode(text)));
		}
		if (data.size) out.data = data;
	}
}

/**
 * Reads the files among `files`, those that go, that a markdown file in the folder `dir` embeds, by path from it;
 * undefined for any other `value`. `optionsOf` gives the options that say how one reads.
 */
export async function embeddedValues(
	value: unknown,
	dir: string,
	files: ReadonlyMap<string, CarriedFile>,
	{
		optionsOf,
		locale
	}: {
		optionsOf: (
			path: string
		) => AuiOptions | undefined | Promise<AuiOptions | undefined>;
		locale?: string;
	}
): Promise<ReadonlyMap<string, DataUsing> | undefined> {
	if (!(value instanceof MarkdownDoc)) return undefined;
	const out = new Map<string, DataUsing>();
	for (const b of value.blocks) {
		if (b.kind !== 'embed' || out.has(b.path)) continue;
		const path = joinPath(dir, b.path);
		const file = files.get(path);
		const bytes = file?.unlooked ? undefined : file?.bytes;
		const options = bytes && ((await optionsOf(path)) ?? {});
		const read =
			options
			&& (await readData(path, bytes, options, locale, { whole: true }));
		if (read) out.set(b.path, { value: read.value, auiOptions: options });
	}
	return out;
}

/** Leaves what lists a masked field's values out of an aui file beside the data. */
function withoutHidden(
	bytes: Uint8Array,
	hidden: HiddenValues
): CarriedFile | LeftOutFor {
	if (!hidden.any) return asCarried(bytes);
	const text = textIn(bytes);
	const left = hidden.inAuiText(text);
	if (left === undefined) return 'unreadable';
	return asCarried(left === text ? bytes : new TextEncoder().encode(left));
}

/**
 * Says, a sentence each, which files an export leaves out and why, which show what is masked elsewhere, and
 * which masks of theirs hide nothing.
 */
export const carriedNotes = ({
	left,
	unused
}: Pick<Carried, 'left' | 'unused'>): string[] => [
	...left.map(({ path, why }) => t(`carried.${why}` as const, { file: path })),
	...unused.map(unusedMaskText)
];
