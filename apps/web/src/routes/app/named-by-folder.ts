// Names files of one name opened from several folders by their folders, where the document can't be told by its
// path alone: a picture's names its own file, which the page then asks for by that name.
import { distinctNames } from '@arbitrary-ui/core/infer/distinct-names';
import { stringify } from '@arbitrary-ui/core/infer/json';
import type { ReadFile } from '@arbitrary-ui/core/input/decode';
import { isAuiFile, sidecarNames } from '@arbitrary-ui/core/input/sidecar';
import { fileTypeOf } from '@arbitrary-ui/core/plugins';

const folderOf = (path: string) => path.slice(0, path.lastIndexOf('/') + 1);

/** Gives `f` the name `name`, in its document too where that names the file. */
function renamed(f: ReadFile, name: string): ReadFile {
	const { value } = f;
	if (!value || !Object.values(value).includes(f.name)) return { ...f, name };
	const own = Object.fromEntries(
		Object.entries(value).map(([k, v]) => [k, v === f.name ? name : v])
	);
	let text: string | undefined;
	return {
		...f,
		name,
		value: own,
		decoded: {
			// Written when first asked for, as readFile has it.
			get text() {
				return (text ??= `${stringify(own, '\t')}\n`);
			},
			encoding: f.decoded.encoding,
			by: f.decoded.by
		}
	};
}

/**
 * Names the files a plugin reads (pictures, workbooks) that share a name by the shortest end of their paths
 * that tells them apart (`north/logo.png`), and their own aui files with them. Text files are named so as they
 * are opened together (core's namesApart); files picked or dropped have no folder, and keep their names.
 */
export function namedByFolder(read: ReadFile[]): ReadFile[] {
	const data = read.filter((f) => !isAuiFile(f.name));
	if (
		!data.some((f) => fileTypeOf(f.name))
		|| data.some((f) => f.path === undefined)
		|| new Set(data.map((f) => f.path)).size < data.length
		|| new Set(data.map((f) => f.name)).size === data.length
	)
		return read;
	const names = distinctNames(data.map((f) => ({ path: f.path! })));
	const nameOf = new Map(data.map((f, i) => [f, names[i]]));
	/** Finds the data file whose own aui file `aui` is: the one beside it. */
	const owner = (aui: ReadFile) =>
		data.find(
			(f) =>
				aui.path !== undefined
				&& folderOf(aui.path) === folderOf(f.path!)
				&& sidecarNames(f.name).aui === aui.name
		);
	return read.map((f) => {
		const name = nameOf.get(f);
		if (name !== undefined) return name === f.name ? f : renamed(f, name);
		const of = isAuiFile(f.name) ? owner(f) : undefined;
		return of ? { ...f, name: sidecarNames(nameOf.get(of)!).aui } : f;
	});
}
