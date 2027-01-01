// Holds the reader's files and folders as the home page and folder tables show them: remembered across visits, listed
// when the browser still lets the page read them, and loaded with what lies beside them.
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import {
	readCatalog,
	withSourceArguments,
	type Catalog
} from '@arbitrary-ui/core/i18n/index';
import { catalogFromYaml } from '@arbitrary-ui/core/i18n/catalog-yaml';
import { pickerTypes } from '@arbitrary-ui/core/infer/file-names';
import { isYamlName } from '@arbitrary-ui/core/infer/formats/yaml';
import {
	acceptedFiles,
	fileTypeOf,
	togetherIn,
	type FileType
} from '@arbitrary-ui/core/plugins';
import {
	readAs,
	readFile,
	readWithCompanion,
	type ReadFile
} from '@arbitrary-ui/core/input/decode';
import { textIn } from '@arbitrary-ui/core/input/text-in';
import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
import { encodeForSave } from '@arbitrary-ui/core/input/fit-encoding';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import {
	folderOf,
	inFolder,
	isInFolder,
	joinPath,
	splitPath,
	readInFolder,
	type FolderMatch
} from '@arbitrary-ui/core/input/folder-path';
import { settleAll } from '@arbitrary-ui/core/input/settle';
import { filesBelow } from '@arbitrary-ui/core/input/files-below';
import { MAX_EXPORTED } from '@arbitrary-ui/core/input/walk-below';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { themeOf, type Theme } from '@arbitrary-ui/viewer/themes/index';
import {
	companions,
	copyName,
	dirAt,
	duplicateIn,
	fileAt,
	holdsName,
	ignoredIn,
	namesIn,
	renameIn,
	catalogFilesIn,
	listLevel,
	readFolderAui,
	readSidecars,
	themeFilesIn,
	walkBelow,
	writeBlocked,
	isGone,
	readNow,
	rewrite,
	writeFile,
	anyChanged,
	changedSince,
	reader,
	readSeen,
	readSeenOrNone,
	versionOf,
	type Beside,
	type FolderFile,
	type Level,
	type Seen
} from './folder';
import type { FolderAui } from '@arbitrary-ui/core/input/read-beside';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { Refusal } from '@arbitrary-ui/core/input/unreadable';
import type { AuiFile, PartPlace } from '@arbitrary-ui/core/infer/aui';
import {
	editableAui,
	editAui,
	editsMoved,
	type AuiEdit
} from '@arbitrary-ui/core/infer/aui-edit';

import {
	asAuiName,
	auiOwner,
	comparisonAuiName,
	rulesNameFor,
	catalogLanguage,
	dataFilesAmong,
	isAuiFile,
	isDataFile,
	FOLDER_AUI,
	isFolderAui,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import {
	answerOf,
	comesBack,
	deleteEntry,
	findEntry,
	listEntries,
	putEntry,
	type Entry,
	type EntryFields,
	type FolderEntry,
	type Handled
} from './store';
import {
	atOrIn,
	treeOf,
	withLevels,
	withoutLevels,
	type Listing
} from './levels.ts';

export { treeOf };

/**
 * Tells whether the page may read the entry now. After a browser restart it asks again, and the
 * browser only shows that question after a click: until then the entry waits to be reconnected.
 */
export type Access = 'granted' | 'prompt' | 'denied';

/**
 * Holds a remembered file or folder as the page may read it now. A folder is listed a folder at a
 * time, as the reader opens them, as a file manager does: never the whole of it up front. Its
 * listing is there once it may be read.
 */
export interface Opened extends Listing {
	entry: Entry;
	access: Access;
	/** Lists its own themes. */
	themeFiles?: FolderFile[];
	/** Lists the UI in more languages, its own files. */
	catalogFiles?: FolderFile[];
	/** Lists its subfolders that couldn't be listed, with why. */
	unlisted?: SkippedFile[];
	/** Says why the folder itself couldn't be listed (gone, or refused): it shows as needing Reconnect. */
	failed?: string;
	/** Marks that it isn't where it was: its drive disconnected, or it was moved or deleted. */
	gone?: true;
	/** Marks that the browser hasn't answered whether the page may read it: it may yet, or never. */
	silent?: true;
}

/** Keys a set of files compared together, the same whatever order they were picked in; a folder's by their paths in it. */
const comparedKey = (at: readonly Current[]) =>
	at
		.map((c) => (c.path === undefined ? c.id : stringify([c.id, c.path])))
		.sort()
		.join('|');

/** Sets how long a tree's walk gathers folders before the table shows them, in milliseconds. */
const SHOW_EVERY = 200;

/** Builds the view of an entry that couldn't be read, with why. */
const failedView = (entry: Entry, access: Access, e: unknown): Opened => ({
	entry,
	access,
	failed: messageOf(e),
	...(isGone(e) && { gone: true as const })
});

/** Names what is open in the editor: a file, or a file in a folder by its path. */
export interface Current {
	id: string;
	path?: string;
}

/**
 * Tells whether files picked or opened with the app ("Open with") are read once, as a drop is, so
 * that none is passed over. A remembered file is a data file and keeps only its own aui file, CSS and
 * schema. So these can't be remembered: a file that isn't a data file (a `.txt`, an archive, options
 * alone), a folder's `aui.json` beside data, and another aui file beside a lone data file.
 */
export function readsOnce(files: readonly { name: string }[]): boolean {
	const data = dataFilesAmong(files);
	if (data.some((f) => !isDataFile(f.name))) return true;
	const lone = data.length === 1 && data[0].name;
	return files.some(
		(f) =>
			isFolderAui(f.name)
			|| (!!lone && isAuiFile(f.name) && !auiOwner(f.name, [lone]))
	);
}

const madeKey = (id: string, path = '') => `${id}\0${path}`;

export const isCurrent = (v: unknown): v is Current =>
	typeof v === 'object'
	&& v !== null
	&& typeof (v as Current).id === 'string'
	&& ['string', 'undefined'].includes(typeof (v as Current).path);

export interface Loaded {
	text: string;
	/** Holds the data file as read, its bytes kept for reading again in another encoding. */
	file?: ReadFile;
	/** Holds its aui file's text. */
	auiText?: string;
	css?: string;
	/** Holds the `aui.json` of its folder. */
	folderAui?: FolderAui[];
	/** Holds what the own aui files of files opened together say, each under its file's key (Combined.parts). */
	parts?: AuiFile;
	/** Holds where each of files opened together is in the document: their folders' `aui.json` apply there. */
	compared?: readonly PartPlace[];
	/** Holds what files opened together state themselves (Combined.stated). */
	stated?: AuiFile;
	/** Holds the data's JSON Schema, read beside it or where its `$schema` points. */
	schema?: string;
	/** Names where the schema was read, by path from the data's folder: what its problems are named by. */
	schemaPath?: string;
	/** Holds the files the schema's `$ref`s reach, by path from its folder. */
	schemaFiles?: Record<string, string>;
	/** Lists files remembered beside it that couldn't be read (gone since), opened without, with why. */
	unreadable?: SkippedFile[];
}

/**
 * A file or folder only needs reading to open; writing is asked for on the first change (a save,
 * a rename, a delete), where Chrome's "Save changes to …?" matches what the reader just did,
 * rather than when the folder is added and nothing is being changed yet.
 */
const permission = (entry: Entry, request: boolean) =>
	request
		? entry.handle.requestPermission({ mode: 'read' })
		: entry.handle.queryPermission({ mode: 'read' });

/** Reads a file whole, as it is on disk now. */
const bytesOf = async (h: FileSystemFileHandle) =>
	(await h.getFile()).arrayBuffer();

/** Tells whether `h` may be written, asking the browser when it may not yet: needs a click or key press. */
async function writable(h: FileSystemHandle) {
	if ((await h.queryPermission({ mode: 'readwrite' })) === 'granted')
		return true;
	try {
		return (await h.requestPermission({ mode: 'readwrite' })) === 'granted';
	} catch {
		return false;
	}
}

/** Lists what the file picker offers: the app's own kinds of data, and what installed plugins open. */
function pickerAccept(): Record<string, string[]> {
	const accept: Record<string, string[]> = {
		...pickerTypes(),
		'text/css': ['.css']
	};
	for (const [mime, extensions] of Object.entries(acceptedFiles()))
		(accept[mime] ??= []).push(...extensions);
	return accept;
}

/** Holds the file open in the page: its entry, its data, what it was last read as. */
interface OpenFile {
	entry: Entry;
	data: FileSystemFileHandle;
	/** Marks a folder's file: its options and CSS are written beside it without asking. */
	dir?: FileSystemDirectoryHandle;
	/** Records when it was last read or written, as versionOf says: a change on disk is a new one. */
	version: string;
	/** Remembers the file that joins its document (a song's lyrics), looked for as the data was read. */
	companion: Seen[];
	/**
	 * Remembers each file looked for beside it: its aui file, CSS and schema, the files the schema names,
	 * its folder's `aui.json`. A file picked by itself says which of the first three it is.
	 */
	beside: (Seen & { kind?: Sidecar })[];
	disk: Loaded;
	/**
	 * Holds each file beside it as the page last took it from disk or wrote it: a file that holds
	 * something else by now was changed by another program, and what the tab holds beyond it is the
	 * reader's.
	 */
	asRead: Record<Sidecar, string>;
}

/** Says what writing a file beside the data came to; `changed` holds what another program wrote there meanwhile, left as it is. */
export type BesideSaved =
	| 'saved'
	| 'unchanged'
	| 'needs-pick'
	| { changed: string };

/** Says what a save dialog asks a place for: a file of the kind, for the remembered files `of`. */
type AskedPlace = [
	kind: Sidecar,
	asked: {
		suggestedName: string;
		of: readonly (Entry & { kind: 'file' })[];
		/** Names the files whose own aui file it can't be. */
		owners?: readonly string[];
	}
];

export class Workspace {
	/** Holds what the reader opened; raw, as a folder's files can number tens of thousands. */
	opened = $state.raw<Opened[]>([]);
	current = $state<Current>();
	/** Runs when the open file goes from here: deleted, or the file or folder it is in forgotten. */
	#closed = () => {};
	/** Has `f` run when the open file goes from here (deleted, forgotten), for the document shown to close. */
	onClosed(f: () => void) {
		this.#closed = f;
	}
	/** Holds themes from `.theme.css` files in the opened folders. */
	themes = $state<Theme[]>([]);

	/** Finds the opened file or folder `id` names. */
	openedOf(id: string | undefined): Opened | undefined {
		return this.opened.find((o) => o.entry.id === id);
	}

	/** Names the file `at` points to: a file in a folder by its path's last part, a single file by its own name. */
	nameOf(at: Current): string | undefined {
		if (at.path) return baseName(at.path);
		const e = this.openedOf(at.id)?.entry;
		return e?.kind === 'file' ? e.handle.name : undefined;
	}

	/** Holds the UI's words from `xx.ui.json` files in the opened folders, by language. */
	catalogs = $state<Record<string, Catalog>>({});
	/** Holds the reader's data locale, which breaks a tie between Chinese encodings (see decodeBytes). */
	textLocale = '';
	/** Stays true until the folders remembered from the last visit are listed. */
	loading = $state(true);
	/**
	 * Holds the remembered folders still being listed, by id: each one's name and how many entries
	 * the listing has seen, for the page to say what it waits on.
	 */
	listing = $state<Record<string, { name: string; seen: number }>>({});
	/** Holds the listings under way, by folder id and path, so one asked for twice runs once; not state. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- never shown: what is under way, not state
	#underWay = new Map<string, Promise<void>>();

	async init() {
		try {
			const entries = await listEntries();
			const ids = entries.map((e) => e.id);
			const views: (Opened | undefined)[] = entries.map(() => undefined);
			// Opened again since listing began (picked, dropped, launched): its view is newer than the one listed.
			const reopened = (o: Opened) =>
				o.entry.openedAt
				> (entries.find((e) => e.id === o.entry.id)?.openedAt ?? Infinity);
			// Each joins the list as it's ready, in the order they were opened: one slow folder
			// doesn't hold the others back. What the reader opened meanwhile stays, first.
			// #view doesn't throw: a folder that can't be listed comes back `failed`.
			// eslint-disable-next-line no-restricted-syntax
			await Promise.all(
				entries.map(async (e, i) => {
					views[i] = await this.#view(e, false, true);
					const kept = this.opened.filter(
						(o) => !ids.includes(o.entry.id) || reopened(o)
					);
					this.opened = [
						...kept,
						...views
							.filter(
								(v): v is Opened =>
									v !== undefined
									&& !kept.some((o) => o.entry.id === v.entry.id)
							)
							// One that joined already may have changed since: it answered late, or was reconnected.
							.map((v) => this.openedOf(v.entry.id) ?? v)
					];
				})
			);
			await this.refreshThemes();
		} finally {
			this.loading = false;
		}
	}

	/** Lists what an opened folder holds itself; `track`: says so in `listing` while it does. */
	async #view(entry: Entry, request: boolean, track = false): Promise<Opened> {
		// Asked without the browser's question first, also from a click: the question waits for the
		// reader as long as they take, so only this tells an entry that doesn't answer.
		const asked = permission(entry, false).then(
			() => true,
			() => true
		);
		if (!(await answerOf(entry, asked))) {
			inBackground(asked.then(() => this.#answered(entry)));
			return { entry, access: 'prompt', silent: true };
		}
		let access: Access;
		try {
			access = await permission(entry, request);
		} catch (e) {
			// Asking without a click throws; it stays to be reconnected. From a click, it failed.
			if (request) return failedView(entry, 'prompt', e);
			access = 'prompt';
		}
		if (access !== 'granted' || entry.kind !== 'folder')
			return { entry, access };
		const dir = entry.handle;
		if (track) this.listing[entry.id] = { name: entry.name, seen: 0 };
		try {
			const level = await listLevel(dir, '');
			return {
				entry,
				access,
				files: level.files,
				dirs: level.dirs,
				levels: [''],
				trees: {},
				unlisted: [],
				themeFiles: themeFilesIn(level),
				catalogFiles: catalogFilesIn(level)
			};
		} catch (e) {
			return failedView(entry, access, e);
		} finally {
			if (track) delete this.listing[entry.id];
		}
	}

	/** Shows an entry that answered after all, unless it was opened again or forgotten meanwhile. */
	async #answered(entry: Entry) {
		const waits = () => {
			const now = this.openedOf(entry.id);
			return !!now?.silent && now.entry === entry;
		};
		if (!waits()) return;
		const view = await this.#view(entry, false);
		if (!waits()) return;
		this.#put(view);
		await this.refreshThemes();
	}

	/**
	 * Gets the subfolder `dir` ('' for itself) of the opened folder `id`. `write`: to change something
	 * in it, which the browser asks about the first time (from the click that asked for the change);
	 * refused, none. One gone since it was listed throws, after the folder is listed again.
	 */
	async #folder(id: string, dir: string, write = false) {
		const g = this.#granted(id);
		if (!g) return undefined;
		if (write && !(await writable(g.root))) return undefined;
		try {
			return await dirAt(g.root, dir);
		} catch (e) {
			await this.#relistLevel(id, dir);
			throw e;
		}
	}

	/**
	 * Finds the opened folder `id` the browser lets the page read, with its handle. `listed`: only
	 * once its first level is listed; `unfailed`: only while it could be listed at all.
	 */
	#granted(
		id: string,
		need: { listed?: boolean; unfailed?: boolean } = {}
	):
		| { o: Opened & { entry: FolderEntry }; root: FileSystemDirectoryHandle }
		| undefined {
		const o = this.openedOf(id);
		if (o?.entry.kind !== 'folder' || o.access !== 'granted') return undefined;
		if ((need.listed && !o.files) || (need.unfailed && o.failed))
			return undefined;
		return { o: o as Opened & { entry: FolderEntry }, root: o.entry.handle };
	}

	/** Counts each folder's refreshes asked for, by id, so one that ends after a later one is dropped; not state. */
	#relists: Record<string, number> = {};

	#put(o: Opened) {
		this.opened = this.opened.map((x) => (x.entry.id === o.entry.id ? o : x));
	}

	/** Tells whether `dir` of the opened folder `id` has its own files and subfolders listed. */
	levelListed(id: string, dir: string) {
		return !!this.openedOf(id)?.levels?.includes(dir);
	}

	/** Finds the tree listing every file below `dir` of the folder `id`, if one is listed or being listed. */
	treeOf(id: string, dir: string) {
		return treeOf(this.openedOf(id), dir);
	}

	/** Runs the listing `key` names once, however often it's asked for while it runs. */
	#once(key: string, run: () => Promise<void>): Promise<void> {
		const known = this.#underWay.get(key);
		if (known) return known;
		const p = run().finally(() => this.#underWay.delete(key));
		this.#underWay.set(key, p);
		return p;
	}

	/** Lists what `dir` of the folder `id` holds itself, unless it is listed already. */
	ensureLevel(id: string, dir: string): Promise<void> {
		if (this.levelListed(id, dir)) return Promise.resolve();
		return this.#once(`${id}\n${dir}`, () => this.#relistLevel(id, dir));
	}

	/**
	 * Lists every file below `dir` of the folder `id`, unless a tree already does, a folder at a time
	 * into the folder's files: the table fills as it goes.
	 */
	ensureTree(id: string, dir: string): Promise<void> {
		if (this.treeOf(id, dir)) return Promise.resolve();
		return this.#once(`${id}\n${dir}\ntree`, () => this.#walk(id, dir));
	}

	/** Lists `dir` of the folder `id` again, in place of what was known of it; one gone lists its folder again. */
	async #relistLevel(id: string, dir: string): Promise<void> {
		const g = this.#granted(id, { listed: true });
		if (!g) return;
		const { o, root } = g;
		let level: Level;
		try {
			level = await listLevel(await dirAt(root, dir), dir);
		} catch (e) {
			if (!dir) return this.#put(failedView(o.entry, o.access, e));
			if (isGone(e)) await this.#relistLevel(id, folderOf(dir));
			const now = this.openedOf(id);
			if (!now?.files) return;
			// Listed as empty, so the table doesn't ask again in a loop; a refused one is named over it.
			return this.#put({
				...withLevels(now, [[dir, { files: [], dirs: [] }]]),
				...(!isGone(e) && {
					unlisted: [
						...(now.unlisted ?? []).filter((u) => u.name !== dir),
						{ name: dir, error: messageOf(e) }
					]
				})
			});
		}
		const now = this.openedOf(id);
		if (!now?.files) return;
		this.#put({
			...withLevels(now, [[dir, level]]),
			...(!dir && {
				themeFiles: themeFilesIn(level),
				catalogFiles: catalogFilesIn(level)
			})
		});
	}

	/**
	 * Walks below `dir` of the folder `id` into the tree at `at` (`dir` itself unless it's in another
	 * folder's tree), showing what it found every SHOW_EVERY ms. Stops once the tree is no longer
	 * wanted: the folder forgotten or listed afresh. A tree walked before stays whole meanwhile: what
	 * changed on disk takes its place, and nothing says it is being listed.
	 */
	async #walk(id: string, dir: string, at = dir) {
		const g = this.#granted(id, { listed: true });
		if (!g) return;
		const { root } = g;
		const asked = this.#relists[id] ?? 0;
		const own = at === dir;
		const again = own && !!this.openedOf(id)?.trees?.[at]?.done;
		let seen = 0;
		const skipped: string[] = [];
		const unlisted: SkippedFile[] = [];
		let batch: [string, Level][] = [];
		let shown = performance.now();
		const show = (done: boolean) => {
			const now = this.openedOf(id);
			if (!now?.files) return;
			const merged = withLevels(now, batch);
			const was = merged.trees?.[at];
			// What the tree left out before stays left out until this walk is through `dir`.
			const before = (was?.skipped ?? []).filter(
				(s) => !done || !atOrIn(dir, s)
			);
			const under = again && !done;
			this.#put({
				...merged,
				trees: {
					...merged.trees,
					[at]: {
						done: own ? done || again : !!was?.done,
						seen: under
							? (was?.seen ?? 0)
							: (own ? 0 : (was?.seen ?? 0)) + seen,
						// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local value built whole, not state
						skipped: [...new Set([...before, ...skipped])]
					}
				},
				unlisted: under
					? now.unlisted
					: [
							...(now.unlisted ?? []).filter((u) => !atOrIn(dir, u.name)),
							...unlisted
						]
			});
			if (!own) seen = 0;
			batch = [];
			shown = performance.now();
		};
		if (own) show(false);
		const stopped = () =>
			asked !== (this.#relists[id] ?? 0) || !this.openedOf(id)?.trees?.[at];
		try {
			await walkBelow(root, dir, {
				level: (path, level) => {
					batch.push([path, level]);
					seen += level.files.length;
					if (performance.now() - shown > SHOW_EVERY) show(false);
				},
				skipped,
				unlisted,
				stopped
			});
		} catch {
			// The folder itself gone or refused: listed again, which says so.
			await this.#relistLevel(id, dir);
		}
		if (!stopped()) show(true);
	}

	/**
	 * Lists what changed in `dir` of the folder `id`, after the page changed it: that folder again, and
	 * a folder renamed or made in it walked into the tree it is in.
	 */
	async #relist(id: string, dir: string, made?: string) {
		await this.#relistLevel(id, dir);
		if (!dir) await this.refreshThemes();
		const tree = made && this.treeOf(id, dir);
		const o = this.openedOf(id);
		if (tree && made && o?.dirs?.includes(made))
			await this.#walk(id, made, tree.at);
	}

	/**
	 * Lists the folder `id` again for what changed on disk outside the page, while it may be read; a
	 * folder waiting to be reconnected stays waiting. Lists only what `shown` shows (its folder, its
	 * tree): the rest is let go, and listed again when shown again.
	 */
	async refresh(
		id: string,
		shown: { dir: string; tree: boolean } = { dir: '', tree: false }
	) {
		if (!this.#granted(id, { unfailed: true })) return;
		const asked = (this.#relists[id] = (this.#relists[id] ?? 0) + 1);
		const tree = shown.tree ? this.treeOf(id, shown.dir) : undefined;
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local value built whole, not state
		const keep = new Set(['', shown.dir]);
		await this.#relistLevel(id, '');
		if (shown.dir) await this.#relistLevel(id, shown.dir);
		// Walked again in place: what the table shows stays until its folder is listed anew.
		if (tree) await this.#walk(id, tree.at);
		const now = this.openedOf(id);
		if (asked !== this.#relists[id] || !now?.files) return;
		const walked = tree && now.trees?.[tree.at];
		if (tree && walked)
			for (const l of now.levels ?? [])
				if (atOrIn(tree.at, l) && !walked.skipped.some((s) => atOrIn(s, l)))
					keep.add(l);
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local value built whole, not state
		const forgotten = new Set((now.levels ?? []).filter((l) => !keep.has(l)));
		// A tree not walked again goes too: a walk this refresh stopped would stay half done.
		this.#put({
			...withoutLevels(now, forgotten),
			trees: tree && walked ? { [tree.at]: walked } : {}
		});
		await this.refreshThemes();
	}

	/**
	 * Finds what `.git` or a `.gitignore` leaves out of `dir` of the opened folder `id`, by path, as
	 * listed now; undefined while it isn't listed or can't be read.
	 */
	async ignoredIn(id: string, dir: string): Promise<Set<string> | undefined> {
		const o = this.openedOf(id);
		if (o?.entry.kind !== 'folder' || !o.files || !this.levelListed(id, dir))
			return undefined;
		const level = {
			files: o.files.filter((f) => folderOf(f.path) === dir),
			dirs: (o.dirs ?? []).filter((d) => folderOf(d) === dir)
		};
		try {
			return await ignoredIn(o.entry.handle, dir, level);
		} catch {
			return undefined;
		}
	}

	/** Holds the files created here on this visit, by madeKey. */
	// Not state: asked once as a file opens.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	readonly #made = new Set<string>();
	/** Says the file `at` was created here on this visit: it is empty to be written. */
	wasMade = ({ id, path }: Current) => this.#made.has(madeKey(id, path));

	/**
	 * Creates an empty file or folder called `name` in `dir` of the folder `id`, and returns its
	 * path. Refuses (`taken`) a name already there.
	 */
	async create(
		id: string,
		dir: string,
		name: string,
		kind: 'file' | 'folder'
	): Promise<string | 'taken' | undefined> {
		const at = await this.#folder(id, dir, true);
		if (!at) return undefined;
		if (await holdsName(at, name)) return 'taken';
		if (kind === 'file') await at.getFileHandle(name, { create: true });
		else await at.getDirectoryHandle(name, { create: true });
		const path = joinPath(dir, name);
		if (kind === 'file') this.#made.add(madeKey(id, path));
		await this.#relist(id, dir, kind === 'folder' ? path : undefined);
		return path;
	}

	/**
	 * Renames the file or folder at `path` in the folder `id`; a data file's aui file, CSS and schema
	 * follow it. The open file, or one inside the folder, stays open under its new path.
	 */
	async rename(
		id: string,
		path: string,
		name: string
	): Promise<string | 'taken' | undefined> {
		const [dir, was] = splitPath(path);
		const at = await this.#folder(id, dir, true);
		if (!at) return undefined;
		if (name === was) return path;
		if (name.toLowerCase() !== was.toLowerCase() && (await holdsName(at, name)))
			return 'taken';
		const isFile = !!(await fileAt(at, was));
		const along = isFile ? await companions(at, was, name) : [];
		await renameIn(at, was, name);
		for (const [from, to] of along) await renameIn(at, from, to);
		const to = joinPath(dir, name);
		const moved = (p: string) =>
			p === path || (!isFile && isInFolder(path, p))
				? to + p.slice(path.length)
				: p;
		await this.#relist(id, dir, isFile ? undefined : to);
		if (this.current?.id === id && this.current.path) {
			const now = moved(this.current.path);
			if (now !== this.current.path) await this.#reopen({ id, path: now });
		}
		return to;
	}

	/** Copies the file at `path` beside it, `orders copy.json`, its options and CSS copied too. */
	async duplicate(id: string, path: string): Promise<string | undefined> {
		const [dir, was] = splitPath(path);
		const at = await this.#folder(id, dir, true);
		if (!at) return undefined;
		const name = await copyName(at, was);
		await duplicateIn(at, was, name);
		for (const [from, to] of await companions(at, was, name))
			await duplicateIn(at, from, to);
		await this.#relist(id, dir);
		return joinPath(dir, name);
	}

	/** Lists the names of what deleting `path` takes with it: a data file's aui file, CSS and schema. */
	async goesWith(id: string, path: string): Promise<string[]> {
		const [dir, name] = splitPath(path);
		const at = await this.#folder(id, dir);
		if (!at || !(await fileAt(at, name))) return [];
		return (await companions(at, name)).map(([from]) => from);
	}

	/** Deletes the file at `path`, with what goes with it, or the folder and all in it. */
	async remove(id: string, path: string) {
		const [dir, name] = splitPath(path);
		const at = await this.#folder(id, dir, true);
		if (!at) return;
		const along = await this.goesWith(id, path);
		await at.removeEntry(name, { recursive: true });
		for (const n of along) await at.removeEntry(n);
		const was = this.current?.path;
		if (this.current?.id === id && (was === path || isInFolder(path, was))) {
			this.current = undefined;
			this.#open = undefined;
			this.#closed();
		}
		await this.#relist(id, dir);
	}

	/**
	 * Finds what lies at `path` in the opened folder `id` ('' for the folder itself), as the disk has
	 * it: a file of any kind, a folder, or nothing. `writable`: a file may be created there.
	 */
	async kindAt(
		id: string,
		path: string
	): Promise<{ kind?: 'file' | 'folder'; writable: boolean }> {
		const g = this.#granted(id);
		if (!g) return { writable: false };
		const { root } = g;
		if (!path) return { kind: 'folder', writable: true };
		if (await fileAt(root, path)) return { kind: 'file', writable: true };
		try {
			await dirAt(root, path);
			return { kind: 'folder', writable: true };
		} catch {
			return { writable: true };
		}
	}

	/**
	 * Finds what `path` names in the opened folder `id`, its letter case aside (core's inFolder), read
	 * from the folder's listings: alike on a disk that tells case apart and one that doesn't.
	 */
	async inFolder(id: string, path: string): Promise<FolderMatch | undefined> {
		const g = this.#granted(id);
		if (!g) return undefined;
		return inFolder(path, namesIn(g.root));
	}

	/** Gives what lists the folders in the opened folder `id` by their path from it; undefined once it is gone. */
	namesIn(id: string) {
		const g = this.#granted(id);
		return g && namesIn(g.root);
	}

	/**
	 * Gets the file that data in `dir` of the folder `id` names, read as {@link fileBeside} reads
	 * an open file's links (readInFolder): `..`, a leading `/` from the root, another letter case.
	 */
	async fileFrom(
		id: string,
		dir: string,
		path: string
	): Promise<File | undefined> {
		const g = this.#granted(id);
		if (!g) return undefined;
		const { root } = g;
		const h = await readInFolder(
			dir,
			path,
			(p) => fileAt(root, p),
			namesIn(root)
		);
		return h?.getFile();
	}

	/** Finds the file at `path` in the opened folder `id` on disk, with the folder it's in; listed or not. */
	async #fileOf(id: string, path: string): Promise<FolderFile | undefined> {
		const g = this.#granted(id);
		if (!g) return undefined;
		try {
			const dir = await dirAt(g.root, folderOf(path));
			const name = baseName(path);
			return {
				path,
				name,
				handle: await dir.getFileHandle(name),
				dir
			};
		} catch {
			return undefined;
		}
	}

	/** Reopens the open file at its new path: the handle it was read from moved, its text in the editor stays. */
	async #reopen(at: Current) {
		const f = at.path ? await this.#fileOf(at.id, at.path) : undefined;
		if (!f || !this.#open) return;
		this.#open = {
			...this.#open,
			data: f.handle,
			dir: f.dir,
			version: versionOf(await f.handle.getFile())
		};
		this.current = at;
	}

	/** Finds the single file `at` is: itself, or for a file of a folder the one of `ids` that is the same on disk. */
	async singleOf(
		at: Current,
		ids: Iterable<string>
	): Promise<string | undefined> {
		if (at.path === undefined) return at.id;
		const f = await this.#fileOf(at.id, at.path);
		if (!f) return undefined;
		for (const id of ids) {
			const e = this.openedOf(id)?.entry;
			if (e?.kind === 'file' && (await e.handle.isSameEntry(f.handle)))
				return id;
		}
		return undefined;
	}

	/** Remembers the theme and language files as last read. */
	#themesSeen: Seen[] = [];

	/** Reads the themes and UI languages again when a file of theirs changed on disk. */
	async followThemes() {
		if (await anyChanged(this.#themesSeen)) await this.refreshThemes();
	}

	/**
	 * Reads afresh the `.theme.css` and `xx.ui.json` files in the folders that may be read, as themes and UI
	 * languages.
	 */
	async refreshThemes() {
		const themeFiles = this.opened.flatMap((o) =>
			(o.themeFiles ?? []).map((f) => ({ o, f }))
		);
		const catalogFiles = this.opened.flatMap((o) => o.catalogFiles ?? []);
		const seen: Seen[] = [];
		const read = async (f: FolderFile) => {
			const s = seenAs(f.handle);
			seen.push(s);
			const bytes = await readSeen(s);
			return bytes ? textIn(bytes) : '';
		};
		// A file gone since the folder was listed costs only itself.
		// eslint-disable-next-line no-restricted-syntax
		const [themes, catalogs] = await Promise.all([
			settleAll(
				themeFiles,
				({ f }) => f.path,
				async ({ o, f }) =>
					themeOf(`folder:${o.entry.id}:${f.path}`, f.name, await read(f))
			),
			settleAll(
				catalogFiles,
				(f) => f.path,
				async (f) => {
					const text = await read(f);
					// A copy of en.yaml, comments and all; a message it misreads, or one naming an
					// argument English doesn't have, shows in English instead.
					const catalog = withSourceArguments(
						isYamlName(f.name)
							? catalogFromYaml(text).messages
							: readCatalog(text)
					);
					return [catalogLanguage(f.name)!, catalog] as const;
				}
			)
		]);
		for (const s of [...themes.unreadable, ...catalogs.unreadable])
			console.warn(`Arbitrary UI: left out ${s.name}: ${s.error}`);
		this.#themesSeen = seen;
		this.themes = themes.read;
		this.catalogs = Object.fromEntries(catalogs.read);
	}

	#replace(view: Opened) {
		const rest = this.opened.filter((o) => o.entry.id !== view.entry.id);
		this.opened = [view, ...rest];
	}

	/** Remembers a file or folder, with what `extra` has for it: a field unset there stays as remembered. */
	async #remember(at: Handled, extra: EntryFields = {}): Promise<Entry> {
		const known =
			(await findEntry(at.handle, (id) => this.#live(id)))
			?? (await this.#lostAs(at));
		const given: EntryFields = Object.fromEntries(
			Object.entries(extra).filter(([, value]) => value !== undefined)
		);
		const entry: Entry = {
			...(known ?? {
				id: crypto.randomUUID(),
				name: at.handle.name
			}),
			// The handle just picked, dropped or launched carries the browser's permission; the one kept may not.
			...at,
			...given,
			openedAt: Date.now()
		};
		await putEntry(entry);
		this.#replace(await this.#view(entry, false));
		inBackground(this.#markLost(entry.id));
		return entry;
	}

	/** Finds the entry `id` where its handle answers on this visit. */
	#live(id: string): Entry | undefined {
		const o = this.openedOf(id);
		return o && !o.silent ? o.entry : undefined;
	}

	/**
	 * Finds an entry of the same name whose handle the browser lost, for `at` to take its place: nothing
	 * tells whether it is the same file, and it can't open again, so it would be listed once more for
	 * each visit that opens it. Only its id and name stay.
	 */
	async #lostAs({
		kind,
		handle
	}: Handled): Promise<Pick<Entry, 'id' | 'name' | 'lost'> | undefined> {
		const e = (await listEntries()).find(
			(x) =>
				x.lost && x.kind === kind && x.name === handle.name && !this.#live(x.id)
		);
		return e && { id: e.id, name: e.name, lost: true };
	}

	/** Records whether the browser hands the entry `id` back as stored, for later visits (EntryFields.lost). */
	async #markLost(id: string) {
		const lost = !(await comesBack(id));
		const o = this.openedOf(id);
		if (!o || o.silent || !!o.entry.lost === lost) return;
		const entry: Entry = { ...o.entry, lost };
		await putEntry(entry);
		this.#put({ ...o, entry });
	}

	/**
	 * Picks files one by one; a `.aui.json` or `.css` picked with its data file is
	 * remembered as that file's. Returns each data file picked, to open or compare them. Where they
	 * can't all be kept (readsOnce) it remembers none and returns them all to read once, as a drop
	 * of them is.
	 */
	async pickFiles(): Promise<{
		picked: Current[];
		once?: FileSystemFileHandle[];
	}> {
		let handles: FileSystemFileHandle[];
		try {
			handles = await window.showOpenFilePicker({
				id: 'open-files',
				multiple: true,
				types: [
					{
						description: t('files.pickerData'),
						accept: pickerAccept()
					}
				]
			});
		} catch {
			return { picked: [] }; // cancelled
		}
		if (readsOnce(handles)) return { picked: [], once: handles };
		return { picked: await this.addFiles(handles) };
	}

	/**
	 * Saves `text`, which no file holds (pasted, an example), as a new file where the reader picks,
	 * named like `suggestedName`, and remembers it, whatever name it got. Returns it to open;
	 * undefined when cancelled.
	 */
	async saveNew(
		text: string,
		suggestedName: string
	): Promise<Current | undefined> {
		let h: FileSystemFileHandle;
		try {
			h = await window.showSaveFilePicker({
				id: 'save-new',
				suggestedName,
				types: [{ description: t('files.pickerData'), accept: pickerAccept() }]
			});
		} catch {
			return undefined; // cancelled
		}
		await writeFile(h, text);
		const [at] = await this.addFiles([h, ...(await this.#besideInFolder(h))]);
		return at;
	}

	/** Finds the aui file, CSS and schema beside `h`, where it is in a folder opened. */
	async #besideInFolder(
		h: FileSystemFileHandle
	): Promise<FileSystemFileHandle[]> {
		const dir = await this.#folderHolding(h, (o) => o.access === 'granted');
		if (!dir) return [];
		const found: FileSystemFileHandle[] = [];
		for (const name of Object.values(sidecarNames(h.name))) {
			const beside = await dir.getFileHandle(name).catch(() => undefined);
			if (beside) found.push(beside);
		}
		return found;
	}

	/**
	 * Remembers files picked or dropped, as pickFiles does. An aui file picked with several data files
	 * that belongs to none of them by name keeps the rules of their comparison. A folder's `aui.json`
	 * is left out: it applies once its folder is opened.
	 */
	async addFiles(handles: FileSystemFileHandle[]): Promise<Current[]> {
		const named = (name: string) => handles.find((h) => h.name === name);
		const picked: Current[] = [];
		const rules = named(comparisonAuiName(handles.map((h) => h.name)) ?? '');
		for (const h of dataFilesAmong(handles)) {
			const names = sidecarNames(h.name);
			const entry = await this.#remember(
				{ kind: 'file', handle: h },
				{
					aui: named(names.aui),
					css: named(names.css),
					schema: named(names.schema)
				}
			);
			picked.push({ id: entry.id });
		}
		if (picked.length > 1 && rules) await this.#rememberRules(picked, rules);
		return picked;
	}

	/** Finds the aui file that keeps the rules of the files `at`, compared together, if one was kept. */
	rulesFor(at: readonly Current[]): FileSystemFileHandle | undefined {
		const key = comparedKey(at);
		for (const c of at) {
			const h = this.openedOf(c.id)?.entry.comparisonRules?.[key];
			if (h) return h;
		}
		return undefined;
	}

	/** Remembers `handle` as the aui file that keeps the rules of the files `at`, compared together. */
	async #rememberRules(at: readonly Current[], handle: FileSystemFileHandle) {
		const key = comparedKey(at);
		for (const c of at) {
			const o = this.openedOf(c.id);
			if (!o) continue;
			const entry: Entry = {
				...$state.snapshot<Entry>(o.entry),
				comparisonRules: { ...o.entry.comparisonRules, [key]: handle }
			};
			await putEntry(entry);
			this.opened = this.opened.map((x) =>
				x.entry.id === c.id ? { ...x, entry } : x
			);
		}
	}

	/**
	 * Makes `edits` in the aui file that keeps a comparison's rules, as it is on disk now: what it holds of others stays.
	 * Without one, `ask` (from a click) has the browser ask where, starting beside the first file, and remembers it for
	 * these files; without `ask`, nothing is written. Gives the file's name once written, `ownAui` when the name picked is
	 * the own aui file `of` one of the files compared, or `invalid`, the name of a file that takes no edits.
	 */
	async saveComparisonRules(
		at: readonly Current[],
		edits: readonly AuiEdit[],
		ask: boolean
	): Promise<
		| { written: string }
		| { ownAui: string; of: string }
		| { invalid: string }
		| undefined
	> {
		let h = this.rulesFor(at);
		if (!h) {
			if (!ask) return undefined;
			const picked = await this.#pickRulesFile(at);
			if (!picked || !('kind' in picked)) return picked;
			h = picked;
			await this.#rememberRules(at, h);
		}
		const granted =
			(await h.queryPermission({ mode: 'readwrite' })) === 'granted'
			|| (ask
				&& (await h.requestPermission({ mode: 'readwrite' })) === 'granted');
		if (!granted) return undefined;
		const rules = h;
		const { written } = await this.#inTurn(() =>
			rewrite(rules, (now = '') =>
				editableAui(now) ? editAui(now, edits) : undefined
			)
		);
		return written === undefined ? { invalid: h.name } : { written: h.name };
	}

	/** Has the browser ask for a file to keep the rules of the files `at`, not the own aui file of one of them. */
	async #pickRulesFile(at: readonly Current[]) {
		const of: (Entry & { kind: 'file' })[] = [];
		for (const c of at) {
			const e = await this.#asSingle(c);
			if (e) of.push(e);
		}
		return this.#pickPlace('aui', {
			suggestedName: rulesNameFor(of.map((e) => e.name)),
			of,
			owners: of.map((e) => e.name)
		});
	}

	/** Gives a remembered file with its aui file, one of a folder as if it was remembered by itself. */
	async #asSingle(
		at: Current
	): Promise<(Entry & { kind: 'file' }) | undefined> {
		const e = this.openedOf(at.id)?.entry;
		if (at.path === undefined) return e?.kind === 'file' ? e : undefined;
		const f = await this.#fileOf(at.id, at.path);
		if (!f) return undefined;
		const aui = await f.dir
			.getFileHandle(sidecarNames(f.name).aui)
			.catch(() => undefined);
		return {
			id: at.id,
			kind: 'file',
			name: f.name,
			handle: f.handle,
			openedAt: 0,
			aui
		};
	}

	/** Counts the starts and ends of a save dialog: odd while one is open, or what it emptied isn't back yet. */
	#dialogs = 0;

	/** Asks as {@link #askPlace} does, the files on disk not looked at meanwhile. */
	async #pickPlace(...asked: AskedPlace) {
		this.#dialogs++;
		try {
			return await this.#askPlace(...asked);
		} finally {
			this.#dialogs++;
		}
	}

	/**
	 * Has the browser ask where a file of `kind` goes: the one way to, for a single file's own and for a comparison's
	 * rules. It starts beside the files it is for, `of`. The browser empties an existing file as it is picked, before the
	 * page may look: one remembered with `of`, or as any comparison's rules, is put back as it was. The data itself is refused in words, and so is the own
	 * aui file of one of `owners`. A name without the kind's ending gets it (`rules.json` → `rules.aui.json`): beside the
	 * file picked when an opened folder holds it, else the browser asks again with that name, which keeps an existing file
	 * from being replaced unasked. The file picked stays, empty: it may be one the browser emptied.
	 */
	async #askPlace(
		...[kind, { suggestedName: suggested, of, owners = [] }]: AskedPlace
	): Promise<
		FileSystemFileHandle | { ownAui: string; of: string } | undefined
	> {
		const held: {
			h: FileSystemFileHandle;
			bytes: ArrayBuffer;
			data: boolean;
		}[] = [];
		for (const e of of) {
			held.push({ h: e.handle, bytes: await bytesOf(e.handle), data: true });
		}
		const rules = this.opened.flatMap((o) =>
			Object.values(o.entry.comparisonRules ?? {})
		);
		const beside = of.flatMap((e) => [e.aui, e.css, e.schema]);
		for (const h of [...beside, ...rules]) {
			// One gone, or not to be read, can't be put back.
			const bytes = h && (await bytesOf(h).catch(() => undefined));
			if (bytes) held.push({ h, bytes, data: false });
		}
		let startIn: FileSystemHandle | undefined = of.at(0)?.handle;
		let suggestedName = suggested;
		for (;;) {
			let h: FileSystemFileHandle;
			try {
				h = await window.showSaveFilePicker({
					suggestedName,
					...(startIn && { startIn }),
					types: [pickerType(kind)]
				});
			} catch (e) {
				if (e instanceof DOMException && e.name === 'AbortError')
					return undefined; // cancelled
				// Too long after the click.
				if (
					e instanceof DOMException
					&& ['SecurityError', 'NotAllowedError'].includes(e.name)
				)
					throw new Refusal(
						t('app.dialogRefused', { name: of.at(0)?.name ?? suggested }),
						{ cause: e }
					);
				throw e;
			}
			for (const was of held) {
				if (!(await was.h.isSameEntry(h))) continue;
				await writeFile(h, new Uint8Array(was.bytes));
				if (!was.data) break;
				const open = this.#open;
				if (open && (await open.data.isSameEntry(h)))
					open.version = versionOf(await h.getFile());
				throw new Refusal(t('app.pickedIsData', { name: h.name, suggested }));
			}
			const name = NAMED_AS[kind](h.name);
			const owner = auiOwner(name, [...owners]);
			if (owner) return { ownAui: name, of: owner };
			if (name === h.name) return h;
			const folder = await this.#folderHolding(h);
			if (folder) return folder.getFileHandle(name, { create: true });
			startIn = h;
			suggestedName = name;
		}
	}

	/** Finds the folder `h` sits in, among folders opened that `may` be used: written, asking when needed, unless it says otherwise. */
	async #folderHolding(
		h: FileSystemFileHandle,
		may: (o: Opened) => boolean | Promise<boolean> = (o) =>
			writable(o.entry.handle)
	): Promise<FileSystemDirectoryHandle | undefined> {
		for (const o of this.opened) {
			if (o.entry.kind !== 'folder' || o.silent) continue;
			const path = await o.entry.handle.resolve(h).catch(() => null);
			if (!path || !(await may(o))) continue;
			let dir = o.entry.handle;
			for (const part of path.slice(0, -1))
				dir = await dir.getDirectoryHandle(part);
			return dir;
		}
		return undefined;
	}

	/**
	 * Reads remembered single files as they are now: several picked together, to compare. Each one's own
	 * aui file comes with it, and the aui file that keeps the rules of their comparison.
	 */
	readFiles(at: Current[]) {
		const rules = at.length > 1 ? this.rulesFor(at) : undefined;
		const handles = [
			...at.flatMap((c) => {
				const e = this.openedOf(c.id)?.entry;
				if (e?.kind !== 'file') return [];
				return [e.handle, ...(at.length > 1 && e.aui ? [e.aui] : [])];
			}),
			...(rules ? [rules] : [])
		];
		return this.#readHandles(handles);
	}

	/** Reads one remembered file as it is now, to compare: with its own aui file, and its folder's `aui.json`. */
	async readOne(at: Current) {
		if (at.path) return this.readPaths(at.id, [at.path]);
		const e = this.openedOf(at.id)?.entry;
		const handles =
			e?.kind === 'file' ? [e.handle, ...(e.aui ? [e.aui] : [])] : [];
		return { ...(await this.#readHandles(handles)), folderAui: [] };
	}

	/** Reads the aui file that keeps the rules of the files `at`, compared together, if one was kept. */
	async readRules(at: readonly Current[]) {
		const rules = at.length > 1 ? this.rulesFor(at) : undefined;
		return this.#readHandles(rules ? [rules] : []);
	}

	#readHandles(handles: readonly FileSystemFileHandle[]) {
		return settleAll(
			handles,
			(h) => h.name,
			async (h) => readFile(await h.getFile(), undefined, this.textLocale)
		);
	}

	async pickFolder(): Promise<Opened | undefined> {
		let handle: FileSystemDirectoryHandle;
		try {
			handle = await window.showDirectoryPicker({
				id: 'open-folder',
				mode: 'read'
			});
		} catch {
			return undefined;
		}
		return this.addFolder(handle);
	}

	/** Remembers and lists a folder picked or dropped; writing it is asked for at the first change. */
	async addFolder(
		handle: FileSystemDirectoryHandle
	): Promise<Opened | undefined> {
		const entry = await this.#remember({ kind: 'folder', handle });
		await this.refreshThemes();
		return this.openedOf(entry.id);
	}

	/** Asks the browser again, from a click on the entry: what it may read now, or why not. */
	async reconnect(id: string): Promise<Opened | undefined> {
		const o = this.openedOf(id);
		if (!o) return undefined;
		const view = await this.#view(o.entry, true);
		this.opened = this.opened.map((x) => (x.entry.id === id ? view : x));
		await this.refreshThemes();
		return view;
	}

	/** Holds what runs when a file or folder is forgotten, with its id: a document made from it goes too. */
	readonly #forgotten: ((id: string) => void)[] = [];
	/** Has `f` run with the id of each file or folder forgotten, open or not (a file compared). */
	onForgotten(f: (id: string) => void) {
		this.#forgotten.push(f);
	}

	async forget(id: string) {
		await deleteEntry(id);
		this.opened = this.opened.filter((o) => o.entry.id !== id);
		if (this.current?.id === id) {
			this.current = undefined;
			this.#open = undefined;
			this.#closed();
		} else for (const f of this.#forgotten) f(id);
		await this.refreshThemes();
	}

	/** Holds the open file as last read or written, to tell the reader's edits from changes on disk. */
	#open?: OpenFile;

	async #read(at: Current): Promise<Omit<OpenFile, 'asRead'> | undefined> {
		const o = this.openedOf(at.id);
		if (!o || o.access !== 'granted') return undefined;
		if (o.entry.kind === 'file') {
			const data = o.entry.handle;
			const { aui, css, schema } = o.entry;
			const unreadable: SkippedFile[] = [];
			// A file remembered beside it and gone since opens the data without it, said.
			const seen: OpenFile['beside'] = [];
			const beside = (h: FileSystemFileHandle | undefined, kind: Sidecar) => {
				if (!h) return undefined;
				const s = { ...seenAs(h), kind };
				seen.push(s);
				return readSeen(s).then(
					(bytes) => bytes && textIn(bytes),
					(e: unknown) => {
						unreadable.push({
							name: h.name,
							error: messageOf(e)
						});
						return undefined;
					}
				);
			};
			/* eslint-disable no-restricted-syntax -- only the data file itself fails the open */
			const [file, h, c, sc] = await Promise.all([
				data.getFile(),
				beside(aui, 'aui'),
				beside(css, 'css'),
				beside(schema, 'schema')
			]);
			/* eslint-enable no-restricted-syntax */
			const read = await readFile(file, undefined, this.textLocale);
			const disk = {
				text: read.decoded.text,
				file: read,
				auiText: h,
				css: c,
				schema: sc,
				...(unreadable.length && { unreadable })
			};
			return {
				entry: o.entry,
				data,
				version: versionOf(file),
				companion: [],
				beside: seen,
				disk
			};
		}
		const f = at.path ? await this.#fileOf(at.id, at.path) : undefined;
		if (!f) return undefined;
		const file = await f.handle.getFile();
		const companion: Seen[] = [];
		const read = await readWithCompanion(
			file,
			reader(f.dir, companion).read,
			this.textLocale
		);
		const text = read.decoded.text;
		const { seen, ...beside } = await readAround(
			f.dir,
			f.name,
			text,
			o.entry.handle,
			f.path
		);
		const disk = { text, file: read, ...beside };
		return {
			entry: o.entry,
			data: f.handle,
			dir: f.dir,
			version: versionOf(file),
			companion,
			beside: seen,
			disk
		};
	}

	/** Counts loads begun, so one overtaken by a later one is dropped; not state. */
	#loads = 0;

	/**
	 * Reads `at` and makes it the open file; undefined when it can't be read or a later load began meanwhile.
	 * `leaving` runs right before, while the file open until now still takes writes beside it. Once read,
	 * it opens only where `wanted` still says so.
	 */
	async load(
		at: Current,
		leaving?: () => void,
		wanted: () => boolean = () => true
	): Promise<Loaded | undefined> {
		const n = ++this.#loads;
		const read = await this.#read(at);
		if (!read || n !== this.#loads || !wanted()) return undefined;
		leaving?.();
		this.#open = { ...read, asRead: textsBeside(read.disk) };
		this.current = at;
		return read.disk;
	}

	/** Holds what the page last took from disk, or wrote, as each file beside the open one; undefined with none open. */
	get asRead() {
		return this.#open?.asRead;
	}

	/** Tells that the open file is a single one whose aui file isn't known: only the reader's click can say where it goes. */
	get auiUnplaced(): boolean {
		const at = this.current;
		return !!at && at.path === undefined && !this.openedOf(at.id)?.entry.aui;
	}

	/** Reads the open file's `kind` as it is on disk now. */
	async besideNow(kind: Sidecar): Promise<string | undefined> {
		const at = this.#open && placeBeside(this.#open, kind);
		return at && readNow(at);
	}

	/**
	 * Reads the open file again, when it changed on disk since it was read or written; `gone` once it
	 * isn't there. The files beside it count as before until the page takes them.
	 */
	async changedOnDisk(): Promise<Loaded | 'gone' | undefined> {
		const dialogs = this.#dialogs;
		if (!this.#open || !this.current || dialogs % 2) return undefined;
		let file: File;
		try {
			file = await this.#open.data.getFile();
		} catch (e) {
			// Deleted, moved or rotated away; any other failure may pass by the next check.
			return isGone(e) ? 'gone' : undefined;
		}
		if (
			versionOf(file) === this.#open.version
			&& !(await anyChanged(this.#open.companion))
		)
			return undefined;
		const { asRead } = this.#open;
		const read = await this.load(
			this.current,
			undefined,
			() => dialogs === this.#dialogs
		);
		if (read && this.#open) this.#open.asRead = asRead;
		return read;
	}

	/**
	 * Reads the files beside the open one again, when one of them changed on disk, appeared or went since
	 * they were read: what is open, its data as it was. While the page writes one itself, the next check
	 * finds what came of it.
	 */
	async besideChangedOnDisk(): Promise<Loaded | undefined> {
		const open = this.#open;
		const writes = this.#writes;
		const dialogs = this.#dialogs;
		if (!open || this.#writesUnderWay || dialogs % 2) return undefined;
		if (!(await anyChanged(open.beside))) return undefined;
		const read = await this.#besideAgain(open);
		if (
			open !== this.#open
			|| writes !== this.#writes
			|| dialogs !== this.#dialogs
		)
			return undefined;
		open.beside = read.seen;
		open.disk = { ...open.disk, ...read.disk };
		return open.disk;
	}

	async #besideAgain(
		open: OpenFile
	): Promise<{ seen: OpenFile['beside']; disk: Partial<Loaded> }> {
		if (open.dir && open.entry.kind === 'folder' && this.current?.path) {
			const { seen, ...disk } = await readAround(
				open.dir,
				open.data.name,
				open.disk.text,
				open.entry.handle,
				this.current.path
			);
			return { seen, disk };
		}
		// Only what changed: one the browser won't let the page read stays as it was.
		const seen = open.beside.map((s) => ({ ...s }));
		const disk: Partial<Loaded> = {};
		for (const s of seen)
			if (s.kind && (await changedSince(s))) {
				const bytes = await readSeenOrNone(s);
				disk[LOADED_AS[s.kind]] = bytes && textIn(bytes);
			}
		return { seen, disk };
	}

	/** Has the next check read the files beside the open one again, changed or not. */
	readBesideAnew() {
		for (const s of this.#open?.beside ?? []) s.version = 'not read';
	}

	/** Gives the open file as last read or written. */
	get fileRead(): ReadFile | undefined {
		return this.#open?.disk.file;
	}

	/** Reads the open file again as another encoding, which saving then writes. */
	readAs(encoding: string): ReadFile | undefined {
		const open = this.#open;
		const f = open?.disk.file;
		if (!open || !f) return undefined;
		const again = readAs(f, encoding);
		open.disk = {
			...open.disk,
			text: again.decoded.text,
			file: again
		};
		return again;
	}

	/**
	 * Names the open file when the browser would refuse to save it where it is, asking for write
	 * access first (needs a click or key press): turning Edit on asks, so the reader learns
	 * before changing anything. Access refused isn't a refusal here: saving asks again.
	 */
	async saveRefusedHere(): Promise<string | undefined> {
		const open = this.#open;
		if (!open || !(await writable(open.data))) return undefined;
		return (await writeBlocked(open.data)) ? open.data.name : undefined;
	}

	/**
	 * Writes the data in the encoding it was read as, a character it lacks with the format's own escape
	 * (encodeForSave). Where the format has none, writes nothing and names the character, unless `utf8`
	 * says the reader chose UTF-8 for the file.
	 */
	async saveData(
		text: string,
		utf8 = false
	): Promise<
		| {
				file: ReadFile;
				/** Lists the characters written with an escape, which the file's text now holds. */
				written: { char: string; as: string }[];
				missing?: undefined;
		  }
		| { missing: string; at: number; encoding: string; file?: undefined }
		| 'refused'
		| undefined
	> {
		const open = this.#open;
		// A file read from its bytes shows as a document about it; writing that back would replace it.
		if (
			!open
			|| text === open.disk.text
			|| fileTypeOf(open.data.name)?.document
		)
			return;
		const { name } = open.data;
		const saved = encodeForSave(
			text,
			open.disk.file ?? {
				name,
				bytes: new TextEncoder().encode(open.disk.text),
				decoded: { text: open.disk.text, encoding: 'utf-8', by: 'utf-8' }
			},
			{ utf8 }
		);
		if (!saved.bytes) return saved;
		if (!(await writable(open.data))) return 'refused';
		const { bytes, decoded, written } = saved;
		await writeFile(open.data, bytes);
		const file: ReadFile = { name, bytes, decoded };
		open.disk = {
			...open.disk,
			text: decoded.text,
			file
		};
		open.version = versionOf(await open.data.getFile());
		return { file, written };
	}

	/**
	 * Reads a subfolder's (`dir`, '' for the folder itself) files of a type that open together, with their
	 * companions (togetherIn), and the `aui.json` in their folder.
	 */
	async togetherIn(id: string, dir: string, type: FileType) {
		await this.ensureLevel(id, dir);
		const o = this.openedOf(id);
		const group = togetherIn(o?.files ?? [], dir).find((g) => g.type === type);
		return this.#readInFolder(id, group?.files ?? []);
	}

	/**
	 * Reads files of the opened folder `id` by their paths from its root, to compare: each with its own
	 * aui file, and the `aui.json` in each one's folder.
	 */
	async readPaths(id: string, paths: readonly string[]) {
		const want = paths.flatMap((p) => [
			p,
			joinPath(folderOf(p), sidecarNames(baseName(p)).aui)
		]);
		const files = (this.openedOf(id)?.files ?? []).filter((f) =>
			want.includes(f.path)
		);
		// One in a folder never listed, opened by its address, is looked up on disk.
		for (const path of want.filter((p) => !files.some((f) => f.path === p))) {
			const found = await this.#fileOf(id, path);
			if (found) files.push(found);
		}
		return this.#readInFolder(id, files);
	}

	/** Reads `files` of the opened folder `id`, with the `aui.json` in their folders. */
	async #readInFolder(id: string, files: readonly FolderFile[]) {
		const o = this.openedOf(id);
		// eslint-disable-next-line no-restricted-syntax -- the files settle one by one inside; the folders' aui files read beside them
		const [read, folderAui] = await Promise.all([
			settleAll(
				files,
				(f) => f.path,
				async (f) => ({
					...(await readFile(
						await f.handle.getFile(),
						undefined,
						this.textLocale
					)),
					path: f.path
				})
			),
			o?.entry.kind === 'folder' && files.length
				? readFolderAui(
						o.entry.handle,
						files.filter((f) => !isAuiFile(f.path)).map((f) => f.path)
					).catch(() => [])
				: []
		]);
		return { ...read, folderAui };
	}

	/**
	 * Gets a file by its path from the open file (`clips/intro.mp3`, `../assets/logo.png`, `/img/a.png`
	 * from the opened folder's root), within the opened folder (folderPath): what the data's links
	 * to sounds and images read. Undefined for a single file, which has no folder.
	 */
	/**
	 * Lists the files at and below the open file's folder the viewer reads, by their paths from it
	 * (core's filesBelow): none for a file opened on its own, outside a folder.
	 */
	async filesBeside(): Promise<string[]> {
		return this.#filesBelow({});
	}

	/**
	 * Lists every file at and below the open file's folder, whatever reads it (a song, a shader), by
	 * its path from it: those an exported page may carry.
	 */
	async everyFileBeside(): Promise<string[]> {
		return this.#filesBelow({ every: true, max: MAX_EXPORTED });
	}

	#filesBelow(o: Parameters<typeof filesBelow>[2]): Promise<string[]> {
		const open = this.#open;
		const at = this.current?.path;
		if (!open?.dir || open.entry.kind !== 'folder' || at === undefined)
			return Promise.resolve([]);
		return filesBelow(folderOf(at), namesIn(open.entry.handle), o);
	}

	/** Gets the open file while it is the document shown: `current` is cleared as another takes its place. */
	get #openShown(): OpenFile | undefined {
		return this.current && this.#open;
	}

	/** Gets the open file's opened folder and its path there; undefined where it was opened by itself. */
	#inOpenedFolder() {
		const open = this.#openShown;
		const path = this.current?.path;
		if (!open?.dir || open.entry.kind !== 'folder' || path === undefined)
			return undefined;
		return { root: open.entry.handle, path };
	}

	/**
	 * Tells whether the document shown was opened by itself, with no file of an opened folder behind it.
	 * `madeFrom`: the remembered files of one made from several, none of which is the open file.
	 */
	openedAlone(madeFrom: readonly Current[]): boolean {
		return (
			!this.#inOpenedFolder() && !madeFrom.some((f) => f.path !== undefined)
		);
	}

	async fileBeside(path: string): Promise<File | undefined> {
		const open = this.#openShown;
		// A sound file's document names the file itself (see readFile).
		if (open && path === open.data.name) return open.data.getFile();
		const at = this.#inOpenedFolder();
		if (!at) return undefined;
		const { root } = at;
		const h = await readInFolder(
			folderOf(at.path),
			path,
			(p) => fileAt(root, p),
			namesIn(root)
		);
		return h?.getFile();
	}

	/** Holds the last write beside the data: the next waits for it, or it would read a file half its own. */
	#writing: Promise<unknown> = Promise.resolve();

	/** Counts the writes beside the data begun, and those not done yet: a check meanwhile could take one for another program's. */
	#writes = 0;
	#writesUnderWay = 0;

	/** Runs `write` once the writes beside the data begun before it are done. */
	#inTurn<T>(write: () => Promise<T>): Promise<T> {
		this.#writes++;
		this.#writesUnderWay++;
		const next = this.#writing
			.then(write, write)
			.finally(() => this.#writesUnderWay--);
		this.#writing = next.catch(() => {});
		return next;
	}

	/**
	 * Writes an aui file, CSS or a schema beside the open file: in a folder without asking, for a
	 * single file to the file picked or saved for it. `needs-pick` when a single file has none
	 * yet, or one it may only read, which only a click on {@link pickSidecar} can settle. A file
	 * another program changed since the page read it is left as it is (`changed`), unless `over` is
	 * what it holds: the reader saw that and chose their own.
	 */
	saveSidecar(
		kind: Sidecar,
		text: string,
		over?: string
	): Promise<BesideSaved> {
		const open = this.#open;
		return this.#inTurn(async () => {
			if (!open || text === open.asRead[kind]) return 'unchanged';
			const at = placeBeside(open, kind);
			if (!at) return text.trim() ? 'needs-pick' : 'unchanged';
			// A folder's first change asks the browser, from the typing. A file picked with its data may only
			// be read: asking needs a click, as it does once a folder was refused.
			const may =
				'dir' in at
					? await writable(open.entry.handle)
					: (await at.queryPermission({ mode: 'readwrite' })) === 'granted';
			return may ? writeBeside(open, at, kind, text, over) : 'needs-pick';
		});
	}

	/**
	 * Makes Save view's edits in the `aui.json` of the open file's folder, as it is on disk now: `read` is
	 * the text they were made from. Gives the text written; undefined when the browser may not write
	 * the folder, or the file no longer has the entry they go into, or no longer reads as JSON. Only a
	 * file of an opened folder has one.
	 */
	editFolderAui(
		edits: readonly AuiEdit[],
		read: string
	): Promise<{ written: string } | { refused: 'folder' | 'file' }> {
		const open = this.#open;
		return this.#inTurn(async () => {
			if (!open?.dir || !(await writable(open.entry.handle)))
				return { refused: 'folder' };
			const { written } = await rewrite(
				{ dir: open.dir, name: FOLDER_AUI },
				(now = read) => {
					const moved = editsMoved(edits, read, now);
					return moved && editableAui(now) ? editAui(now, moved) : undefined;
				}
			);
			return written === undefined ? { refused: 'file' } : { written };
		});
	}

	/**
	 * Has a place for the open file's `kind` that may be written, asking for what is missing, from a click: a folder's or a
	 * remembered file's permission, else where it goes. One already beside the file in an open folder is found unasked.
	 * False when the browser may not, or the reader cancelled.
	 */
	async placeBesideOpen(kind: Sidecar): Promise<boolean> {
		const open = this.#open;
		if (!open) return false;
		if (open.dir) return writable(open.entry.handle);
		const suggestedName = sidecarNames(open.data.name)[kind];
		const known =
			open.entry[kind]
			?? (await this.#besideInFolder(open.data)).find(
				(h) => h.name === suggestedName
			);
		const h =
			known && (await writable(known))
				? known
				: await this.#pickPlace(kind, {
						suggestedName,
						of: open.entry.kind === 'file' ? [open.entry] : []
					});
		if (!h || !('kind' in h)) return false;
		if (h === open.entry[kind]) return true;
		open.entry = { ...open.entry, [kind]: h };
		await putEntry($state.snapshot<Entry>(open.entry));
		this.opened = this.opened.map((o) =>
			o.entry.id === open.entry.id ? { ...o, entry: open.entry } : o
		);
		// Not read yet: what it holds isn't written over unseen.
		open.asRead[kind] = '';
		open.beside = [
			...open.beside.filter((s) => s.kind !== kind),
			{ ...seenAs(h), kind }
		];
		return true;
	}

	/**
	 * Writes the open file's aui file, CSS or schema where {@link placeBesideOpen} has a place for it. False without one; a
	 * file that says something else stays, as in {@link saveSidecar}.
	 */
	async pickSidecar(
		kind: Sidecar,
		text: string
	): Promise<boolean | { changed: string }> {
		if (!(await this.placeBesideOpen(kind))) return false;
		const saved = await this.saveSidecar(kind, text);
		return typeof saved === 'object' ? saved : saved !== 'needs-pick';
	}
}

/** Gives a name picked for a file of each kind the ending the kind goes by. */
const NAMED_AS: Record<Sidecar, (name: string) => string> = {
	aui: asAuiName,
	css: (name) => (/\.css$/i.test(name) ? name : `${name}.css`),
	schema: (name) =>
		/\.schema\.json$/i.test(name)
			? name
			: `${name.replace(/\.json$/i, '')}.schema.json`
};

/** Remembers a file picked by itself, not read yet. */
const seenAs = (h: FileSystemFileHandle): Seen => ({
	find: () => Promise.resolve(h),
	version: undefined
});

/** Reads what lies beside the file `name` in `dir`, at `path` in the opened folder `root`, and that folder's `aui.json`. */
async function readAround(
	dir: FileSystemDirectoryHandle,
	name: string,
	text: string,
	root: FileSystemDirectoryHandle,
	path: string
) {
	const seen: Seen[] = [];
	// eslint-disable-next-line no-restricted-syntax -- a file and its sidecars are read as one
	const [sidecars, folderAui] = await Promise.all([
		readSidecars(dir, name, text, seen),
		readFolderAui(root, path, seen)
	]);
	return { ...sidecars, folderAui, seen };
}

/** Finds where the file beside `open` that holds its `kind` is, or goes; undefined for a single file with none picked. */
const placeBeside = (open: OpenFile, kind: Sidecar): Beside | undefined =>
	open.dir
		? { dir: open.dir, name: sidecarNames(open.data.name)[kind] }
		: open.entry[kind];

/** Writes the `kind` beside `open`, unless another program changed it to something else than `text` or `over`. */
async function writeBeside(
	open: OpenFile,
	at: Beside,
	kind: Sidecar,
	text: string,
	over?: string
): Promise<Exclude<BesideSaved, 'needs-pick'>> {
	const known = [undefined, open.asRead[kind], text, over];
	const { was, written } = await rewrite(at, (now) =>
		known.includes(now) ? text : undefined
	);
	if (written === undefined) return { changed: was ?? '' };
	open.asRead[kind] = text;
	return was === text ? 'unchanged' : 'saved';
}

/** Names what can sit beside a data file: its aui file, its CSS, its JSON Schema. */
export const SIDECARS = ['aui', 'css', 'schema'] as const;
export type Sidecar = (typeof SIDECARS)[number];

/** Names the field of Loaded each comes in. */
const LOADED_AS = { aui: 'auiText', css: 'css', schema: 'schema' } as const;

/** Names what the save picker offers for a sidecar: its kind of file, by name and extension. */
function pickerType(kind: Sidecar): FilePickerAcceptType {
	if (kind === 'css')
		return { description: 'CSS', accept: { 'text/css': ['.css'] } };
	if (kind === 'schema')
		return {
			description: 'JSON Schema',
			accept: { 'application/schema+json': ['.json'] }
		};
	return {
		description: t('common.aui'),
		accept: { 'application/json': ['.json'] }
	};
}

/** Gives the text of each file beside the data in what was read, '' where there is none. */
export const textsBeside = (d: Partial<Loaded>): Record<Sidecar, string> => ({
	aui: d.auiText ?? '',
	css: d.css ?? '',
	schema: d.schema ?? ''
});
