import { baseName } from '@arbitrary-ui/core/input/file-name';
import { folderOf, linkInFolder } from '@arbitrary-ui/core/input/folder-path';
import {
	isBinaryFile,
	isDataFile,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import { fileTypeOf } from '@arbitrary-ui/core/plugins';
import type { Created, LinkOpened } from '@arbitrary-ui/viewer/render/links';
import type { Workspace } from '#web/workspace/workspace.svelte.ts';

/**
 * Follows a relative link in an example to a file shipped beside it (`report/orders.csv`): opens it
 * as its own document, with its aui file when one is there, as if picked together. Undefined for a
 * link to no such file: the caller follows it as any other.
 */
export async function followExampleLink(
	beside: Record<string, () => Promise<Blob>> | undefined,
	href: string,
	open: (files: File[]) => Promise<void>
): Promise<LinkOpened | undefined> {
	if (!beside || /^[a-z][a-z0-9+.-]*:|^\/|^#/i.test(href)) return undefined;
	const path = decodeURIComponent(href.replace(/[?#].*$/, '')).replace(
		/^\.\//,
		''
	);
	const read = beside[path];
	if (!read) return undefined;
	const aui = sidecarNames(path).aui;
	const named = async (p: string, get: () => Promise<Blob>) =>
		new File([await get()], baseName(p));
	await open([
		await named(path, read),
		...(beside[aui] ? [await named(aui, beside[aui])] : [])
	]);
	return { opened: true };
}

/** Gives the folder the open document lies in, when it was opened from a folder. */
function documentFolder(ws: Workspace): LinkFrom | undefined {
	const at = ws.current;
	return at?.path ? { id: at.id, dir: folderOf(at.path) } : undefined;
}

/** Opens the file `path` of the folder `id`, at the heading `fragment` names. */
export type OpenInFolder = (
	id: string,
	path: string,
	fragment?: string
) => Promise<void>;

/** Names a folder links start from: the opened folder `id`, and the folder `dir` in it ('' at its root). */
export interface LinkFrom {
	id: string;
	dir: string;
}

/**
 * Follows a relative link from `from` (unset: the open document's folder, the link being in it): a
 * file in the opened folder opens with `open`; else says why not, offering to create a missing one
 * the app would show.
 */
export async function followLink(
	ws: Workspace,
	href: string,
	open: OpenInFolder,
	from = documentFolder(ws)
): Promise<LinkOpened> {
	// A const, so the callbacks below keep it narrowed.
	const at = from;
	if (!at || !ws.openedOf(at.id)?.files) return { noFolder: true };
	const target = await linkInFolder(at.dir, href, (p) => ws.inFolder(at.id, p));
	if (!target) return { missing: true };
	if ('outside' in target) return { outside: true };
	if ('several' in target) return target;
	const { path, fragment } = target;
	if (!path) return { folder: true };
	const { kind, writable } = await ws.kindAt(at.id, path);
	if (kind === 'folder') return { folder: true };
	if (kind === 'file') {
		// On disk, but nothing the app can show (an archive, a program).
		if (isBinaryFile(baseName(path))) return { notShown: true };
		await open(at.id, path, fragment);
		return { opened: true };
	}
	const [dir, name] = [folderOf(path), baseName(path)];
	return {
		missing: true,
		// Only text that opens here: a new `notes.txt` would be made and then not shown, and an empty
		// `talk.pdf` or `song.mp3`, read from its bytes, would open broken.
		create:
			writable && isDataFile(name) && !fileTypeOf(name)?.document
				? async (): Promise<Created> => {
						// 'taken': made meanwhile, by the reader or another program; it opens as it is.
						if (!(await ws.create(at.id, dir, name, 'file')))
							return { refused: true };
						await open(at.id, path);
						return { made: true };
					}
				: undefined
	};
}
