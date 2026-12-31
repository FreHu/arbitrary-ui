// Makes files of what is compared with an open document: a text no file holds gets a name and a type, so
// that it goes the way of a file dropped with others.
import { numberRepeats } from '@arbitrary-ui/core/infer/formats/csv';
import {
	keptInOrder,
	type SkippedFile
} from '@arbitrary-ui/core/input/combine';
import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
import { editAui } from '@arbitrary-ui/core/infer/aui-edit';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import {
	readAs,
	readFile,
	type ReadFile
} from '@arbitrary-ui/core/input/decode';
import { extensionStart } from '@arbitrary-ui/core/input/file-name';
import type { FolderAui } from '@arbitrary-ui/core/input/read-beside';
import {
	dataFilesAmong,
	isAuiFile,
	loneDataFile,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { fileNameOf } from '@arbitrary-ui/viewer/render/download';
import type { Current } from '#web/workspace/workspace.svelte.ts';
import { extensionFor } from './saved-extension.ts';
import type { ShownDoc } from './shown-doc.svelte.ts';

/** Holds what one side of a comparison is made of. */
export interface SideFiles {
	/** Lists its data file, or several where several were opened as the other side, and their aui files. */
	read: ReadFile[];
	unreadable?: SkippedFile[];
	/** Holds the `aui.json` of its files' folders. */
	folderAui?: FolderAui[];
	/** Names the files the browser remembers among them. */
	remembered?: Current[];
	/** Holds the document it was, to open alone again as the reader left it; unset where its files are read again. */
	doc?: ShownDoc;
}

/** Holds a side of a comparison that has one without a file: what its line above the data is made of. */
export interface Side {
	/** Names it, as its heading does. */
	key: string;
	doc?: ShownDoc;
	remembered?: Current;
}

/** Names the kinds of data that compare with their own kind alone. */
export type Kind = 'object' | 'items' | 'text';

/** Tells what kind of data `value` is, for comparing; undefined for one no comparison is made of. */
export function kindOf(value: unknown): Kind | undefined {
	if (typeof value === 'string') return value.trim() ? 'text' : undefined;
	if (value instanceof MarkdownDoc) return 'text';
	if (Array.isArray(value))
		return value.length && value.every(isPlainObject) ? 'items' : undefined;
	return isPlainObject(value) ? 'object' : undefined;
}

/**
 * Writes the options `doc` shows with, by the names its `data` has: the reader's choices in the view are among them,
 * so a mask set there goes along.
 */
function auiTextOf(doc: ShownDoc, data: string): string {
	return editAui(
		doc.auiRead.invalid ? stringify(doc.auiRead.file) : doc.auiFor(data),
		doc.written.viewEdits.edits
	);
}

/** Puts the options `doc` shows with beside its data file, in place of the ones read with it. */
function withOptionsOf(doc: ShownDoc, data: ReadFile): Promise<ReadFile[]> {
	const aui = auiTextOf(doc, data.decoded.text);
	return Promise.all([
		data,
		...(aui.trim() ? [textFile(sidecarNames(data.name).aui, aui)] : [])
	]);
}

/** Makes a file of `text`. */
const textFile = (name: string, text: string) =>
	readFile(new File([text], name));

/** Names the file `doc` came as, where it isn't the workspace's open one: an example's, one opened once, one sent. */
const ownName = (doc: ShownDoc) =>
	doc.exampleFileName ?? doc.openedData?.name ?? doc.editedFrom;

/** Makes a side of a text no file holds, `doc`, shown or pasted just now. */
export async function sideOfText(doc: ShownDoc): Promise<SideFiles> {
	const name = ownName(doc) ?? `${t('app.pasted')}.${extensionFor(doc.text)}`;
	return {
		read: await withOptionsOf(doc, await textFile(name, doc.text)),
		doc
	};
}

/** Makes a side of the open document `doc`, `onDisk` the file it is where the browser remembers it. */
export async function sideOfShown(
	doc: ShownDoc,
	onDisk: SideFiles | undefined
): Promise<SideFiles> {
	const data = onDisk && loneDataFile(onDisk.read);
	if (data) {
		// Read in the encoding it shows in: one the reader picked isn't in the file to read.
		const picked = doc.guessed.find((f) => f.decoded.by === 'chosen');
		const shown = picked ? readAs(data, picked.decoded.encoding) : data;
		return { ...onDisk, read: await withOptionsOf(doc, shown) };
	}
	// Gone from the disk: its text as last read.
	if (onDisk && doc.currentName) {
		const file = await textFile(doc.currentName, doc.text);
		return { ...onDisk, read: await withOptionsOf(doc, file) };
	}
	// Read from its bytes: they stay its data, whatever the JSON in the editor.
	const opened = doc.openedData;
	if (opened && doc.fromBytes)
		return { read: await withOptionsOf(doc, opened), doc };
	if (doc.exampleId && doc.documentOptions) {
		// A workbook among the examples: its text is JSON, its number formats beside it.
		const file = await textFile(`${doc.exampleId}.json`, doc.text);
		return {
			read: await withOptionsOf(doc, {
				...file,
				auiOptions: doc.documentOptions
			}),
			doc
		};
	}
	return sideOfText(doc);
}

/**
 * Says what is wrong with `name` for the side `side`, one of `sides`, whose files are `read` and whose
 * text has the `keys`, one typed by hand among them; undefined where it can have it. JavaScript puts a key
 * of digits first, which would turn the sides round.
 */
export function sideNameProblem(
	name: string,
	side: Side,
	{
		sides,
		read,
		keys
	}: {
		sides: readonly Side[];
		read: readonly ReadFile[];
		keys: readonly string[];
	}
): string | undefined {
	if (/^\d*$/.test(name)) return t('app.sideNameNumber');
	const data = read.find((f) => f.key === side.key);
	const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
	const taken =
		[...sides.map((s) => s.key), ...keys].some(
			(key) => key !== side.key && same(key, name)
		)
		// Its file's name in a zip, which tells its options from another's.
		|| (!!data
			&& dataFilesAmong(read).some(
				(f) => f !== data && same(f.name, fileNamedAs(data, name))
			));
	if (taken) return t('folders.nameTaken', { name });
	// Read as another file's aui file, CSS or schema, a side would be gone from the comparison.
	const lost =
		!!data
		&& dataFilesAmong(namedAs(read, data, name)).length
			< dataFilesAmong(read).length;
	return lost ? t('app.sideNameOptions') : undefined;
}

/** Tells whether `doc` came without a file: only then is there a name to give it. */
export const isUnnamed = (doc: ShownDoc | undefined) =>
	!!doc && ownName(doc) === undefined && !doc.exampleId;

/** Lists the data files of `sides`, each with the side it is of. */
export const dataOf = (sides: readonly SideFiles[]) =>
	sides.flatMap((side) =>
		dataFilesAmong(side.read).map((data) => ({ side, data }))
	);

/**
 * Names each data file of `sides` as its heading, in their order: files by their names, texts as pasted,
 * a text the reader named in a comparison before by that name.
 */
export function sideNames(sides: readonly SideFiles[]): string[] {
	const pasted = (s: SideFiles) => isUnnamed(s.doc) && !s.doc?.sideName;
	const texts = sides.filter(pasted).length;
	let n = 0;
	const names = sides.flatMap((s) => {
		if (s.doc?.sideName) return [s.doc.sideName];
		if (!pasted(s)) return dataFilesAmong(s.read).map((f) => f.name);
		n++;
		return [
			texts > 1 ? t('app.pastedNumber', { n: String(n) }) : t('app.pasted')
		];
	});
	return keptInOrder(apart(names));
}

/** Tells names that are the same apart, by a number before their extension: `orders (2).json`. */
function apart(names: readonly string[]): string[] {
	return numberRepeats(names, (name, n) => {
		const at = extensionStart(name);
		return `${name.slice(0, at)} (${n})${name.slice(at)}`;
	});
}

/**
 * Lists the files of `sides` to open together: each data file under its heading in `keys`, where there are any.
 * A text gets its heading's name, and so does a file no folder tells from another of its name: the options
 * beside a file are found by its name.
 */
export function filesOf(
	sides: readonly SideFiles[],
	keys: readonly string[] | undefined
): ReadFile[] {
	const all = dataOf(sides);
	const names = apart(all.map(({ data }) => data.name));
	const place = (f: ReadFile) => f.path ?? f.name;
	return sides.flatMap((side) =>
		all.reduce((read, { side: of, data }, i) => {
			if (of !== side) return read;
			const key = keys?.[i];
			const alone = all.every(
				(o) => o.data === data || place(o.data) !== place(data)
			);
			if (isUnnamed(side.doc)) return namedAs(read, data, key ?? names[i]);
			// By its place in the list, not its name: two folders' files have one name.
			const at = read.indexOf(data);
			const named = alone ? read : namedAs(read, data, names[i]);
			return named.map((f, j) => (j === at ? { ...f, key } : f));
		}, side.read)
	);
}

/** Gives the data file `data` the name `key`, with the extension it reads by. */
function fileNamedAs(data: ReadFile, key: string): string {
	const extension = data.name.slice(extensionStart(data.name));
	const stem = fileNameOf(key);
	return stem.endsWith(extension) ? stem : stem + extension;
}

/**
 * Names the data file `data` among `read` as the side `key`, its aui file with it: the file gets the key's
 * name with its own extension, for the zip and the options beside it.
 */
export function namedAs(
	read: readonly ReadFile[],
	data: ReadFile,
	key: string
): ReadFile[] {
	const name = fileNamedAs(data, key);
	const aui = sidecarNames(data.name).aui;
	return read.map((f) => {
		if (f === data) return { ...f, name, key };
		return isAuiFile(f.name) && f.name === aui
			? { ...f, name: sidecarNames(name).aui }
			: f;
	});
}
