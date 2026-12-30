// Holds the files a chat shows (`arbitrary-ui mcp`): which file each view is of, its bytes in parts for the page,
// and the edits the page saves. A page names a view, never a path, so it reaches no file but the one shown.
import { createHash, randomUUID } from 'node:crypto';
import {
	mkdirSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	statSync,
	writeFileSync
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { described } from '@arbitrary-ui/chat/described';
import type {
	PartAnswer,
	PartAsked,
	Save,
	SaveAnswer
} from '@arbitrary-ui/chat/protocol';
import {
	readBeside,
	readFolderAui,
	type FolderReader
} from '@arbitrary-ui/core/input/read-beside';

/** Caps a part, in characters: Claude Code writes an answer over 50,000 to a file instead of passing it on. */
const PART = 40_000;
/** Caps a file's parts: past it, a chat takes too long to pass them on. */
const MAX_PARTS = 500;
/** Caps a text that can be changed, in characters: the page compares all of it with each change. */
const MAX_EDITED = 5_000_000;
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
	read: (path) => {
		const full = join(dir, path);
		const inside = !path.split(/[\\/]/).includes('..');
		return Promise.resolve(
			inside && statSync(full, { throwIfNoEntry: false })?.isFile()
				? readFileSync(full, 'utf8')
				: undefined
		);
	}
});

const VIEW = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export class ShownFiles {
	readonly #folder: string;
	/** Holds the version each view is reading, packed, for its parts to be of one. */
	readonly #reading = new Map<string, { version: string; packed: string }>();

	/** `folder` remembers the views: a chat app stops an idle server, and starts another for the same page. */
	constructor(folder = viewsFolder()) {
		this.#folder = folder;
	}

	/** Remembers that a new view shows `path`, and reads its first part. Throws for a file that can't be shown. */
	async open(path: string) {
		if (!statSync(path, { throwIfNoEntry: false })?.isFile())
			throw new Error(`There is no file ${path}.`);
		const file = realpathSync(path);
		const view = randomUUID();
		const first = await this.#first(view, file, readShown(file));
		if (first.parts > MAX_PARTS)
			throw new Error(
				`${basename(file)} is too large to show in the chat. Write a page of it instead: arbitrary-ui export "${file}" --open`
			);
		mkdirSync(this.#folder, { recursive: true, mode: 0o700 });
		this.#forget();
		writeFileSync(join(this.#folder, view), file, { mode: 0o600 });
		return { view, first };
	}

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
			return readFileSync(join(this.#folder, view), 'utf8');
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
	async part({ view, part, of, have }: PartAsked): Promise<PartAnswer> {
		const file = this.#fileOf(view);
		if (!file) return { refused: 'closed' };
		if (part === 0) {
			let read: Read;
			try {
				read = readShown(file);
			} catch {
				return { refused: 'unreadable' };
			}
			return read.version === have
				? { same: true }
				: this.#first(view, file, read);
		}
		const reading = this.#reading.get(view);
		return reading && reading.version === of
			? { chunk: reading.packed.slice(part * PART, (part + 1) * PART) }
			: { refused: 'changed' };
	}

	/** Makes the edits in the file, all or none, while it is still the version they were made on. */
	save({ view, file: named, changes, edits, of }: Save): SaveAnswer {
		const file = this.#fileOf(view);
		if (!file) return { refused: 'closed' };
		// The name and the changes in words are what was allowed.
		if (named !== basename(file) || changes !== described(edits))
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
		writeFileSync(file, bytes);
		return { written: true, version: versionOf(bytes) };
	}
}
