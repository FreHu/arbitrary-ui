// Finds what a document shows or links to: what the page draws from a file, and where its links lead. A file's name
// in a sentence or in code is neither. documentFiles looks them up among the files of its folder, for an export;
// documentLinks gives them as written, for a list that says which aren't there.
import {
	bareName,
	optionsAt,
	parsePattern,
	type OptionLayers
} from '../infer/aui';
import { isOpenApi, openApiOptions } from '../infer/formats/openapi';
import {
	MarkdownDoc,
	markdownReferences,
	type MarkdownBlock,
	type MarkdownReference
} from '../infer/markdown';
import { placedOptions, readied } from '../infer/as-shown';
import { isPrimitive } from '../infer/shape';
import { shownTable } from '../infer/shown-table';
import { formatValue } from '../infer/values';
import { openedText } from '../infer/values/mask';
import { isImageLink } from '../infer/values/media';
import { own } from '../infer/record';
import { fileTypeOf, valueKinds } from '../plugins';
import { isDataName } from '../infer/file-names';
import { hasScheme, resolvedSegments } from '../infer/guards';
import { extensionOf } from './file-name';
import { folderPath, urlPath } from './folder-path';
import { SKIPPED } from './walk-below';

/** Holds a file a document shows or links to. */
export interface DocumentFile {
	/** Holds its path from the folder's root, as the listing has it. */
	path: string;
	/** Holds the path as the document writes it: `./my%20plan.md#costs`. */
	written: string;
	/** Says the page draws the file's content in place: an image, an embed, a song. Else a link leads to it. */
	shown: boolean;
	/** Says it is a part of the document, which a `$ref` stands for: what is in it is the document's. */
	part?: true;
}

/** Tells whether a value of this kind (formatValue) draws the file it names: a picture, a sound, a PDF. */
export const drawsFile = (kind: string) =>
	kind === 'image' || valueKinds().some((k) => k.kind === kind);

/** Holds the files of a folder, for paths to be looked up in. */
export class FolderFiles {
	readonly #files: ReadonlySet<string>;
	readonly #extensions: ReadonlySet<string>;

	constructor(files: Iterable<string>) {
		this.#files = new Set(files);
		this.#extensions = new Set([...this.#files].map(extensionOf));
	}

	/**
	 * Finds the file `path` names from the folder `dir`. One without an extension (`LICENSE`) counts only where a
	 * link leads there, `linked`: in data it is a word. A folder's list lacks those (filesBelow), so its path is given
	 * as it is, there or not, but for the folders and files a list never looks into.
	 */
	at(
		dir: string,
		path: string | undefined,
		linked = false
	): string | undefined {
		if (!path) return undefined;
		// Told from the end first: most texts of a large document are no path.
		const extension = extensionOf(path.trim());
		if (extension ? !this.#extensions.has(extension) : !linked)
			return undefined;
		const found = folderPath(dir, path);
		if (!found || this.#files.has(found)) return found;
		return extension || found.split('/').some((part) => SKIPPED.test(part))
			? undefined
			: found;
	}
}

/** Matches what starts a link or an image, where a text is shown as markdown. */
const MAY_LINK = /\]\(|\[\[|\]:|<(?:a|img|source)\s/i;

/** Matches what may end a path in an address: a query or a heading. */
const ADDRESS = /[#?%]/;

/** Holds a place where a document refers to something, by its address as written. */
interface Reference extends MarkdownReference {
	/** Marks a value that only looks like a path: whether it is one, the folder's files say. */
	unsure?: true;
	/** Marks a `$ref` (DocumentFile.part). */
	part?: true;
}

/**
 * Lists the files among `files` that a document read from the folder `dir` shows or links to, each once, shown where
 * it is both (references). A path in data that the page writes as text is neither: nobody can open it there. `at` says where `value` sits in the document its options are for.
 */
export function documentFiles(
	value: unknown,
	dir: string,
	files: FolderFiles,
	options: Partial<OptionLayers> = {},
	at: readonly (string | number)[] = []
): DocumentFile[] {
	const out = new Map<string, DocumentFile>();
	const named = (v: string) => {
		if (files.at(dir, v) !== undefined) return 'file';
		return ADDRESS.test(v)
			&& v.length <= LONGEST_PATH
			&& files.at(dir, urlPath(v)) !== undefined
			? 'address'
			: undefined;
	};
	for (const r of references(value, named, options, at, true)) {
		const { address: written, file, shown, part } = r;
		if (r.unsure && !part) continue;
		const path = files.at(dir, file ? written : urlPath(written), !part);
		if (path === undefined) continue;
		const known = out.get(path);
		if (!known || (shown && !known.shown))
			out.set(path, {
				path,
				written,
				shown,
				...((part || known?.part) && { part: true })
			});
		else if (part) known.part = true;
	}
	return [...out.values()];
}

/** Holds what a document shows or links to, by where it leads, whether anything is there or not. */
export interface DocumentLink {
	/** Holds its address, as a link writes it: `./my%20plan.md`, without the heading. */
	href: string;
	/** Holds the path it names, `.` and `..` worked out, or the address itself where that is none (a page on the web). */
	path: string;
	/** Says the address is on the web, not in the folder. */
	web: boolean;
	/** Says the page draws it in place, at least once. */
	shown: boolean;
	/** Counts the places that refer to it. */
	times: number;
	/** Marks a value that only looks like a path: a list leaves it out unless the file is there. */
	unsure?: true;
}

/**
 * Lists what a document shows or links to (references), each once, in its order: links to several headings of a file are
 * one. Links within the document, and addresses that are neither a path nor a web page's (`mailto:`), are left out.
 */
export function documentLinks(
	value: unknown,
	options: Partial<OptionLayers> = {}
): DocumentLink[] {
	const out = new Map<string, DocumentLink>();
	for (const r of references(value, looksNamed, options, [])) {
		const written = r.address.trim();
		const web = !r.file && /^(?:https?:)?\/\//i.test(written);
		if (!web && hasScheme(written)) continue;
		const path = web ? written.replace(HEADING, '') : pathOf(r);
		if (!path) continue;
		const known = out.get(path);
		if (!known) {
			out.set(path, {
				href: r.file ? encodedPath(written) : written.replace(HEADING, ''),
				path,
				web,
				shown: r.shown,
				times: 1,
				...(r.unsure && { unsure: true })
			});
			continue;
		}
		known.times++;
		known.shown ||= r.shown;
		if (!r.unsure) delete known.unsure;
	}
	return [...out.values()];
}

/** Matches a heading in an address; `#/…` and `#!…` name another page of a site that is one page. */
const HEADING = /#(?![/!]).*$/s;

/** Writes a path as an address: `my plan.md` → `my%20plan.md`. */
export const encodedPath = (path: string) =>
	path.split('/').map(encodeURIComponent).join('/');

/** Works out the path a reference names, one from the root with its `/`; an address that doesn't decode stays as written. */
function pathOf({ address, file }: Reference): string {
	const path = file ? address.trim() : urlPath(address);
	if (path === undefined) return address.trim().replace(/[?#].*$/s, '');
	const segments = resolvedSegments(path, true)!.join('/');
	return path.startsWith('/') ? `/${segments}` : segments || '.';
}

/** Tells by its name alone whether a value may be a path to a file the viewer shows. */
function looksNamed(v: string): 'file' | undefined {
	return v.length <= LONGEST_PATH
		&& !/[\n\\]/.test(v)
		&& !hasScheme(v)
		&& !v.startsWith('//')
		&& (isDataName(v) || !!fileTypeOf(v) || isImageLink(v, []))
		? 'file'
		: undefined;
}

/**
 * Lists every place a document shows or links to something, in its order. Markdown: its links, images and embeds, those
 * in its own HTML too, and what a plugin draws a fenced block from. Data: each value that `named` says is a path as a
 * whole, those in a text of JSON too, and the links of a text shown as markdown; with `formulas`, where the `link`
 * option leads from each too. `at` says where `value` sits in the document its options are for.
 */
function references(
	value: unknown,
	/** Says whether a value is a file's name as it is, or an address with escapes, a query or a heading. */
	named: (v: string) => 'file' | 'address' | undefined,
	options: Partial<OptionLayers>,
	at: readonly (string | number)[],
	formulas = false
): Reference[] {
	const out: Reference[] = [];
	const layers = {
		schemaOptions: options.schemaOptions,
		auiOptions: placedOptions(value, options.auiOptions ?? {}, at)
	};
	// One at a time: a large text holds more than a call takes arguments.
	const addReferences = (found: readonly MarkdownReference[]) => {
		for (const r of found) out.push(r);
	};
	const openApi = isOpenApi(value);
	const path = [...at];
	const { linked, computes } = formulas ? formulasIn(layers) : NO_FORMULAS;
	/** Adds where the `link` option of the field `key` of `item` leads, whose value is `v`. */
	const addLink = (key: string, v: unknown, item: unknown) => {
		const f = shownAs(key, v as string, item);
		if (!drawsFile(f.kind) && f.href !== undefined)
			out.push({ address: f.href, shown: false });
	};
	/** Adds what the columns that the `compute` option adds to the table at `v` show, and the links that read them. */
	const addComputed = (v: unknown, parent: unknown) => {
		if (!optionsAt(layers, path)?.compute) return;
		const last = path.at(-1);
		const table = shownTable(
			v,
			typeof last === 'string' ? last : undefined,
			parent,
			[...path],
			(at) => optionsAt(layers, at),
			{ budgetMs: Infinity }
		);
		if (!table) return;
		const given = table.columns.filter(
			(c) => linked.has(c) && !table.types.has(c)
		);
		for (const { key, cells } of table.rows) {
			for (const c of table.types.keys())
				inside([key, c], () => walk(cells[c], c, cells));
			for (const c of given)
				if (isPrimitive(cells[c]))
					inside([key, c], () => addLink(c, cells[c], cells));
		}
	};
	const shownAs = (key: string | undefined, v: string, parent: unknown) => {
		const options = optionsAt(layers, path);
		return formatValue(
			key,
			v,
			parent,
			{},
			openApi ? openApiOptions(key, options) : options
		);
	};
	const text = (key: string | undefined, v: string, parent: unknown) => {
		const as = named(v);
		if (as) {
			const shown = drawsFile(shownAs(key, v, parent).kind);
			out.push({
				address: v,
				shown,
				...(as === 'file' && { file: true }),
				...(!shown && { unsure: true }),
				...(key === '$ref' && { part: true })
			});
		} else if (MAY_LINK.test(v) && shownAs(key, v, parent).kind === 'markdown')
			addReferences(markdownReferences(v));
		// The page opens a text of JSON, and draws what is in it.
		else for (const part of openedText(v)?.parts ?? []) walk(part, key, parent);
	};
	// Shared parts (a YAML alias, a resolved `$ref`) are read once.
	const seen = new Set<object>();
	const walk = (v: unknown, key: string | undefined, parent: unknown) => {
		// An item of a list shows without what holds the list.
		if (key && linked.has(key) && v !== null && typeof v !== 'object')
			addLink(key, v, typeof path.at(-1) === 'number' ? undefined : parent);
		if (typeof v === 'string') return text(key, v, parent);
		if (v === null || typeof v !== 'object' || seen.has(v)) return;
		seen.add(v);
		if (v instanceof MarkdownDoc) return markdown(v);
		if (computes) addComputed(v, parent);
		for (const [k, x] of Array.isArray(v) ? v.entries() : Object.entries(v)) {
			path.push(k);
			walk(
				x,
				typeof k === 'string' ? k : key,
				typeof k === 'string' ? v : parent
			);
			path.pop();
		}
	};
	const markdown = (doc: MarkdownDoc) => {
		addReferences(markdownReferences(doc));
		inside(['frontMatter'], () => walk(doc.frontMatter, undefined, undefined));
		for (const [i, b] of doc.blocks.entries()) {
			if (b.kind === 'embed')
				addReferences([{ address: b.path, file: true, shown: true }]);
			else if (b.kind === 'data')
				inside(['blocks', i, 'value'], () =>
					walk(asRead(b.value), undefined, undefined)
				);
			else if (b.kind === 'table') table(b, ['blocks', i, 'rows']);
		}
	};
	const table = (
		b: Extract<MarkdownBlock, { kind: 'table' }>,
		place: readonly (string | number)[]
	) => {
		for (const written of [...(b.links ?? []), ...(b.past ?? [])])
			addReferences(markdownReferences(written));
		if (computes) inside(place, () => addComputed(b.rows, undefined));
		for (const [r, row] of b.rows.entries())
			for (const [c, cell] of Object.entries(row)) {
				const markup = own(b.markup, c)?.[r];
				if (markup) addReferences(markdownReferences(markup));
				else inside([...place, r, c], () => walk(cell, c, row));
			}
	};
	const inside = (steps: readonly (string | number)[], run: () => void) => {
		path.push(...steps);
		run();
		path.length -= steps.length;
	};
	/** Gives data as the page reads it, wrappers off, where that says which table a `compute` option is for. */
	const asRead = (v: unknown) => (computes ? readied(v).value : v);
	walk(asRead(value), undefined, undefined);
	return out;
}

const NO_FORMULAS = { linked: new Set<string>(), computes: false };

/** Names the fields with a `link` option, and tells whether any option is `compute`: most data has neither. */
function formulasIn({ auiOptions, schemaOptions = {} }: OptionLayers) {
	const linked = new Set<string>();
	let computes = false;
	for (const [key, { link, compute }] of [
		...Object.entries(auiOptions),
		...Object.entries(schemaOptions)
	]) {
		computes ||= !!compute;
		const name =
			bareName(key)?.name
			?? parsePattern(key)?.findLast((s) => s !== '*' && !/^\d+$/.test(s));
		if (link && name !== undefined) linked.add(name);
	}
	return { linked, computes };
}

/** Limits how long a text is read as an address: no path is longer (folderPath). */
const LONGEST_PATH = 2048;
