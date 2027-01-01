import { baseName } from '@arbitrary-ui/core/input/file-name';
import {
	followLink as followPath,
	placesOfLinks,
	type LinkDisk,
	type LinkPlace
} from '@arbitrary-ui/core/input/follow-link';
import {
	folderOf,
	folderPath,
	urlPath
} from '@arbitrary-ui/core/input/folder-path';
import { isDataFile, sidecarNames } from '@arbitrary-ui/core/input/sidecar';
import type { LinkOpened } from '@arbitrary-ui/viewer/render/links';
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
	const path = beside && folderPath('', urlPath(href) ?? '');
	const read = path && beside[path];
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

/**
 * Says what each of `hrefs`, links in the document shown, leads to: among the files shipped `beside` an example, else
 * in the folder the document was opened from. Undefined for a document opened by itself.
 */
export async function linkPlaces(
	ws: Workspace,
	beside: Record<string, unknown> | undefined,
	hrefs: readonly string[]
): Promise<LinkPlace[] | undefined> {
	if (beside)
		return hrefs.map((href) => {
			const path = folderPath('', urlPath(href) ?? '');
			return path && path in beside
				? { kind: 'file', path }
				: { kind: 'missing', path };
		});
	const at = documentFolder(ws);
	const names = at && ws.namesIn(at.id);
	return (
		names
		&& placesOfLinks(
			at.dir,
			hrefs,
			names,
			async (path) => (await ws.kindAt(at.id, path)).kind
		)
	);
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
	let writable = false;
	const disk: LinkDisk = {
		find: (path) => ws.inFolder(at.id, path),
		async kindAt(path) {
			const there = await ws.kindAt(at.id, path);
			writable = there.writable;
			return there.kind;
		}
	};
	return followPath(at.dir, href, disk, {
		async open(path, fragment) {
			await open(at.id, path, fragment);
			return { opened: true as const };
		},
		openOther: 'never',
		showFolder: 'never',
		makeMissing(path) {
			const [dir, name] = [folderOf(path), baseName(path)];
			// Only text that opens here: a new `notes.txt` would be made and then not shown.
			if (!writable || !isDataFile(name)) return undefined;
			return async () => {
				// 'taken': made meanwhile, by the reader or another program; it opens as it is.
				if (!(await ws.create(at.id, dir, name, 'file')))
					return { refused: true };
				await open(at.id, path);
				return { made: true };
			};
		}
	});
}
