import { baseName } from '@arbitrary-ui/core/input/file-name';
import { folderOf, linkInFolder } from '@arbitrary-ui/core/input/folder-path';
import { isBinaryFile, isDataFile } from '@arbitrary-ui/core/input/sidecar';
import type { LinkOpened } from '@arbitrary-ui/viewer/render/links';
import type { Workspace } from '#web/workspace/workspace.svelte.ts';

/** Opens the file `path` of the folder `id`, at the heading `fragment` names. */
export type OpenInFolder = (
	id: string,
	path: string,
	fragment?: string
) => Promise<void>;

/**
 * Follows a relative link in the open document: a file in its opened folder opens with `open`; else
 * says why not, offering to create a missing one the app would show.
 */
export async function followLink(
	ws: Workspace,
	href: string,
	open: OpenInFolder
): Promise<LinkOpened> {
	const at = ws.current;
	const o = ws.openedOf(at?.id);
	if (!at?.path || !o?.files) return { noFolder: true };
	const target = await linkInFolder(folderOf(at.path), href, (p) =>
		ws.inFolder(at.id, p)
	);
	if (!target) return { missing: true };
	if ('outside' in target) return { outside: true };
	if ('several' in target) return target;
	const { path, fragment } = target;
	if (!path) return { folder: true };
	const { kind, writable } = await ws.kindAt(at.id, path);
	if (kind === 'folder') return { folder: true };
	if (kind === 'file') {
		// On disk, but nothing the app can show (a PDF, an archive).
		if (isBinaryFile(baseName(path))) return { notShown: true };
		await open(at.id, path, fragment);
		return { opened: true };
	}
	const [dir, name] = [folderOf(path), baseName(path)];
	return {
		missing: true,
		// Only what opens here: a new `notes.txt` would be made and then not shown.
		create:
			writable && isDataFile(name)
				? async () => {
						if (typeof (await ws.create(at.id, dir, name, 'file')) !== 'string')
							return false;
						await open(at.id, path);
						return true;
					}
				: undefined
	};
}
