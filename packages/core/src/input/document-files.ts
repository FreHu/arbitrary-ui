// Finds the files a document shows or links to, among those of its folder: what the page draws from a file, and
// where its links lead. A file's name in a sentence or in code is neither.
import { optionsAt, type OptionLayers } from '../infer/aui';
import { isOpenApi, openApiOptions } from '../infer/formats/openapi';
import {
	MarkdownDoc,
	markdownReferences,
	type MarkdownBlock,
	type MarkdownReference
} from '../infer/markdown';
import { placedOptions } from '../infer/as-shown';
import { formatValue } from '../infer/values';
import { own } from '../infer/record';
import { valueKinds } from '../plugins';
import { extensionOf } from './file-name';
import { folderPath, urlPath } from './folder-path';

/** Holds a file a document shows or links to. */
export interface DocumentFile {
	/** Holds its path from the folder's root, as the listing has it. */
	path: string;
	/** Holds the path as the document writes it: `./my%20plan.md#costs`. */
	written: string;
	/** Says the page draws the file's content in place: an image, an embed, a song. Else a link leads to it. */
	shown: boolean;
}

/** Holds the files of a folder, for paths to be looked up in. */
export class FolderFiles {
	readonly #files: ReadonlySet<string>;
	readonly #extensions: ReadonlySet<string>;

	constructor(files: Iterable<string>) {
		this.#files = new Set(files);
		this.#extensions = new Set([...this.#files].map(extensionOf));
	}

	/** Finds the file `path` names from the folder `dir`; only one with an extension counts. */
	at(dir: string, path: string | undefined): string | undefined {
		// Told from the end first: most texts of a large document are no path.
		const extension = path && extensionOf(path.trim());
		if (!extension || !this.#extensions.has(extension)) return undefined;
		const found = folderPath(dir, path);
		return found && this.#files.has(found) ? found : undefined;
	}
}

/** Matches what starts a link or an image, where a text is shown as markdown. */
const MAY_LINK = /\]\(|\[\[|\]:|<(?:a|img|source)\s/i;

/** Matches what may end a path in an address: a query or a heading. */
const ADDRESS = /[#?%]/;

/**
 * Lists the files among `files` that a document read from the folder `dir` shows or links to, each once, shown where
 * it is both. Markdown: its links, images and embeds, those in its own HTML too, and what a plugin draws a fenced
 * block from. Data: each value that is a path as a whole, and the links of a text shown as markdown. `at` says where
 * `value` sits in the document its options are for.
 */
export function documentFiles(
	value: unknown,
	dir: string,
	files: FolderFiles,
	options: Partial<OptionLayers> = {},
	at: readonly (string | number)[] = []
): DocumentFile[] {
	const out = new Map<string, DocumentFile>();
	const layers = {
		schemaOptions: options.schemaOptions,
		auiOptions: placedOptions(value, options.auiOptions ?? {}, at)
	};
	const add = (path: string, written: string, shown: boolean) => {
		const known = out.get(path);
		if (!known || (shown && !known.shown))
			out.set(path, { path, written, shown });
	};
	const addReferences = (found: readonly MarkdownReference[]) => {
		for (const { address, file, shown } of found) {
			const path = files.at(dir, file ? address : urlPath(address));
			if (path !== undefined) add(path, address, shown);
		}
	};
	const openApi = isOpenApi(value);
	const path = [...at];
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
		const named =
			files.at(dir, v)
			?? (ADDRESS.test(v) && v.length <= LONGEST_PATH
				? files.at(dir, urlPath(v))
				: undefined);
		if (named !== undefined) {
			const { kind } = shownAs(key, v, parent);
			add(
				named,
				v,
				kind === 'image' || valueKinds().some((k) => k.kind === kind)
			);
		} else if (MAY_LINK.test(v) && shownAs(key, v, parent).kind === 'markdown')
			addReferences(markdownReferences(v));
	};
	// Shared parts (a YAML alias, a resolved `$ref`) are read once.
	const seen = new Set<object>();
	const walk = (v: unknown, key: string | undefined, parent: unknown) => {
		if (typeof v === 'string') return text(key, v, parent);
		if (v === null || typeof v !== 'object' || seen.has(v)) return;
		seen.add(v);
		if (v instanceof MarkdownDoc) return markdown(v);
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
					walk(b.value, undefined, undefined)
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
	walk(value, undefined, undefined);
	return [...out.values()];
}

/** Limits how long a text is read as an address: no path is longer (folderPath). */
const LONGEST_PATH = 2048;
