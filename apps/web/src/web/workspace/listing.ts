// An opened folder's files as a document the viewer shows as a table: one row per file.
import type { Hints } from '@arbitrary-ui/core/infer/hints';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { settleAll } from '@arbitrary-ui/core/input/settle';
import type { FolderFile } from './folder.ts';

/** A file's row; `size` and `modified` once its details are read. */
export interface FileRow {
	path: string;
	size?: number;
	modified?: string;
	type: string;
	folder: string;
}

/** What reading a file's details tells beyond its name, by path. */
export type FileDetails = Map<string, { size: number; modified: string }>;

/**
 * The rows of the files in `dir` ('' for the opened folder itself), at any depth, their paths
 * from `dir`, by path.
 */
export function fileRows(
	files: readonly FolderFile[],
	details: FileDetails = new Map(),
	dir = ''
): FileRow[] {
	const prefix = dir ? `${dir}/` : '';
	return files
		.filter((f) => f.path.startsWith(prefix))
		.sort((a, b) => a.path.localeCompare(b.path))
		.map((f) => {
			const path = f.path.slice(prefix.length);
			const dot = f.name.lastIndexOf('.');
			const slash = path.lastIndexOf('/');
			return {
				path,
				...details.get(f.path),
				type: dot > 0 ? f.name.slice(dot + 1).toLowerCase() : '',
				folder: slash < 0 ? '' : path.slice(0, slash)
			};
		});
}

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

/** How the rows show: each path a link to its file, the type and folder there to group by. */
export function fileTableHints(): Hints {
	return {
		$: {
			order: ['path', 'size', 'modified'].map(columnKey)
		},
		// Text, so a picture's path is a link to it rather than a picture of its own.
		path: {
			label: t('sidebar.fileColumn'),
			format: 'text',
			linkTemplate: '{value}'
		},
		size: { label: t('sidebar.sizeColumn'), format: 'bytes' },
		modified: { label: t('sidebar.changedColumn'), dateFormat: 'relative' },
		type: { label: t('sidebar.typeColumn'), hidden: true },
		folder: { label: t('sidebar.folderColumn'), hidden: true }
	};
}
