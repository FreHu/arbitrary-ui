// An opened folder's files as a document the viewer shows as a table: its subfolders and files
// one level at a time (details), or every file below it nested by folder (tree).
import type { Hints } from '@arbitrary-ui/core/infer/hints';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { settleAll } from '@arbitrary-ui/core/input/settle';
import type { FolderFile } from './folder.ts';

export const FOLDER_MODES = ['details', 'tree'] as const;
export type FolderMode = (typeof FOLDER_MODES)[number];

/**
 * A row: a file, or (in details) a subfolder, `type` "folder". `path` is from the folder on
 * show; `size` and `modified` once a file's details are read, `files` what a subfolder holds.
 */
export interface FileRow {
	path: string;
	type: string;
	size?: number;
	modified?: string;
	files?: number;
	folder?: string;
}

/** What reading a file's details tells beyond its name, by path. */
export type FileDetails = Map<string, { size: number; modified: string }>;

/** A folder's listing as the workspace has it. */
export interface Listed {
	files: readonly FolderFile[];
	/** Subfolders with nothing in them, by path. */
	emptyDirs?: readonly string[];
}

const FOLDER = 'folder';

const typeOf = (name: string) => {
	const dot = name.lastIndexOf('.');
	return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
};

const byPath = (a: { path: string }, b: { path: string }) =>
	a.path.localeCompare(b.path);

/** By path, a folder's subfolders before its files at every level, as file managers list them. */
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
 * Every file in `dir` ('' for the opened folder itself), at any depth, its path from `dir`,
 * by path, each folder's subfolders first.
 */
export function fileRows(
	files: readonly FolderFile[],
	details: FileDetails = new Map(),
	dir = ''
): FileRow[] {
	const prefix = dir ? `${dir}/` : '';
	return files
		.filter((f) => f.path.startsWith(prefix))
		.map((f) => ({ f, path: f.path.slice(prefix.length) }))
		.sort(foldersFirst)
		.map(({ f }) => {
			const path = f.path.slice(prefix.length);
			const slash = path.lastIndexOf('/');
			return {
				path,
				...details.get(f.path),
				type: typeOf(f.name),
				folder: slash < 0 ? '' : path.slice(0, slash)
			};
		});
}

/** What `dir` holds itself: its subfolders first, with how many files each holds, then its files. */
export function levelRows(
	listed: Listed,
	details: FileDetails = new Map(),
	dir = ''
): FileRow[] {
	const prefix = dir ? `${dir}/` : '';
	const folders = new Map<string, number>();
	const files: FileRow[] = [];
	for (const f of listed.files) {
		if (!f.path.startsWith(prefix)) continue;
		const rest = f.path.slice(prefix.length);
		const slash = rest.indexOf('/');
		if (slash < 0)
			files.push({
				path: rest,
				...details.get(f.path),
				type: typeOf(f.name)
			});
		else {
			const name = rest.slice(0, slash);
			folders.set(name, (folders.get(name) ?? 0) + 1);
		}
	}
	for (const d of listed.emptyDirs ?? []) {
		if (!d.startsWith(prefix)) continue;
		const name = d.slice(prefix.length).split('/')[0];
		if (name && !folders.has(name)) folders.set(name, 0);
	}
	return [
		...[...folders]
			.map(([path, count]) => ({
				path,
				type: FOLDER,
				files: count
			}))
			.sort(byPath),
		...files.sort(byPath)
	];
}

/** Whether a row stands for a subfolder rather than a file. */
export const isFolderRow = (row: FileRow) => row.files !== undefined;

/** The rows a mode shows of `dir`. */
export const folderRows = (
	mode: FolderMode,
	listed: Listed,
	details?: FileDetails,
	dir = ''
) =>
	mode === 'tree'
		? fileRows(listed.files, details, dir)
		: levelRows(listed, details, dir);

/** Each file's size and when it last changed; a file gone since it was listed is left out. */
export async function readDetails(
	files: readonly FolderFile[]
): Promise<FileDetails> {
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
 * How the rows show: each path a link to its file or subfolder; in the tree, nested by its
 * folders, the folder column there to group by.
 */
export function fileTableHints(mode: FolderMode): Hints {
	return {
		$: {
			order: ['path', 'type', 'modified', 'files', 'size'].map(columnKey),
			...(mode === 'tree' && { tree: columnKey('path') })
		},
		// Text, so a picture's path is a link to it rather than a picture of its own.
		path: {
			label: t('sidebar.fileColumn'),
			format: 'text',
			linkTemplate: '{value}'
		},
		type: { label: t('sidebar.typeColumn') },
		modified: { label: t('sidebar.changedColumn'), dateFormat: 'relative' },
		files: { label: t('sidebar.filesColumn') },
		size: { label: t('sidebar.sizeColumn'), format: 'bytes' },
		folder: { label: t('sidebar.folderColumn'), hidden: true }
	};
}
