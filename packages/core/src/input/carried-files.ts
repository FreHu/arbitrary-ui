// Finds the files beside a document that an exported page carries: every file the document names by
// its path (an embed, an image, a song, a shader), the aui file, schema and CSS beside each, and what
// each text file among them names in turn. Names are found in the text as written, so a part that reads a file beside the
// document needs no list of its own here: naming the file is enough.
import { extensionOf } from './file-name';
import { folderOf } from './folder-path';
import { sidecarNames } from './sidecar';

/** Caps a text file looked into for the names it holds; a larger one is carried, not read. */
const SCANNED_BYTES = 8 * 1024 * 1024;
/** Holds the bytes a file's start is checked for a NUL in, which no text file holds. */
const SNIFFED_BYTES = 8 * 1024;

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

/** Tells whether bytes read as text: no NUL in their start. */
const isText = (bytes: Uint8Array) =>
	!bytes.subarray(0, SNIFFED_BYTES).includes(0);

/** Describes a file an exported page carries. */
export interface CarriedFile {
	bytes: Uint8Array;
	/** Marks a file whose bytes are text, which packs smaller. */
	text: boolean;
}

/**
 * Reads the files among `files` (paths from the document's folder) that `texts` name, with the aui
 * file, schema and CSS beside each, and what each text file among them names from its own folder, to any depth. `read`
 * gives undefined for a file it can't read, which is left out.
 */
export async function carriedFiles(
	texts: readonly string[],
	files: readonly string[],
	read: (path: string) => Promise<Uint8Array | undefined>
): Promise<Map<string, CarriedFile>> {
	const listed = new Set(files);
	const carried = new Map<string, CarriedFile>();
	const decoder = new TextDecoder();
	let next = filesNamedIn(texts.join('\n'), '', files);
	while (next.size) {
		const named = new Set<string>();
		for (const path of next) {
			if (carried.has(path)) continue;
			const bytes = await read(path).catch(() => undefined);
			if (!bytes) continue;
			const text = isText(bytes);
			carried.set(path, { bytes, text });
			const { aui, schema, css } = sidecarNames(path);
			for (const beside of [aui, schema, css])
				if (listed.has(beside) && !carried.has(beside)) named.add(beside);
			if (text && bytes.length <= SCANNED_BYTES)
				for (const f of filesNamedIn(
					decoder.decode(bytes),
					folderOf(path),
					files
				))
					named.add(f);
		}
		next = named;
	}
	return carried;
}
