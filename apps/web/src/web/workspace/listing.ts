// Lists an opened folder's files as a document the viewer shows as a table: its subfolders and files
// one level at a time (details), or every file below it nested by folder (tree).
import {
	TILE_SIZES,
	type AuiOptions,
	type TileIcon
} from '@arbitrary-ui/core/infer/aui';
import { isOneOf } from '@arbitrary-ui/core/infer/guards';
import { columnKey, REST } from '@arbitrary-ui/core/infer/shape';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { extensionOf } from '@arbitrary-ui/core/input/file-name';
import { folderOf } from '@arbitrary-ui/core/input/folder-path';
import { settleAll } from '@arbitrary-ui/core/input/settle';
import { isBinaryFile } from '@arbitrary-ui/core/input/sidecar';
import { fileColumns, fileTypeOf } from '@arbitrary-ui/core/plugins';
import type { FolderFile } from './folder.ts';

/** Lists the modes: every file below the folder as a tree or as one flat table, or one level as icons of a size. */
export const FOLDER_MODES = ['tree', 'flat', ...TILE_SIZES] as const;
export type FolderMode = (typeof FOLDER_MODES)[number];

/** Tells whether a mode lists every file below the folder, so the whole folder is read: the tree and flat. */
export const listsAllBelow = (mode: FolderMode) =>
	mode === 'tree' || mode === 'flat';

/**
 * Holds a row: a file, or (in icons) a subfolder, `type` "folder". `path` is from the folder on
 * show; `size` and `modified` once a file's details are read.
 */
export interface FileRow {
	/** Names what the row stands for, hidden: its path from the opened folder's root, or what a home page tile opens. */
	key: string;
	path: string;
	type?: string;
	size?: number;
	modified?: string;
	folder?: string;
	/** Says whether the folder's `.gitignore` files leave it out, once read (its column shown). */
	ignored?: boolean;
	/** Holds what a kind of file's own columns show (an image's dimensions), once read: see FileColumns. */
	[column: string]: unknown;
	/** Marks a file the app lists but can't show (an archive, a program): its name is no link. */
	binary?: true;
	/** Says why the page can't read a home page tile's entry yet, its badge (home.ts). */
	state?: 'gone' | 'failed' | 'reconnect';
}

/**
 * Holds what reading a file or folder tells beyond its name, by path: a file's size and date, whether
 * `.gitignore` leaves it out, its kind's own columns.
 */
export type FileDetails = Map<string, Record<string, unknown>>;

/**
 * Holds a file in a listing: its path from the folder's root, and its name, which gives its type
 * unless `type` says it (an example of files compared: "diff").
 */
export interface ListedFile {
	path: string;
	name: string;
	type?: string;
}

/** Gives a file's type: its extension, or none for a file without one (`.gitignore`, `README`). */
const typeOf = (f: ListedFile) => f.type ?? (extensionOf(f.name) || undefined);

/**
 * Holds a folder's listing: an opened folder's files as far as its folders are listed, or the
 * examples as folders of their categories.
 */
export interface Listed {
	files: readonly ListedFile[];
	/** Lists subfolders by path, also those whose files aren't listed (yet) or that hold none. */
	dirs?: readonly string[];
	/** Lists what the tree leaves out by path, a folder with all in it: what `.gitignore` names. */
	skipped?: readonly string[];
	/** Says the files are in the order to show them, folders first (the examples, by their numbers). */
	ordered?: boolean;
}

const FOLDER = 'folder';

/** Tells whether a row stands for a subfolder. */
export const isFolderRow = (row: FileRow) => row.type === FOLDER;

/** Tells whether `path` or a folder it's in is among `skipped`. */
function underSkipped(skipped: ReadonlySet<string>, path: string) {
	for (let p = path; p; p = p.slice(0, Math.max(0, p.lastIndexOf('/'))))
		if (skipped.has(p)) return true;
	return false;
}

/** Marks a file the app can't show, so its row has no link. */
const unopened = (name: string) =>
	isBinaryFile(name) ? { binary: true as const } : {};

const byPath = (a: { path: string }, b: { path: string }) =>
	a.path.localeCompare(b.path);

/** Orders by path a folder's subfolders before its files at every level, as file managers list them. */
function foldersFirst(a: { path: string }, b: { path: string }) {
	const as = a.path.split('/');
	const bs = b.path.split('/');
	for (let i = 0; ; i++) {
		const aFile = i === as.length - 1;
		const bFile = i === bs.length - 1;
		if (as[i] !== bs[i] || aFile || bFile) {
			if (aFile !== bFile) return aFile ? 1 : -1;
			return as[i].localeCompare(bs[i]);
		}
	}
}

/**
 * Lists every file in `dir` ('' for the opened folder itself), at any depth, its path from `dir`,
 * by path, each folder's subfolders first; none `listed.skipped` leaves out. A folder holding
 * nothing listed is a row of its own, which a file can't stand in for.
 */
export function fileRows(
	listed: Listed,
	details: FileDetails = new Map(),
	dir = ''
): FileRow[] {
	const prefix = dir ? `${dir}/` : '';
	const skipped = new Set(listed.skipped);
	const shown = (path: string) =>
		path.startsWith(prefix) && !(skipped.size && underSkipped(skipped, path));
	const inDir = listed.files
		.filter((f) => shown(f.path))
		.map((f) => ({ f, path: f.path.slice(prefix.length) }));
	const holders = new Set(
		[...listed.files.map((f) => f.path), ...(listed.dirs ?? [])].map(folderOf)
	);
	const empty = (listed.dirs ?? [])
		.filter((d) => shown(d) && d !== dir && !holders.has(d))
		.map((d) => ({ f: undefined, path: d.slice(prefix.length) }));
	// A folder sorts by its path and a slash, so it comes before the files beside it.
	const sortPath = (r: { f?: ListedFile; path: string }) =>
		r.f ? r.path : `${r.path}/`;
	const rows = [...inDir, ...empty];
	if (!listed.ordered)
		rows.sort((a, b) =>
			foldersFirst({ path: sortPath(a) }, { path: sortPath(b) })
		);
	return rows.map(({ f, path }) => {
		const slash = path.lastIndexOf('/');
		const key = prefix + path;
		return {
			key,
			// A slash at the end: the tree shows it as a folder, with nothing to open.
			path: f ? path : `${path}/`,
			...details.get(key),
			...(f ? { type: typeOf(f), ...unopened(f.name) } : { type: FOLDER }),
			folder: slash < 0 ? '' : path.slice(0, slash)
		};
	});
}
/** Lists what `dir` holds itself: its subfolders first, then its files. */
export function levelRows(
	listed: Listed,
	details: FileDetails = new Map(),
	dir = ''
): FileRow[] {
	const prefix = dir ? `${dir}/` : '';
	const folders = new Set<string>();
	const files: FileRow[] = [];
	for (const f of listed.files) {
		if (!f.path.startsWith(prefix)) continue;
		const rest = f.path.slice(prefix.length);
		const slash = rest.indexOf('/');
		if (slash < 0)
			files.push({
				key: f.path,
				path: rest,
				...details.get(f.path),
				type: typeOf(f),
				...unopened(f.name)
			});
		else folders.add(rest.slice(0, slash));
	}
	for (const d of listed.dirs ?? []) {
		if (!d.startsWith(prefix)) continue;
		const name = d.slice(prefix.length).split('/')[0];
		if (name) folders.add(name);
	}
	const subfolders = [...folders].map((path) => ({
		key: prefix + path,
		path,
		...details.get(prefix + path),
		type: FOLDER
	}));
	return listed.ordered
		? [...subfolders, ...files]
		: [...subfolders.sort(byPath), ...files.sort(byPath)];
}

/** Picks the rows a mode shows of `dir`. */
export const folderRows = (
	mode: FolderMode,
	listed: Listed,
	details?: FileDetails,
	dir = ''
) =>
	listsAllBelow(mode)
		? fileRows(listed, details, dir)
		: levelRows(listed, details, dir);

/** Reads some of what a folder's table shows of its files, always the same columns. */
export interface DetailsReader {
	/** Lists the columns it fills, those a file has nothing for among them. */
	columns: () => readonly string[];
	read: (files: readonly FolderFile[]) => Promise<FileDetails>;
}

/**
 * Keeps what `reader` read of `files` with what is known of them. What it says nothing of any more goes: a
 * photo's camera taken out of the file, all its columns where the file couldn't be read.
 */
export function withRead(
	known: FileDetails,
	files: readonly FolderFile[],
	reader: DetailsReader,
	read: FileDetails
): FileDetails {
	const columns = new Set(reader.columns());
	const out = new Map(known);
	for (const { path } of files) {
		const others = Object.entries(known.get(path) ?? {}).filter(
			([k]) => !columns.has(k)
		);
		out.set(path, { ...Object.fromEntries(others), ...read.get(path) });
	}
	return out;
}

/** Reads each file's size and when it last changed; a file gone since it was listed is left out. */
async function readDetails(files: readonly FolderFile[]): Promise<FileDetails> {
	const { read } = await settleAll(
		files,
		(f) => f.path,
		async (f) => {
			const file = await f.handle.getFile();
			return [
				f.path,
				{
					size: file.size,
					modified: new Date(file.lastModified).toISOString()
				}
			] as const;
		}
	);
	return new Map(read);
}

/**
 * Reads the columns each file's kind adds (FileColumns), for files whose kind adds any; a file gone
 * since it was listed, or one its kind can't read, is left out.
 */
async function readColumns(files: readonly FolderFile[]): Promise<FileDetails> {
	const { read } = await settleAll(
		files.filter((f) => fileTypeOf(f.name)?.columns),
		(f) => f.path,
		async (f) =>
			[
				f.path,
				await fileTypeOf(f.name)!.columns!.read(await f.handle.getFile())
			] as const
	);
	return new Map(read);
}

export const DETAILS: DetailsReader = {
	columns: () => ['size', 'modified'],
	read: readDetails
};
export const KIND_COLUMNS: DetailsReader = {
	columns: () => fileColumns().map((c) => c.key),
	read: readColumns
};

/** Lists the keys of the columns that start hidden and are read only once shown. */
export const readOnShow = () => ['ignored', ...fileColumns().map((c) => c.key)];

/** Picks the icon a file's tile shows by its type: a folder, and files by what they hold. */
const TYPE_ICONS: Record<string, TileIcon> = {
	folder: 'folder',
	...Object.fromEntries(
		Object.entries({
			'file-json': 'json jsonc json5 ndjson jsonl geojson ipynb har',
			'file-code':
				'yaml yml xml toml ini html htm css scss less js mjs cjs jsx ts mts cts tsx svelte vue graphql gql sql py rb go rs java kt c h cpp cs php sh ps1 bat lua',
			table: 'csv tsv xlsx xls ods parquet',
			'file-text': 'md markdown txt log pdf docx doc odt rtf',
			image: 'png jpg jpeg webp gif avif heic heif tif tiff bmp svg',
			music: 'mp3 wav flac ogg oga opus m4a aac mid midi',
			video: 'mp4 webm mov mkv',
			archive: 'zip gz tgz tar 7z rar bz2 xz zst',
			// The home page's own tiles (HOME_TILES in routes/app/home.ts).
			'book-open': 'examples',
			'file-plus': 'open-files',
			clipboard: 'paste',
			'folder-plus': 'open-folder',
			settings: 'settings',
			sparkles: 'whats-new'
		} satisfies Partial<Record<TileIcon, string>>).flatMap(([icon, types]) =>
			types.split(' ').map((type) => [type, icon as TileIcon])
		)
	)
};

/**
 * Sets how the rows show: each path a link to its file or subfolder; in the tree, nested by its
 * folders, the folder column there to group by.
 */
export function fileTableOptions(mode: FolderMode): AuiOptions {
	const kinds = fileColumns();
	return {
		$: {
			columns: [
				'path',
				'type',
				'modified',
				'size',
				'ignored',
				...kinds.map((c) => c.key),
				REST
			].map(columnKey),
			// No pages in a table of files: it scrolls, as a file manager's list does. Tiles still page,
			// their controls under them, where a file manager's status bar sits.
			pager: isOneOf(TILE_SIZES, mode) ? 'bottom' : 'none',
			// A file manager's list has no bars of how its sizes and dates spread.
			valueDistribution: false,
			// A table even of one file, which would otherwise show as that row's fields.
			...(!isOneOf(TILE_SIZES, mode) && { view: 'table' }),
			...(mode === 'tree' && { tree: columnKey('path') }),
			...(isOneOf(TILE_SIZES, mode) && {
				view: 'tiles',
				title: 'path',
				tileSize: mode
			})
		},
		// Text, so an image's path is a link to it rather than an image of its own.
		path: {
			label: t('common.file'),
			format: 'text',
			// A file the app can't open gets no link. has() names no field, so a listing without one
			// marks no mistake.
			link: "has(row, 'binary') ? null : path"
		},
		type: { label: t('folders.typeColumn'), icons: TYPE_ICONS },
		modified: {
			label: t('folders.changedColumn'),
			dateFormat: 'relative'
		},
		// Totaled on each folder's line in the tree, and in the footer for all of it.
		size: {
			label: t('folders.sizeColumn'),
			format: 'bytes',
			...(listsAllBelow(mode) && { aggregate: 'sum' as const })
		},
		// Read only once shown (readOnShow): a folder's .gitignore files, a kind of file's own.
		ignored: {
			label: t('folders.ignoredColumn'),
			format: 'boolean',
			hidden: true
		},
		...Object.fromEntries(
			kinds.map((c) => [
				c.key,
				{
					...c.fieldOptions,
					label: c.label(),
					hidden: true
				}
			])
		),
		folder: { label: t('folders.folderColumn'), hidden: true },
		binary: { hidden: true },
		key: { hidden: true }
	};
}
