// Shows folders in the preview as tables of their files: the home page, the examples, a folder the
// reader opened; a file clicked shown beside the table, files of a type opened together, and the
// path above it all. A folder's table is its rows, never text in the editor; what the reader
// changes in it is kept per folder in this browser.
import { SvelteMap } from 'svelte/reactivity';
import {
	loadExample,
	type Example,
	type ExampleGroup
} from '@arbitrary-ui/examples';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { isOneOf, isPlainObject } from '@arbitrary-ui/core/infer/guards';
import type { Hints } from '@arbitrary-ui/core/infer/hints';
import { editHints, type HintEdit } from '@arbitrary-ui/core/infer/hints-edit';
import {
	combineFiles,
	type SkippedFile
} from '@arbitrary-ui/core/input/combine';
import type { ReadFile } from '@arbitrary-ui/core/input/decode';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import { folderOf, joinPath } from '@arbitrary-ui/core/input/folder-path';
import {
	load,
	oneOf,
	removeStarting,
	save
} from '@arbitrary-ui/core/input/storage';
import { togetherIn, type FileType } from '@arbitrary-ui/core/plugins';
import type {
	PickedCommands,
	RowCommand,
	RowCommands
} from '@arbitrary-ui/viewer/render/row-commands';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import type { ViewerDoc, ViewerHost } from '@arbitrary-ui/viewer/types';
import {
	LIST_LIMITS,
	type FolderFile as DiskFile
} from '#web/workspace/folder.ts';
import {
	FOLDER_MODES,
	fileTableHints,
	folderRows,
	readDetails,
	type FileDetails,
	type FileRow,
	type FolderMode,
	type Listed
} from '#web/workspace/listing.ts';
import {
	supported,
	type Current,
	type Opened,
	type Workspace
} from '#web/workspace/workspace.svelte.ts';
import type { FolderPlace } from './address.ts';
import { changeFailed, promptCreate } from './file-actions';
import {
	EXAMPLES_FOLDER,
	HOME_FOLDER,
	folderPickedCommands,
	folderRowCommands,
	rowAt,
	type FolderDoes,
	type ShownFolder
} from './folder-view';
import { HOME_TILES, homeHints, homeRows } from './home';

/** Holds the home page's listing: it shows tiles, not files of a folder. */
const NO_FILES: Listed = { files: [] };

const STORE = {
	fileClick: 'arbitrary-ui:file-click',
	folderMode: 'arbitrary-ui:folder-mode',
	/** Starts the keys of the reader's hints for each folder, see hintsKey. */
	folderHints: 'arbitrary-ui:folder-hints:'
};

/** Describes a file read to show beside a folder's table. */
export interface PeekRead {
	text: string;
	value?: unknown;
	hints?: string;
	css?: string;
	name: string;
}

/** Describes what the page lends: its document, and how it opens what a folder names. */
export interface FoldersHost {
	/** Returns the editor's text. */
	text(): string;
	/** Returns the example the editor holds, '' for none. */
	exampleId(): string;
	/** Shows a folder's rows with `hints` in place of what showed, the document named `name`; the editor's text stays out of it. */
	showListing(rows: unknown, hints: string, name: string): void;
	/** Shows the folder's rows again, listed anew, and its hints where they changed. */
	updateListing(rows: unknown, hints: string): void;
	openDoc(at: Current): Promise<void>;
	openExample(id: string): Promise<void>;
	showFiles(read: ReadFile[], unreadable: SkippedFile[], folder?: string): void;
	/** Asks for files to open, from a click. */
	pickFiles(): Promise<void>;
	/** Builds a document shown beside the table, as the preview would show it, read-only. */
	peekDoc(read: PeekRead): ViewerDoc;
}

/** Says why a remembered file or folder still can't be opened after asking again, if it can't. */
export function whyClosed(o: Opened): string | undefined {
	const { name, kind } = o.entry;
	if (o.gone) return t('app.openedGone', { name, kind });
	if (o.failed)
		return t('app.openedUnreadable', {
			name,
			kind,
			reason: o.failed
		});
	if (o.access !== 'granted') return t('app.openedNotAllowed', { name, kind });
	return undefined;
}

/**
 * Lists the examples as a folder of their categories, each example a file in one, named as the
 * examples package names them and in its order; each file says which example it is.
 */
const examplesListing = (groups: ExampleGroup[]) => ({
	files: groups.flatMap((g) =>
		g.examples.map((e) => ({
			path: `${g.name}/${e.name}`,
			name: e.file ?? e.id,
			id: e.id
		}))
	),
	ordered: true
});

/** Names where the reader's changes to a folder's table are kept: per opened folder and subfolder. */
const hintsKey = (id: string, dir: string) =>
	`${STORE.folderHints}${KEPT_AS[id] ?? id}:${dir}`;

/** Names the home page and the examples in a storage key, in place of their ids' control character. */
const KEPT_AS: Record<string, string> = {
	[HOME_FOLDER]: 'home',
	[EXAMPLES_FOLDER]: 'examples'
};

/**
 * Lays the reader's hints for a folder (`own`, as kept) over the ones its table is made with: an
 * option of theirs wins, and one they set to null takes the table's away.
 */
function layered(base: Hints, own: string | null): string {
	let mine: unknown;
	try {
		mine = JSON.parse(own ?? '{}');
	} catch {
		mine = {};
	}
	const out: Record<string, unknown> = { ...base };
	if (isPlainObject(mine))
		for (const [key, options] of Object.entries(mine)) {
			if (!isPlainObject(options)) continue;
			const merged: Record<string, unknown> = {
				...(base[key] as Record<string, unknown> | undefined)
			};
			for (const [o, v] of Object.entries(options))
				if (v === null) delete merged[o];
				else merged[o] = v;
			out[key] = merged;
		}
	return JSON.stringify(out, null, 2);
}

export class Folders {
	/** Holds the folder the preview shows as a table of its files, until something else opens (leave). */
	#shown = $state<ShownFolder>();
	readonly onShow = $derived(this.#shown);

	/** Holds each opened folder's sizes and dates, once read, by its id. */
	#details = new SvelteMap<string, FileDetails>();
	/** Remembers the list of files each folder's details were last read for, by its id; not state. */
	#detailsRead: Record<string, readonly DiskFile[] | undefined> = {};
	/** Holds why opening or changing something in a folder failed, for the banner over its table. */
	failure = $state<string>();
	/** Holds what a click on a file in a folder does, the reader's pick: Shift does the other. */
	fileClick = $state<'beside' | 'open'>(
		oneOf(load(STORE.fileClick), ['beside', 'open'] as const, 'beside')
	);

	/** Holds how folders show, the reader's last pick: one level at a time, or as a tree. */
	mode = $state<FolderMode>(
		oneOf(load(STORE.folderMode), FOLDER_MODES, 'details')
	);

	/**
	 * Counts what was asked to show beside the table, so a read that ends after a later click (or
	 * after the pane was closed) shows nothing; not state.
	 */
	#peekAsked = 0;

	/** Holds the rows the table shows: a row the table names by its place is found here; not state. */
	#shownRows: FileRow[] = [];
	/** Remembers the rows last shown, as JSON, to tell when a relist changed them; not state. */
	#rowsShown: string | undefined;
	/** Remembers the hints last shown, to tell when the home page's names changed; not state. */
	#hintsShown: string | undefined;

	/** Holds a file clicked in a folder's table, shown read-only beside it; `open` makes it the document. */
	peek = $state.raw<{
		at: { id: string; path: string };
		doc: ViewerDoc;
		/** Reads what the data names by path: a playlist's songs, a gallery's pictures. */
		host?: ViewerHost;
		open: () => void;
	}>();

	/**
	 * Lists what the opened folder on show leaves out, for notes over its table: subfolders the system
	 * refused, files past the listing's limit, folders too deep to list.
	 */
	readonly notices = $derived.by((): string[] => {
		const o = this.onShow && this.ws.openedOf(this.onShow.id);
		if (!o?.files) return [];
		const out: string[] = [];
		if (o.unlisted?.length)
			out.push(
				t('folders.unlisted', {
					names: o.unlisted.map((u) => u.name).join(', ')
				})
			);
		if (o.capped)
			out.push(
				t('folders.capped', {
					count: LIST_LIMITS.files,
					n: LIST_LIMITS.files.toLocaleString()
				})
			);
		if (o.deeper?.length)
			out.push(
				t('folders.deeper', {
					count: o.deeper.length,
					n: o.deeper.length.toLocaleString(),
					depth: LIST_LIMITS.depth
				})
			);
		return out;
	});

	/** Holds the file shown beside the table, while the table it came from shows. */
	readonly peeking = $derived.by(() =>
		this.onShow && this.peek?.at.id === this.onShow.id ? this.peek : undefined
	);

	/** Holds a folder's files opened together, and the text they made: the path in the top bar names them. */
	#together = $state.raw<{
		id: string;
		dir: string;
		type: FileType;
		name: string;
		text: string;
	}>();

	/** Holds the files opened together while the editor still holds what they made. */
	readonly #togetherOn = $derived.by(() => {
		const tg = this.#together;
		return tg && this.host.text() === tg.text ? tg : undefined;
	});

	/**
	 * Picks the folder whose modes the switch over the preview offers, and the one on: its table's mode,
	 * or what its files make together.
	 */
	readonly modesAt = $derived.by(
		():
			| { id: string; dir: string; mode?: FolderMode; type?: FileType }
			| undefined => {
			if (this.onShow) return this.onShow;
			const tg = this.#togetherOn;
			return (
				tg && {
					id: tg.id,
					dir: tg.dir,
					type: tg.type
				}
			);
		}
	);

	/** Lists what the folder on show can open together, by its files' types: its songs, its pictures. */
	readonly togetherTypes = $derived.by(() => {
		const at = this.modesAt;
		return at ? this.togetherTypesIn(at.id, at.dir) : [];
	});

	/** Tells where the preview is, for the address to name: a folder or the examples, how it shows. */
	readonly place = $derived.by((): FolderPlace | undefined => {
		const at = this.modesAt;
		if (!at || at.id === HOME_FOLDER) return undefined;
		const mode = at.mode ?? at.type?.together?.hints.view;
		if (at.id === EXAMPLES_FOLDER)
			return {
				examples: true,
				dir: at.dir,
				mode
			};
		return {
			folder: this.name(at.id),
			dir: at.dir,
			mode
		};
	});

	/** Holds the opened folder on show, where files and folders may be made; none on the home page or in the examples. */
	readonly changeable = $derived(
		this.onShow
			&& this.onShow.id !== HOME_FOLDER
			&& this.onShow.id !== EXAMPLES_FOLDER
			? this.onShow
			: undefined
	);

	/** Asks for a name and makes an empty file or folder of it in the folder on show. */
	async create(kind: 'file' | 'folder') {
		const at = this.changeable;
		if (!at) return;
		this.failure = undefined;
		try {
			await promptCreate(this.ws, at.id, at.dir, kind);
		} catch (e) {
			this.failure = changeFailed(e);
		}
	}

	/**
	 * Builds the commands on a row of what shows, on its menu, its keys and a click on its name: open
	 * and forget on the home page; open, and change files in a folder; open in the examples.
	 */
	readonly rowCommands = $derived.by((): RowCommands | undefined => {
		if (this.onShow?.id === HOME_FOLDER) return this.#homeCommands;
		const does = this.#does;
		return does && folderRowCommands(() => this.#shownRows, does);
	});

	/** Builds the commands on several rows picked at once: forget on the home page; duplicate and delete in a folder. */
	readonly pickedCommands = $derived.by((): PickedCommands | undefined => {
		if (this.onShow?.id === HOME_FOLDER) return this.#homePicked;
		const does = this.#does;
		return does && folderPickedCommands(() => this.#shownRows, does);
	});

	/** Holds what the rows of the folder on show (or the examples) do; none on the home page. */
	readonly #does = $derived.by((): FolderDoes | undefined => {
		const at = this.onShow;
		if (!at || at.id === HOME_FOLDER) return undefined;
		const { id, mode } = at;
		return {
			open: (path, beside) =>
				beside
					? inBackground(this.peekAt(id, path))
					: this.openListedFile(id, path),
			enter: (path) => this.show(id, path, mode),
			fileClick: () => this.fileClick,
			...(id !== EXAMPLES_FOLDER && {
				changes: {
					ws: this.ws,
					id,
					failed: (e: unknown) => (this.failure = changeFailed(e))
				}
			})
		};
	});

	/** Goes up a folder from the one on show, to the home page from an opened folder or the examples (Backspace). */
	up() {
		const at = this.onShow;
		if (!at || at.id === HOME_FOLDER) return;
		if (at.dir) this.show(at.id, folderOf(at.dir), at.mode);
		else this.showHome();
	}

	/**
	 * Lists where what shows sits, for the top bar: the folder on show, a file opened from a folder or
	 * an example, after the folders it's in, each of those a click from showing. The last is
	 * what shows; empty for anything not in a folder.
	 */
	readonly trail = $derived.by(
		(): { name: string; folder?: { id: string; dir: string } }[] => {
			const at = this.onShow;
			if (at) {
				const steps = this.#foldersTo(at.id, at.dir);
				return [...steps.slice(0, -1), { name: steps.at(-1)!.name }];
			}
			const tg = this.#togetherOn;
			if (tg) return [...this.#foldersTo(tg.id, tg.dir), { name: tg.name }];
			const cur = this.ws.current;
			if (cur?.path && this.listedOf(cur.id)) {
				const slash = cur.path.lastIndexOf('/');
				return [
					...this.#foldersTo(cur.id, slash < 0 ? '' : cur.path.slice(0, slash)),
					{ name: cur.path.slice(slash + 1) }
				];
			}
			const id = this.host.exampleId();
			const g =
				id && this.groups.find((x) => x.examples.some((e) => e.id === id));
			if (g)
				return [
					...this.#foldersTo(EXAMPLES_FOLDER, g.name),
					// As the examples' folder names it.
					{ name: g.examples.find((e) => e.id === id)?.name ?? id }
				];
			return [];
		}
	);

	readonly #examples: ReturnType<typeof examplesListing>;
	readonly ws: Workspace;
	readonly host: FoldersHost;
	readonly groups: ExampleGroup[];
	readonly all: Example[];

	/** Call it where effects may start: a component's script. */
	constructor(
		ws: Workspace,
		host: FoldersHost,
		groups: ExampleGroup[],
		all: Example[]
	) {
		this.ws = ws;
		this.host = host;
		this.groups = groups;
		this.all = all;
		this.#examples = examplesListing(groups);
		$effect(() => save(STORE.fileClick, this.fileClick));
		// Back from another program, the folder on show is listed again: a file it saved, moved or deleted.
		$effect(() => {
			const refresh = () => {
				const id = this.changeable?.id;
				if (id && document.visibilityState === 'visible')
					inBackground(this.ws.refresh(id));
			};
			addEventListener('focus', refresh);
			document.addEventListener('visibilitychange', refresh);
			return () => {
				removeEventListener('focus', refresh);
				document.removeEventListener('visibilitychange', refresh);
			};
		});
		// The table follows the folder: a file renamed, added or deleted, and sizes once read.
		$effect(() => {
			const at = this.onShow;
			// Not listed yet (a visit's folders still opening): the table stays as it is.
			if (!at || !this.listedOf(at.id)) return;
			const files = this.ws.openedOf(at.id)?.files;
			if (files && this.#detailsRead[at.id] !== files) {
				this.#detailsRead[at.id] = files;
				inBackground(
					readDetails(files).then((d) => {
						if (this.#detailsRead[at.id] === files) this.#details.set(at.id, d);
					})
				);
			}
			const rows = this.#rowsOf(at);
			const json = JSON.stringify(rows);
			// The home page's names change on their own: a folder reconnected, or found gone.
			const hints = this.#hintsText(at);
			if (json === this.#rowsShown && hints === this.#hintsShown) return;
			this.#rowsShown = json;
			this.#shownRows = rows;
			this.#hintsShown = hints;
			this.host.updateListing(rows, hints);
		});
	}

	/** Lets go of the folder on show: something else opens in its place. */
	leave() {
		this.#shown = undefined;
	}

	/**
	 * Keeps what the reader changed in the folder's table (a column sorted, a group picked) for this
	 * folder, in this browser, and returns its hints with them.
	 */
	keepEdits(edits: readonly HintEdit[]): string {
		const at = this.#shown;
		if (!at) return '';
		const key = hintsKey(at.id, at.dir);
		const base = this.#baseHints(at) as Record<string, Record<string, unknown>>;
		// An option the table is made with, taken away, is kept as null: else the table's comes back.
		const own = editHints(
			load(key) ?? '{}',
			edits.map((e) =>
				e.value === undefined && base[e.pattern]?.[e.option] !== undefined
					? { ...e, value: null }
					: e
			)
		);
		save(key, own);
		return (this.#hintsShown = this.#hintsText(at));
	}

	/** Lists what the folder `id` holds: an opened folder's files, or the examples; the home page holds no files of its own. */
	listedOf(id: string): Listed | undefined {
		if (id === HOME_FOLDER) return NO_FILES;
		if (id === EXAMPLES_FOLDER) return this.#examples;
		const o = this.ws.openedOf(id);
		return o?.files && { files: o.files, emptyDirs: o.emptyDirs };
	}

	/** Names the folder `id`: Home, the examples, or the folder the reader opened. */
	name(id: string) {
		if (id === HOME_FOLDER) return t('app.home');
		if (id === EXAMPLES_FOLDER) return t('folders.examples');
		return this.ws.openedOf(id)?.entry.name ?? '';
	}

	/** Shows `dir` in the folder `id` as a table to open its files from, in the reader's mode. */
	show(id: string, dir: string, picked = this.mode) {
		if (!this.listedOf(id)) return;
		// The home page is always big icons; the reader's pick is for folders.
		const mode = id === HOME_FOLDER ? 'large' : picked;
		if (id !== HOME_FOLDER) {
			this.mode = mode;
			save(STORE.folderMode, mode);
		}
		const at = {
			id,
			dir,
			mode
		};
		const rows = this.#rowsOf(at);
		this.#shownRows = rows;
		this.#rowsShown = JSON.stringify(rows);
		this.#hintsShown = this.#hintsText(at);
		this.host.showListing(
			rows,
			this.#hintsShown,
			baseName(dir) || this.name(id)
		);
		this.#shown = at;
	}

	/** Shows the home page: where the examples and everything the reader opened are a click away. */
	showHome() {
		this.show(HOME_FOLDER, '');
	}

	/** Shows a folder an address names, as it was shown; false where there's no such folder now. */
	async showPlace(p: FolderPlace): Promise<boolean> {
		const id = p.examples
			? EXAMPLES_FOLDER
			: // Of folders sharing the name, the first that can be listed.
				this.ws.opened.find(
					(o) =>
						o.entry.kind === 'folder'
						&& o.entry.name === p.folder
						&& this.listedOf(o.entry.id)
				)?.entry.id;
		if (!id || !this.listedOf(id)) return false;
		const type = this.togetherTypesIn(id, p.dir).find(
			(t) => t.together?.hints.view === p.mode
		);
		if (type) await this.openTogether(id, p.dir, type, false);
		else
			this.show(id, p.dir, isOneOf(FOLDER_MODES, p.mode) ? p.mode : this.mode);
		return true;
	}

	/** Asks for a folder to keep, and shows it. */
	async pickFolder() {
		const o = await this.ws.pickFolder();
		if (o) this.show(o.entry.id, '');
	}

	/** Opens a file of the folder on show: one on disk, or an example. */
	openListedFile(id: string, path: string) {
		if (id !== EXAMPLES_FOLDER)
			return inBackground(this.host.openDoc({ id, path }));
		const example = this.#examples.files.find((f) => f.path === path)?.id;
		if (example) inBackground(this.host.openExample(example));
	}

	/** Reads a file of the folder `id` with its hints and CSS, and shows it beside the table. */
	async peekAt(id: string, path: string) {
		const asked = ++this.#peekAsked;
		let read: PeekRead;
		if (id === EXAMPLES_FOLDER) {
			const e = this.all.find(
				(x) => x.id === this.#examples.files.find((f) => f.path === path)?.id
			);
			if (!e) return;
			read = { ...(await loadExample(e)), name: e.file ?? e.id };
		} else {
			const d = await this.ws.peek({ id, path });
			if (!d) return;
			read = {
				...d,
				value: d.file?.value,
				name: baseName(path)
			};
		}
		if (asked !== this.#peekAsked) return;
		this.peek = {
			at: { id, path },
			doc: this.host.peekDoc(read),
			// What it names (a video its own file, a picture beside it) from its folder.
			...(id !== EXAMPLES_FOLDER && {
				host: {
					localFile: (p: string) =>
						this.inShownFolder(
							{
								id,
								dir: folderOf(path),
								mode: this.mode
							},
							p
						)
				}
			}),
			open: () => this.openListedFile(id, path)
		};
	}

	/** Closes what shows beside the table, and anything still being read to show there. */
	closePeek() {
		this.#peekAsked++;
		this.peek = undefined;
	}

	/** Lists what `dir` of the folder `id` can open together; nothing for the home page or the examples. */
	togetherTypesIn(id: string, dir: string): FileType[] {
		if (id === HOME_FOLDER || id === EXAMPLES_FOLDER) return [];
		const files = this.ws.openedOf(id)?.files ?? [];
		return togetherIn(files, dir).map((g) => g.type);
	}

	/**
	 * Opens a folder's files of a type as one document (a playlist, a gallery): in place of the folder's
	 * table, or beside it.
	 */
	async openTogether(id: string, dir: string, type: FileType, beside: boolean) {
		const asked = beside ? ++this.#peekAsked : undefined;
		const { read, unreadable } = await this.ws.togetherIn(id, dir, type);
		if (asked !== undefined && asked !== this.#peekAsked) return;
		const folder = baseName(dir) || this.name(id);
		const name = type.together?.name?.() ?? folder;
		if (!beside) {
			this.host.showFiles(read, unreadable, folder);
			this.#together = {
				id,
				dir,
				type,
				name,
				text: this.host.text()
			};
			return;
		}
		const c = combineFiles(
			read.map((f) => ({ name: f.name, text: f.decoded.text }))
		);
		if (!c.text) return;
		this.peek = {
			at: { id, path: dir },
			doc: this.host.peekDoc({
				text: c.text,
				hints: c.hints,
				name: folder
			}),
			host: {
				localFile: (p) => Promise.resolve(read.find((f) => f.name === p)?.file)
			},
			open: () => inBackground(this.openTogether(id, dir, type, false))
		};
	}

	/** Finds a file a folder's table names by its path from the folder on show: a picture for its tile. */
	async inShownFolder(
		at: ShownFolder,
		path: string
	): Promise<Blob | undefined> {
		const full = joinPath(at.dir, path.replace(/^\.\//, ''));
		const f = this.ws.openedOf(at.id)?.files?.find((x) => x.path === full);
		return f?.handle.getFile();
	}

	/** Writes the home page's hints, which name each of its tiles; undefined for a folder, whose hints stay the reader's. */
	/** Builds the hints a folder's table is made with: the home page names its tiles, a folder shows in its mode. */
	#baseHints = ({ id, mode }: ShownFolder): Hints =>
		id === HOME_FOLDER ? homeHints(this.ws.opened) : fileTableHints(mode);

	/** Writes the hints a folder's table shows with: what it's made with, the reader's own kept over them. */
	#hintsText = (at: ShownFolder) =>
		layered(this.#baseHints(at), load(hintsKey(at.id, at.dir)));

	/** Lists the rows the table shows: the home page's tiles, or the folder's files in its mode. */
	#rowsOf = ({ id, dir, mode }: ShownFolder): FileRow[] =>
		id === HOME_FOLDER
			? homeRows(this.ws.opened, supported())
			: folderRows(
					mode,
					this.listedOf(id) ?? NO_FILES,
					this.#details.get(id),
					dir
				);

	/** Opens what a home page tile is keyed by: the examples, a picker, an opened folder, or a file opened by itself. */
	async #openFromHome(key: string) {
		// The pickers first, before anything waits: the browser opens them only from the click.
		if (key === HOME_TILES.openFiles) return this.host.pickFiles();
		if (key === HOME_TILES.openFolder) return this.pickFolder();
		if (key === HOME_TILES.examples) return this.show(EXAMPLES_FOLDER, '');
		const o = this.ws.openedOf(key);
		if (!o) return;
		const { id, kind } = o.entry;
		// Kept from a last visit: the browser asks again before the page may read it.
		if (o.access !== 'granted' || o.failed) {
			const view = await this.ws.reconnect(id);
			const why = view && whyClosed(view);
			if (why) {
				this.failure = why;
				return;
			}
		}
		if (kind === 'folder') this.show(id, '');
		else await this.host.openDoc({ id });
	}

	/** Builds a home page tile's commands: open it (Enter, a click), forget what the reader opened, which stays on disk (Delete). */
	#homeCommands: RowCommands = (rowPath) => {
		const key = rowAt(this.#shownRows, rowPath)?.key;
		if (key === undefined) return [];
		// From the click or key itself: the pickers open only from one.
		const open: RowCommand = {
			label: t('folders.open'),
			key: 'Enter',
			run: () => inBackground(this.#openFromHome(key))
		};
		const o = this.ws.openedOf(key);
		if (!o) return [open];
		return [
			open,
			{
				label: t('folders.forget', { name: o.entry.name }),
				key: 'Delete',
				run: () => this.#forget([o])
			}
		];
	};

	/** Builds the commands on home page tiles picked at once: forget the folders and files among them (Delete). */
	#homePicked: PickedCommands = (paths) => {
		const opened = paths
			.map((p) => this.ws.openedOf(rowAt(this.#shownRows, p)?.key))
			.filter((o): o is Opened => !!o);
		if (!opened.length) return [];
		return [
			{
				label: t('folders.forgetPicked'),
				key: 'Delete',
				run: () => this.#forget(opened)
			}
		];
	};

	/** Forgets folders and files the reader opened, and what was kept for their tables; they stay on disk. */
	#forget(opened: readonly Opened[]) {
		inBackground(
			(async () => {
				for (const o of opened) {
					removeStarting(hintsKey(o.entry.id, ''));
					await this.ws.forget(o.entry.id);
				}
			})()
		);
	}

	/** Lists the folder `dir` of `id` and those above it, the opened folder first, each one to show. */
	#foldersTo = (id: string, dir: string) => {
		const parts = dir ? dir.split('/') : [];
		const home = {
			name: this.name(HOME_FOLDER),
			folder: { id: HOME_FOLDER, dir: '' }
		};
		return [
			...(id === HOME_FOLDER ? [] : [home]),
			{ name: this.name(id), folder: { id, dir: '' } },
			...parts.map((p, i) => ({
				name: p,
				folder: { id, dir: parts.slice(0, i + 1).join('/') }
			}))
		];
	};
}
