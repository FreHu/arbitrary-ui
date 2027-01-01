// Holds the files a chat shows (`arbitrary-ui mcp`): which file each view is of, its bytes in parts for the page,
// and the edits the page saves. A page names a view, and by a path only what its document may show: files of the same
// repository.
import { createHash, randomUUID } from 'node:crypto';
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	statSync,
	writeFileSync
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { decodeBytes, textIn } from '@arbitrary-ui/core/input/text-in';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import { described, describedSave } from '@arbitrary-ui/chat/described';
import {
	followed,
	type Made,
	type ToFollow
} from '@arbitrary-ui/core/infer/waiting-renames';

import { encodeForSave } from '@arbitrary-ui/core/input/fit-encoding';
import type {
	FilePart,
	FilePartAsked,
	FirstPart,
	Linked,
	NamedFilesAnswer,
	PartAnswer,
	PartAsked,
	Save,
	SaveAnswer
} from '@arbitrary-ui/chat/protocol';
import {
	folderOf,
	inFolder,
	joinPath,
	readInFolder
} from '@arbitrary-ui/core/input/folder-path';
import { FOLDER_AUI, sidecarNames } from '@arbitrary-ui/core/input/sidecar';
import {
	readBeside,
	readFolderAui,
	type FolderReader
} from '@arbitrary-ui/core/input/read-beside';
import { followLink } from '@arbitrary-ui/core/input/follow-link';
import { fsReader, namesIn } from './folder-files';
import { setOwn } from '@arbitrary-ui/core/infer/record';

/** Caps a part, in characters: Claude Code writes an answer over 50,000 to a file instead of passing it on. */
const PART = 40_000;
/** Caps a file's parts: past it, a chat takes too long to pass them on. */
const MAX_PARTS = 500;
/** Caps a text that can be changed, in characters: the page compares all of it with each change. */
const MAX_EDITED = 5_000_000;
/** Caps a file a document names, in bytes, and what one answer holds of them together, in characters. */
const MAX_NAMED = 20_000_000;
const MAX_ANSWER = 8_000_000;
/** Says how many named files are kept packed, for the parts still to be read of each. */
const KEPT = 32;
/** Says how long (ms) a view is remembered. */
const REMEMBERED = 30 * 24 * 60 * 60 * 1000;

/** Finds the folder that remembers the views: in the user's cache folder, as no other user may write there. */
export function viewsFolder(
	env: NodeJS.ProcessEnv = process.env,
	platform: NodeJS.Platform = process.platform
): string {
	let cache = env.XDG_CACHE_HOME ?? join(homedir(), '.cache');
	if (platform === 'win32' && env.LOCALAPPDATA) cache = env.LOCALAPPDATA;
	if (platform === 'darwin') cache = join(homedir(), 'Library', 'Caches');
	return join(cache, 'arbitrary-ui', 'chat-views');
}

/** Holds a file as it was read. */
interface Read {
	/** Names this version of it: the hash of its bytes. */
	version: string;
	bytes: Buffer;
	/** Holds its text without the byte-order mark; undefined where it can't be written back as it was. */
	text: string | undefined;
	marked: boolean;
}

const versionOf = (bytes: Uint8Array) =>
	createHash('sha256').update(bytes).digest('hex');

/** Reads the text a page may change: UTF-8, with no NUL, which a binary file has. */
function textOf(bytes: Buffer): string | undefined {
	try {
		const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
		return text.length > MAX_EDITED || text.includes('\0') ? undefined : text;
	} catch {
		return undefined;
	}
}

function readShown(file: string): Read {
	const bytes = readFileSync(file);
	return {
		version: versionOf(bytes),
		bytes,
		text: textOf(bytes),
		marked: bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf
	};
}

/** Reads the files beside a data file; `../` stays out, as in the app. */
const folderReader = (dir: string): FolderReader => ({
	read: (path) =>
		path.split(/[\\/]/).includes('..')
			? Promise.resolve(undefined)
			: fsReader(dir).read(path)
});

/**
 * Finds the folder a document may show files of: its git repository, else its own folder. `.git` is a file in a
 * worktree.
 */
function rootFor(file: string): string {
	const own = dirname(file);
	for (let dir = own; ; dir = dirname(dir)) {
		if (existsSync(join(dir, '.git'))) return dir;
		if (dir === dirname(dir)) return own;
	}
}

/** Finds the folder whose files a document may show, and the document's own folder in it. */
function around(file: string) {
	const root = rootFor(file);
	return { root, dir: relative(root, dirname(file)).split(sep).join('/') };
}

/** Finds what is at `path` in `root`; undefined where there is nothing a document may show. */
function foundIn(root: string, path: string): string | undefined {
	try {
		// As the disk writes it: a link may lead out of the folder, and `.GIT` or `GIT~1` is `.git` on Windows.
		const full = realpathSync.native(join(root, path));
		const parts = relative(realpathSync.native(root), full).split(sep);
		const inside = parts[0] !== '..' && !isAbsolute(parts.join(sep));
		return inside && !parts.includes('.git') ? full : undefined;
	} catch {
		return undefined;
	}
}

/** Lists a folder by its path in `root`, for core's inFolder: only one a document may show files of. */
const listedIn =
	(root: string) =>
	(path: string): Promise<string[] | undefined> => {
		const full = foundIn(root, path);
		return full === undefined ? Promise.resolve(undefined) : namesIn(full);
	};

/** Finds the file `path` names in the document `file`; undefined where there is none it may show. */
function namedBy(file: string, path: string): Promise<string | undefined> {
	const { root, dir } = around(file);
	return readInFolder(
		dir,
		path,
		(p) => {
			const full = foundIn(root, p);
			const isFile =
				full && statSync(full, { throwIfNoEntry: false })?.isFile();
			return Promise.resolve(isFile ? full : undefined);
		},
		listedIn(root)
	);
}

/** Writes a file that holds `before`, and tells whether it could. A disk that fills up may leave it cut short. */
function wrote(path: string, bytes: Uint8Array, before: Uint8Array): boolean {
	try {
		writeFileSync(path, bytes);
		return true;
	} catch {
		try {
			writeFileSync(path, before);
		} catch {
			// Not to be written at all: it is as it was.
		}
		return false;
	}
}

/** Holds what renames make of the aui file of a data file, which the data file's own name leads to. */
interface AuiFollowed {
	name: string;
	/** Holds its text on disk; undefined where there is none. */
	was: string | undefined;
	/** Lists the renames it has something for. */
	renames: Made[];
	/** Holds what to write, and what to put back; undefined where nothing changes, or it can't be written. */
	write?: { path: string; text: string; bytes: Uint8Array; before: Buffer };
}

/** Follows renames in the aui file of the data file `file`, as it is on disk now. Throws where it can't be read. */
function auiFollowed(file: string, waiting: ToFollow): AuiFollowed {
	const { aui: name } = sidecarNames(basename(file));
	const path = join(dirname(file), name);
	if (
		!waiting.renames.length
		|| !statSync(path, { throwIfNoEntry: false })?.isFile()
	)
		return { name, was: undefined, renames: [] };
	const before = readFileSync(path);
	const decoded = decodeBytes(before);
	const now = followed(decoded.text, waiting);
	const none = { name, was: decoded.text, renames: now.renames };
	if (!now.renames.length) return none;
	const { root, dir } = around(file);
	// A link may lead out of the repository.
	const target = foundIn(root, joinPath(dir, name));
	const { bytes } = encodeForSave(now.text, { name, decoded, bytes: before });
	return target && bytes
		? { ...none, write: { path: target, text: now.text, bytes, before } }
		: none;
}

const VIEW = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export class ShownFiles {
	readonly #folder: string;
	/** Holds the version each view is reading, packed, for its parts to be of one. */
	readonly #reading = new Map<string, { version: string; packed: string }>();

	/** Holds named files read last, packed, by view and path. */
	readonly #named = new Map<string, { version: string; packed: string }>();

	/** `folder` remembers the views: a chat app stops an idle server, and starts another for the same page. */
	constructor(folder = viewsFolder()) {
		this.#folder = folder;
	}

	/** Remembers that a new view shows `path`, and reads its first part. Throws for a file that can't be shown. */
	async open(path: string) {
		if (!statSync(path, { throwIfNoEntry: false })?.isFile())
			throw new Error(`There is no file ${path}.`);
		const file = realpathSync(path);
		const opened = await this.#open(file);
		if (!opened)
			throw new Error(
				`${basename(file)} is too large to show in the chat. Write a page of it instead: arbitrary-ui export "${file}" --open`
			);
		return opened;
	}

	/** Remembers that a new view shows `file`, and reads its first part; undefined for one too large. */
	async #open(file: string) {
		const view = randomUUID();
		const first = await this.#first(view, file, readShown(file));
		if (first.parts > MAX_PARTS) {
			this.#reading.delete(view);
			return undefined;
		}
		mkdirSync(this.#folder, { recursive: true, mode: 0o700 });
		this.#forget();
		writeFileSync(join(this.#folder, view), file, { mode: 0o600 });
		return { view, first };
	}

	/**
	 * Opens the file a link in the document leads to, in a view of its own: one of the same repository, as it is one
	 * the page can then change. `whole` gives all of it at once, in place of its first part.
	 */
	async openLink(view: string, href: string, whole = false): Promise<Linked> {
		const shown = this.#fileOf(view);
		if (!shown) return { refused: 'closed' };
		const { root, dir } = around(shown);
		return followLink<Linked>(
			dir,
			href,
			{
				find: (path) => inFolder(path, listedIn(root)),
				kindAt(path) {
					const file = foundIn(root, path);
					const stats = file && statSync(file, { throwIfNoEntry: false });
					if (!stats) return Promise.resolve(undefined);
					return Promise.resolve(stats.isDirectory() ? 'folder' : 'file');
				}
			},
			{
				open: async (path) => {
					try {
						const opened = await this.#open(foundIn(root, path)!);
						if (!opened) return { refused: 'tooLarge' };
						return whole
							? { ...opened, first: this.#whole(opened.view, opened.first) }
							: opened;
					} catch {
						return { refused: 'unreadable' };
					}
				},
				openOther: 'never',
				showFolder: 'never',
				// The chat makes no file: it writes the one shown, and its aui file where there is one.
				makeMissing: 'never'
			}
		);
	}

	/** Gives a first part with the rest of the file in it. */
	#whole = (view: string, first: FirstPart): FirstPart => ({
		...first,
		parts: 1,
		chunk: this.#reading.get(view)!.packed
	});

	/** Forgets the views nobody opened for long. */
	#forget() {
		for (const name of readdirSync(this.#folder)) {
			const path = join(this.#folder, name);
			const { mtimeMs } = statSync(path, { throwIfNoEntry: false }) ?? {};
			if (VIEW.test(name) && mtimeMs && Date.now() - mtimeMs > REMEMBERED)
				rmSync(path, { force: true });
		}
	}

	/** Finds the file a view shows. */
	#fileOf(view: string): string | undefined {
		if (!VIEW.test(view)) return undefined;
		try {
			return textIn(readFileSync(join(this.#folder, view)));
		} catch {
			return undefined;
		}
	}

	async #first(view: string, file: string, read: Read) {
		const packed = gzipSync(read.bytes).toString('base64');
		this.#reading.set(view, { version: read.version, packed });
		const [folder, name] = [folderReader(dirname(file)), basename(file)];
		return {
			name,
			path: file,
			version: read.version,
			writes: read.text !== undefined,
			beside: {
				...(await readBeside(folder, name, read.text)),
				folderAui: await readFolderAui(folder, name)
			},
			parts: Math.ceil(packed.length / PART),
			chunk: packed.slice(0, PART)
		};
	}

	/** Reads a part of the file a view shows. */
	async part({ view, part, of, have, whole }: PartAsked): Promise<PartAnswer> {
		const file = this.#fileOf(view);
		if (!file) return { refused: 'closed' };
		if (part === 0) {
			let read: Read;
			try {
				read = readShown(file);
			} catch {
				return { refused: 'unreadable' };
			}
			if (read.version === have) return { same: true };
			const first = await this.#first(view, file, read);
			return whole ? this.#whole(view, first) : first;
		}
		const reading = this.#reading.get(view);
		return reading && reading.version === of
			? { chunk: reading.packed.slice(part * PART, (part + 1) * PART) }
			: { refused: 'changed' };
	}

	/** Reads and packs a file the document names, or gives it as read last for the version `of`. */
	async #pack(view: string, path: string, of?: string) {
		const key = `${view} ${path}`;
		const kept = this.#named.get(key);
		if (kept && kept.version === of) return kept;
		const shown = this.#fileOf(view);
		if (!shown) return 'closed';
		const file = await namedBy(shown, path);
		if (!file) return 'missing';
		try {
			if (statSync(file).size > MAX_NAMED) return 'tooLarge';
			const bytes = readFileSync(file);
			const read = {
				version: versionOf(bytes),
				packed: gzipSync(bytes).toString('base64')
			};
			this.#named.delete(key);
			this.#named.set(key, read);
			if (this.#named.size > KEPT)
				this.#named.delete(this.#named.keys().next().value!);
			return read;
		} catch {
			return 'unreadable';
		}
	}

	/** Reads a part of a file the document names by `file`, its path as written there. */
	async filePart({ view, file, part, of }: FilePartAsked): Promise<FilePart> {
		const read = await this.#pack(view, file, of);
		if (typeof read === 'string') return { refused: read };
		if (part > 0 && read.version !== of) return { refused: 'changed' };
		return {
			version: read.version,
			parts: Math.max(1, Math.ceil(read.packed.length / PART)),
			chunk: read.packed.slice(part * PART, (part + 1) * PART)
		};
	}

	/**
	 * Reads files the document names whole, in one answer: the page asks for them so where the reader may have to allow
	 * each. What says how a data file among them shows comes too, or that there is none, to save asking again.
	 */
	async filesNamed(
		view: string,
		paths: readonly string[]
	): Promise<NamedFilesAnswer> {
		const files: NamedFilesAnswer['files'] = {};
		let left = MAX_ANSWER;
		const add = async (path: string) => {
			if (Object.hasOwn(files, path)) return;
			const read = await this.#pack(view, path);
			if (typeof read === 'string') setOwn(files, path, { refused: read });
			else if (read.packed.length > left)
				setOwn(files, path, { refused: 'tooLarge' });
			else {
				left -= read.packed.length;
				setOwn(files, path, {
					version: read.version,
					parts: 1,
					chunk: read.packed
				});
			}
		};
		for (const path of paths) await add(path);
		for (const path of paths) {
			if ('refused' in files[path]) continue;
			const { aui, css, schema } = sidecarNames(baseName(path));
			for (const name of [aui, css, schema, FOLDER_AUI])
				await add(joinPath(folderOf(path), name));
		}
		return { files };
	}

	/**
	 * Makes the edits in the file, all or none, while it is still the version they were made on. What they rename is
	 * renamed in the file's own aui file with them: both files are written, or neither.
	 */
	save({
		view,
		file: named,
		changes,
		edits,
		renames,
		every,
		of
	}: Save): SaveAnswer {
		const file = this.#fileOf(view);
		if (!file) return { refused: 'closed' };
		// The name and the changes in words are what was allowed.
		if (named !== basename(file) || !changes.endsWith(described(edits)))
			throw new Error('What was allowed is not what would be saved.');
		// From here to the write nothing waits, so no other call comes between.
		let read: Read;
		try {
			read = readShown(file);
		} catch {
			return { refused: 'unreadable' };
		}
		if (read.version !== of || read.text === undefined)
			return { written: false };
		let text = '';
		let at = 0;
		for (const e of edits) {
			if (
				e.start < at
				|| e.end < e.start
				|| read.text.slice(e.start, e.end) !== e.was
			)
				throw new Error('These edits do not fit the file.');
			text += read.text.slice(at, e.start) + e.now;
			at = e.end;
		}
		text += read.text.slice(at);
		const bytes = Buffer.from((read.marked ? '\uFEFF' : '') + text);
		let aui: AuiFollowed;
		try {
			aui = auiFollowed(file, { renames, every });
		} catch {
			return { written: false, cannot: sidecarNames(named).aui };
		}
		if (changes !== describedSave(edits, aui.name, aui.renames))
			return { written: false, aui: { text: aui.was } };
		const { write } = aui;
		if (
			aui.renames.length
			&& !(write && wrote(write.path, write.bytes, write.before))
		)
			return { written: false, cannot: aui.name };
		if (!wrote(file, bytes, read.bytes)) {
			if (write && !wrote(write.path, write.before, write.bytes))
				throw new Error(
					`${named} can't be written, and ${aui.name} already has the new name`
				);
			return { written: false, cannot: named };
		}
		const version = versionOf(bytes);
		return write
			? { written: true, version, auiText: write.text }
			: { written: true, version };
	}
}
