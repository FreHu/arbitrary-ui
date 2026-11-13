// A folder on disk, through the browser's File System Access handles: its data files, and
// reading and writing the text beside them.
import {
	catalogLanguage,
	dataStem,
	folderLabelsPaths,
	isDataFile,
	isThemeFile,
	labelsLanguage,
	localSchemaPath,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import {
	besideSchema,
	schemaFiles
} from '@arbitrary-ui/core/infer/schema-refs';

export interface FolderFile {
	/** Path from the folder, segments joined with `/`: `exports/orders.json`. */
	path: string;
	name: string;
	handle: FileSystemFileHandle;
	/** The folder it sits in, where its hints and CSS go. */
	dir: FileSystemDirectoryHandle;
}

/** Folders never worth walking into: dependencies, version control, hidden tools. */
const SKIP = /^(node_modules|\..*)$/;

interface Limits {
	maxFiles?: number;
	maxDepth?: number;
	/** Collects the paths of subfolders with nothing in them. */
	emptyDirs?: string[];
}

/**
 * The folder's files that `accept` takes, sorted by path. Stops at `maxFiles` and `maxDepth`:
 * a folder opened by mistake (a home directory) mustn't walk the whole disk.
 */
async function walkFiles(
	root: FileSystemDirectoryHandle,
	accept: (name: string) => boolean,
	{ maxFiles = 1000, maxDepth = 4, emptyDirs }: Limits = {}
): Promise<FolderFile[]> {
	const out: FolderFile[] = [];
	const walk = async (
		dir: FileSystemDirectoryHandle,
		prefix: string,
		depth: number
	) => {
		let empty = true;
		for await (const h of dir.values()) {
			empty = false;
			if (out.length >= maxFiles) return;
			if (h.kind === 'file') {
				if (accept(h.name))
					out.push({
						path: prefix + h.name,
						name: h.name,
						handle: h,
						dir
					});
			} else if (depth < maxDepth && !SKIP.test(h.name))
				await walk(h, `${prefix}${h.name}/`, depth + 1);
		}
		if (empty && prefix) emptyDirs?.push(prefix.slice(0, -1));
	};
	await walk(root, '', 0);
	return out.sort((a, b) => a.path.localeCompare(b.path));
}

export const listDataFiles = (
	root: FileSystemDirectoryHandle,
	limits?: Limits
) => walkFiles(root, isDataFile, limits);

/** The folder's `name.theme.css` files: themes of the reader's own. */
export const listThemeFiles = (root: FileSystemDirectoryHandle) =>
	walkFiles(root, isThemeFile, { maxFiles: 100 });

/** The folder's `xx.ui.json` files: the UI in languages of the reader's own. */
export const listCatalogFiles = (root: FileSystemDirectoryHandle) =>
	walkFiles(root, (n) => catalogLanguage(n) !== undefined, { maxFiles: 50 });

async function fileIn(
	dir: FileSystemDirectoryHandle,
	name: string
): Promise<FileSystemFileHandle | undefined> {
	try {
		return await dir.getFileHandle(name);
	} catch {
		return undefined;
	}
}

export const readText = async (h: FileSystemFileHandle) =>
	(await h.getFile()).text();

/** A data file's hints and CSS, when they exist beside it. */
export async function readSidecars(
	dir: FileSystemDirectoryHandle,
	dataName: string,
	/** The data's text, for a `$schema` it names. */
	dataText = ''
): Promise<{
	hints?: string;
	css?: string;
	schema?: string;
	/** The files the schema's `$ref`s reach, by path from its folder. */
	schemaFiles: Record<string, string>;
	labels: Record<string, string>;
	ownLabels?: string;
}> {
	const names = sidecarNames(dataName);
	const named = localSchemaPath(dataText);
	const beside = async (n: string) => {
		const h = await fileIn(dir, n);
		return h && readText(h);
	};
	const [hints, css, ownLabels, [schemaPath, schema]] = await Promise.all([
		beside(names.hints),
		beside(names.css),
		beside(names.ownLabels),
		(async (): Promise<[string, string | undefined]> => {
			const own = named && (await fileAt(dir, named));
			if (own) return [named, await readText(own)];
			return [names.schema, await beside(names.schema)];
		})()
	]);
	// A path out of the data's folder (`../defs.json`) isn't found: a folder can't reach its parent.
	const schemaRefs = await schemaFiles(schema, async (p) => {
		const h = await fileAt(dir, besideSchema(schemaPath, p));
		return h && readText(h);
	});
	return {
		hints,
		css,
		schema,
		schemaFiles: schemaRefs,
		labels: await readLabels(dir, dataName),
		ownLabels
	};
}

/** The `labels.json` files from a data file's folder up to the opened one `root`, nearest first. */
export async function readFolderLabels(
	root: FileSystemDirectoryHandle,
	dataPath: string
): Promise<{ path: string; text: string }[]> {
	const files = await Promise.all(
		folderLabelsPaths(dataPath).map(async (path) => {
			const h = await fileAt(root, path);
			const text = h && (await readText(h));
			return text === undefined ? [] : [{ path, text }];
		})
	);
	return files.flat();
}

/** A file by a `/`-separated path below `dir`. */
export async function fileAt(
	dir: FileSystemDirectoryHandle,
	path: string
): Promise<FileSystemFileHandle | undefined> {
	const parts = path.split('/');
	let at = dir;
	try {
		for (const p of parts.slice(0, -1)) at = await at.getDirectoryHandle(p);
	} catch {
		return undefined;
	}
	return fileIn(at, parts.at(-1)!);
}

/** The labels files beside a data file, by language. */
export async function readLabels(
	dir: FileSystemDirectoryHandle,
	dataName: string
): Promise<Record<string, string>> {
	const found: [string, FileSystemFileHandle][] = [];
	for await (const h of dir.values()) {
		const lang = h.kind === 'file' && labelsLanguage(dataName, h.name);
		if (lang) found.push([lang, h]);
	}
	return Object.fromEntries(
		await Promise.all(found.map(async ([l, h]) => [l, await readText(h)]))
	);
}

/** A folder by a `/`-separated path below `root`, '' for `root` itself. */
export async function dirAt(
	root: FileSystemDirectoryHandle,
	path: string
): Promise<FileSystemDirectoryHandle | undefined> {
	let at = root;
	try {
		for (const p of path ? path.split('/') : [])
			at = await at.getDirectoryHandle(p);
	} catch {
		return undefined;
	}
	return at;
}

/** What a file or folder can't be called: empty, `.` or `..`, or with a character Windows refuses. */
export const badName = (name: string) =>
	!name.trim() || name === '.' || name === '..' || /[/\\:*?"<>|]/.test(name);

/** Whether `dir` holds something called `name`, as a file system that ignores case would see it. */
export async function holdsName(dir: FileSystemDirectoryHandle, name: string) {
	for await (const n of dir.keys())
		if (n.toLowerCase() === name.toLowerCase()) return true;
	return false;
}

/**
 * A data file's own files beside it, its hints, CSS, schema and labels, each with the name it
 * takes for the data file called `to`. None when another data file shares its stem
 * (`orders.json` and `orders.csv`): their files are both of theirs.
 */
export async function companions(
	dir: FileSystemDirectoryHandle,
	dataName: string,
	to = dataName
): Promise<[from: string, to: string][]> {
	const was = sidecarNames(dataName);
	const next = sidecarNames(to);
	const out: [string, string][] = [];
	for await (const name of dir.keys()) {
		if (
			name !== dataName
			&& isDataFile(name)
			&& dataStem(name) === dataStem(dataName)
		)
			return [];
		const lang = labelsLanguage(dataName, name);
		if (name === was.hints) out.push([name, next.hints]);
		else if (name === was.css) out.push([name, next.css]);
		else if (name === was.schema) out.push([name, next.schema]);
		else if (name === was.ownLabels) out.push([name, next.ownLabels]);
		else if (lang) out.push([name, next.labels(lang)]);
	}
	return out;
}

async function copyFile(
	from: FileSystemFileHandle,
	dir: FileSystemDirectoryHandle,
	name: string
) {
	const h = await dir.getFileHandle(name, { create: true });
	await writeFile(
		h,
		new Uint8Array(await (await from.getFile()).arrayBuffer())
	);
	return h;
}

/** Copies a file within its folder under another name. */
export const duplicateIn = async (
	dir: FileSystemDirectoryHandle,
	from: string,
	to: string
) => copyFile(await dir.getFileHandle(from), dir, to);

async function copyDir(
	from: FileSystemDirectoryHandle,
	into: FileSystemDirectoryHandle,
	name: string
) {
	const to = await into.getDirectoryHandle(name, { create: true });
	for await (const h of from.values())
		if (h.kind === 'file') await copyFile(h, to, h.name);
		else await copyDir(h, to, h.name);
}

/**
 * Renames a file or folder in `dir`. Where the browser can't move it (older Chromium, for
 * folders on disk), it's copied under the new name and the old one deleted.
 */
export async function renameIn(
	dir: FileSystemDirectoryHandle,
	from: string,
	to: string
) {
	const h = await dir
		.getFileHandle(from)
		.catch(() => dir.getDirectoryHandle(from));
	try {
		if (!h.move) throw new Error('no move');
		await h.move(to);
		return;
	} catch {
		// Copied below.
	}
	// On a disk that ignores case, a copy to `Orders.json` would land on `orders.json` itself.
	if (from !== to && from.toLowerCase() === to.toLowerCase()) {
		const step = `${to}.renaming`;
		await renameIn(dir, from, step);
		return renameIn(dir, step, to);
	}
	if (h.kind === 'file') await copyFile(h, dir, to);
	else await copyDir(h, dir, to);
	await dir.removeEntry(from, { recursive: true });
}

/** `orders.json` → `orders copy.json`, then `orders copy 2.json`, … whichever is free in `dir`. */
export async function copyName(dir: FileSystemDirectoryHandle, name: string) {
	const stem = isDataFile(name) ? dataStem(name) : name.replace(/\.[^.]*$/, '');
	const ext = name.slice(stem.length);
	for (let n = 1; ; n++) {
		const candidate = `${stem} copy${n > 1 ? ` ${n}` : ''}${ext}`;
		if (!(await holdsName(dir, candidate))) return candidate;
	}
}

export async function writeFile(
	h: FileSystemFileHandle,
	data: string | Uint8Array<ArrayBuffer>
) {
	const w = await h.createWritable();
	await w.write(data);
	await w.close();
}

/**
 * Writes beside a data file, creating the file on first write. Empty text writes nothing when
 * the file doesn't exist yet: clearing the Hints tab of a file that never had any leaves no
 * empty file behind.
 */
export async function writeSidecar(
	dir: FileSystemDirectoryHandle,
	name: string,
	text: string
) {
	const existing = await fileIn(dir, name);
	if (!existing && !text.trim()) return;
	await writeFile(
		existing ?? (await dir.getFileHandle(name, { create: true })),
		text
	);
}
