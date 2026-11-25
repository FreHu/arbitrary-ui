// Shows folders in the preview as tables of their files: the home page, the examples, a folder the
// reader opened; a file clicked shown beside the table, files of a type opened together, and the
// path above it all. A folder's table is its rows, never text in the editor; what the reader
// changes in it is kept per folder in this browser. What each kind of folder does is its kind's
// (folder-kinds.ts, home.ts); this holds what shows.
import { untrack } from 'svelte';
import { setOwn } from '@arbitrary-ui/core/infer/record';
import { SvelteMap } from 'svelte/reactivity';
import type { Example, ExampleGroup } from '@arbitrary-ui/examples';
import { formatCount } from '@arbitrary-ui/core/i18n/intl';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { isOneOf, isPlainObject } from '@arbitrary-ui/core/infer/guards';
import type { Hints } from '@arbitrary-ui/core/infer/hints';
import { editHints, type HintEdit } from '@arbitrary-ui/core/infer/hints-edit';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import { folderOf } from '@arbitrary-ui/core/input/folder-path';
import {
	load,
	oneOf,
	removeStarting,
	save
} from '@arbitrary-ui/core/input/storage';
import {
	fileColumns,
	togetherIn,
	type FileType
} from '@arbitrary-ui/core/plugins';
import type {
	GroupCommands,
	PickedCommands,
	RowCommands
} from '@arbitrary-ui/viewer/render/row-commands';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import type { ViewerDoc, ViewerHost } from '@arbitrary-ui/viewer/types';
import type { FolderFile as DiskFile } from '#web/workspace/folder.ts';
import {
	FOLDER_MODES,
	isFolderRow,
	readColumns,
	readDetails,
	readOnShow,
	type FileDetails,
	type FileRow,
	type FolderMode,
	type Listed
} from '#web/workspace/listing.ts';
import {
	treeOf,
	type Opened,
	type Workspace
} from '#web/workspace/workspace.svelte.ts';
import type { FolderPlace } from './address.ts';
import { changeFailed, promptCreate } from './file-actions';
import {
	examplesKind,
	openedKind,
	type ExamplesKind,
	type FolderKind,
	type FoldersHost,
	type KindHost
} from './folder-kinds';
import { EXAMPLES_FOLDER, HOME_FOLDER, type ShownFolder } from './folder-view';
import { homeKind } from './home';

/** Counts the subfolders that couldn't be listed named in the notice; it counts the rest. */
const UNLISTED_NAMED = 3;

/**
 * Says which subfolders couldn't be listed: a few by name and how many more, as a folder deleted
 * while it was being listed can leave hundreds.
 */
export function unlistedNotice(
	names: readonly string[],
	locale: string | undefined
): string {
	const more = Math.max(0, names.length - UNLISTED_NAMED);
	return t('folders.unlisted', {
		names: names.slice(0, UNLISTED_NAMED).join(', '),
		count: more,
		n: formatCount(more, locale)
	});
}

const STORE = {
	fileClick: 'arbitrary-ui:file-click',
	folderMode: 'arbitrary-ui:folder-mode',
	/** Starts the keys of the reader's hints for each folder, see hintsKey. */
	folderHints: 'arbitrary-ui:folder-hints:'
};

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
				else setOwn(merged, o, v);
			setOwn(out, key, merged);
		}
	return JSON.stringify(out, null, 2);
}

/** Lists the files `dir` of `o` holds itself, as listed now. */
const levelFiles = (o: Opened, dir: string) =>
	(o.files ?? []).filter((f) => folderOf(f.path) === dir);

/** Tells whether two lists hold the same files as listed, in the same order: a folder not listed again since. */
const sameFiles = (a: readonly DiskFile[], b: readonly DiskFile[]) =>
	a.length === b.length && a.every((f, i) => f === b[i]);

export class Folders implements KindHost {
	/** Holds the folder the preview shows as a table of its files, until something else opens (leave). */
	#shown = $state<ShownFolder>();
	readonly onShow = $derived(this.#shown);
	/** Marks that the settings page shows over the home page, until anything else is shown. */
	#settings = $state(false);
	readonly settingsOpen = $derived(this.#settings);

	/** Shows the settings page, reached from the home page: Back or the path's Home leaves it. */
	showSettings() {
		if (this.#shown?.id !== HOME_FOLDER) this.showHome();
		this.#settings = true;
	}

	/**
	 * Holds what was read of the files shown (sizes and dates, their kind's own columns), by folder id,
	 * then by the file as listed: a file listed again (after a change on disk) is read again.
	 */
	#details = new SvelteMap<string, Map<DiskFile, Record<string, unknown>>>();

	/** Holds the files whose sizes and dates are being read or were; not state. */
	#detailsAsked = new WeakSet<DiskFile>();
	/** Holds the files whose kind's own columns are being read or were; not state. */
	#columnsAsked = new WeakSet<DiskFile>();
	/**
	 * Holds what `.gitignore` leaves out of each folder read for its Ignored column, by folder id and
	 * path: the folder's files as they were listed then, and the paths left out.
	 */
	#ignored = new SvelteMap<
		string,
		{ files: readonly DiskFile[]; paths: ReadonlySet<string> }
	>();

	/** Holds the folders being read for their Ignored column, with their files as listed then; not state. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- never shown: what is under way, not state
	#ignoredAsked = new Map<string, readonly DiskFile[]>();
	/** Counts what was asked to show, so a folder listed after another click shows nothing; not state. */
	#showAsked = 0;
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

	/** Holds the kind of the folder on show: what it is called, holds and does. */
	readonly #kind = $derived(this.onShow && this.kindOf(this.onShow.id));

	/**
	 * Lists what to note over the opened folder's table: subfolders the system refused, and a tree
	 * still being listed.
	 */
	readonly notices = $derived.by((): string[] => {
		const at = this.onShow;
		const o = this.#kind?.onDisk && this.ws.openedOf(this.#kind.id);
		if (!at || !o || !o.files) return [];
		const out: string[] = [];
		if (o.unlisted?.length)
			out.push(
				unlistedNotice(
					o.unlisted.map((u) => u.name),
					this.host.numberLocale()
				)
			);
		const tree = at.mode === 'tree' && treeOf(o, at.dir)?.tree;
		if (tree && !tree.done)
			out.push(
				t('folders.walking', {
					count: tree.seen,
					n: formatCount(tree.seen, this.host.numberLocale())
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
		return (
			at
			&& this.kindOf(at.id).place(
				at.dir,
				at.mode ?? at.type?.together?.hints.view
			)
		);
	});

	/** Holds the opened folder on show, where files and folders may be made; none on the home page or in the examples. */
	readonly changeable = $derived(this.#kind?.onDisk ? this.onShow : undefined);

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

	/** Builds the commands on a row of what shows, on its menu, its keys and a click on its name: the kind's. */
	readonly rowCommands = $derived.by((): RowCommands | undefined => {
		const at = this.onShow;
		return at && this.#kind?.commands(() => this.#shownRows, at);
	});

	/** Builds the commands on several rows picked at once: the kind's. */
	readonly pickedCommands = $derived.by((): PickedCommands | undefined => {
		const at = this.onShow;
		return at && this.#kind?.picked?.(() => this.#shownRows, at);
	});

	/** Builds the commands on a folder that shows as a group line of the tree: the kind's. */
	readonly groupCommands = $derived.by((): GroupCommands | undefined => {
		const at = this.onShow;
		return at && this.#kind?.groups?.(at);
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
			if (this.#settings)
				return [
					...this.#foldersTo(HOME_FOLDER, ''),
					{ name: t('settings.title') }
				];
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
			const example = this.#examples.whereIs(this.host.exampleId());
			return example
				? [
						...this.#foldersTo(EXAMPLES_FOLDER, example.dir),
						{ name: example.name }
					]
				: [];
		}
	);

	readonly ws: Workspace;
	readonly host: FoldersHost;
	readonly #home: FolderKind;
	readonly #examples: ExamplesKind;

	/** Call it where effects may start: a component's script. */
	constructor(
		ws: Workspace,
		host: FoldersHost,
		groups: ExampleGroup[],
		all: Example[]
	) {
		this.ws = ws;
		this.host = host;
		this.#home = homeKind(this);
		this.#examples = examplesKind(this, groups, all);
		$effect(() => save(STORE.fileClick, this.fileClick));
		// Back from another program, the folder on show is listed again: a file it saved, moved or deleted.
		$effect(() => {
			const refresh = () => {
				const at = this.changeable;
				if (at && document.visibilityState === 'visible')
					inBackground(
						this.ws.refresh(at.id, { dir: at.dir, tree: at.mode === 'tree' })
					);
			};
			addEventListener('focus', refresh);
			document.addEventListener('visibilitychange', refresh);
			return () => {
				removeEventListener('focus', refresh);
				document.removeEventListener('visibilitychange', refresh);
			};
		});
		// The table follows the folder: a file renamed, added or deleted, a tree as it's listed, and
		// sizes once read.
		$effect(() => {
			const at = this.onShow;
			const kind = this.#kind;
			// Not listed yet (a visit's folders still opening): the table stays as it is.
			if (!at || !kind?.listed()) return;
			if (kind.onDisk) {
				if (!this.ws.levelListed(at.id, at.dir)) {
					untrack(() => inBackground(this.ws.ensureLevel(at.id, at.dir)));
					return;
				}
				if (at.mode === 'tree')
					untrack(() => inBackground(this.ws.ensureTree(at.id, at.dir)));
			}
			const rows = kind.rows(at.dir, at.mode);
			if (kind.onDisk)
				untrack(() => {
					this.#readFiles(at.id, rows, this.#detailsAsked, readDetails);
					this.#readShownColumns(kind, at, rows);
				});
			const json = JSON.stringify(rows);
			// The home page's names change on their own: a folder reconnected, or found gone.
			const hints = this.#hintsText(kind, at);
			if (json === this.#rowsShown && hints === this.#hintsShown) return;
			this.#rowsShown = json;
			this.#shownRows = rows;
			this.#hintsShown = hints;
			this.host.updateListing(rows, hints);
		});
	}

	/** Finds the kind of the folder `id`: the home page, the examples, or a folder the reader opened. */
	kindOf(id: string): FolderKind {
		if (id === HOME_FOLDER) return this.#home;
		if (id === EXAMPLES_FOLDER) return this.#examples;
		return openedKind(this, id);
	}

	/** Lets go of the folder on show: something else opens in its place. */
	leave() {
		this.#shown = undefined;
		this.#settings = false;
	}

	/**
	 * Keeps what the reader changed in the folder's table (a column sorted, a group picked) for this
	 * folder, in this browser, and returns its hints with them.
	 */
	keepEdits(edits: readonly HintEdit[]): string {
		const at = this.#shown;
		const kind = this.#kind;
		if (!at || !kind) return '';
		const key = hintsKey(at.id, at.dir);
		const base = kind.baseHints(at.mode) as Record<
			string,
			Record<string, unknown>
		>;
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
		// A column read only once shown, shown now, is read.
		if (kind.onDisk) this.#readShownColumns(kind, at, this.#shownRows);
		return (this.#hintsShown = this.#hintsText(kind, at));
	}

	/** Lists what the folder `id` holds: an opened folder's files, or the examples; the home page holds no files of its own. */
	listedOf(id: string): Listed | undefined {
		return this.kindOf(id).listed();
	}

	/** Names the folder `id`: Home, the examples, or the folder the reader opened. */
	name(id: string) {
		return this.kindOf(id).name();
	}

	/**
	 * Holds what was read of the opened folder `id`'s files and folders, by path: sizes and dates,
	 * their kind's own columns, whether `.gitignore` leaves them out.
	 */
	details(id: string): FileDetails {
		const o = this.ws.openedOf(id);
		const known = this.#details.get(id);
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local value built whole, not state
		const out: FileDetails = new Map();
		const add = (path: string, d: Record<string, unknown>) =>
			out.set(path, { ...out.get(path), ...d });
		if (known)
			for (const f of o?.files ?? []) {
				const d = known.get(f);
				if (d) add(f.path, d);
			}
		for (const [key, read] of this.#ignored) {
			const [of, dir] = key.split('\n');
			if (of !== id || !o || !sameFiles(read.files, levelFiles(o, dir)))
				continue;
			for (const f of read.files)
				add(f.path, { ignored: read.paths.has(f.path) });
			for (const d of o.dirs ?? [])
				if (folderOf(d) === dir) add(d, { ignored: read.paths.has(d) });
		}
		return out;
	}

	/**
	 * Reads with `read` what the files among `rows` of the folder `id` haven't had read yet (`asked`
	 * holds those that have), and keeps it with what was read of them before.
	 */
	#readFiles(
		id: string,
		rows: readonly FileRow[],
		asked: WeakSet<DiskFile>,
		read: (files: readonly DiskFile[]) => Promise<FileDetails>
	) {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local value built whole, not state
		const keys = new Set(rows.flatMap((r) => (isFolderRow(r) ? [] : [r.key])));
		const files = (this.ws.openedOf(id)?.files ?? []).filter(
			(f) => keys.has(f.path) && !asked.has(f)
		);
		if (!files.length) return;
		for (const f of files) asked.add(f);
		inBackground(
			read(files).then((d) => {
				// Files listed again since let go of what was read of them.
				// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local value built whole, not state
				const listed = new Set(this.ws.openedOf(id)?.files);
				// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local value built whole, not state
				const next = new Map(
					[...(this.#details.get(id) ?? [])].filter(([f]) => listed.has(f))
				);
				for (const f of files) {
					const got = d.get(f.path);
					if (got && listed.has(f)) next.set(f, { ...next.get(f), ...got });
				}
				this.#details.set(id, next);
			})
		);
	}

	/** Lists the columns read only once shown (readOnShow) that the table at `at` shows. */
	#shownOnRead(kind: FolderKind, at: ShownFolder): Set<string> {
		let hints: Record<string, { hidden?: unknown } | undefined> = {};
		try {
			hints = JSON.parse(this.#hintsText(kind, at));
		} catch {
			// The kind's own hints are JSON; a broken keep of the reader's falls back to them.
		}
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local value built whole, not state
		return new Set(readOnShow().filter((k) => hints[k]?.hidden !== true));
	}

	/**
	 * Reads what the columns shown only once asked for need, for the rows on show: whether the
	 * folder's `.gitignore` leaves each out (the tree shows none it does), each file kind's own.
	 */
	#readShownColumns(
		kind: FolderKind,
		at: ShownFolder,
		rows: readonly FileRow[]
	) {
		const shown = this.#shownOnRead(kind, at);
		if (shown.has('ignored') && at.mode !== 'tree')
			this.#readIgnored(at.id, at.dir);
		if (fileColumns().some((c) => shown.has(c.key)))
			this.#readFiles(at.id, rows, this.#columnsAsked, readColumns);
	}

	/** Reads what `.gitignore` leaves out of `dir` of the folder `id`, unless read for it as listed now. */
	#readIgnored(id: string, dir: string) {
		const o = this.ws.openedOf(id);
		if (!o?.files) return;
		const key = `${id}\n${dir}`;
		const files = levelFiles(o, dir);
		const known = this.#ignored.get(key)?.files;
		const asked = this.#ignoredAsked.get(key);
		if (
			(known && sameFiles(known, files))
			|| (asked && sameFiles(asked, files))
		)
			return;
		this.#ignoredAsked.set(key, files);
		inBackground(
			this.ws.ignoredIn(id, dir).then((paths) => {
				if (this.#ignoredAsked.get(key) !== files) return;
				this.#ignoredAsked.delete(key);
				if (paths) this.#ignored.set(key, { files, paths });
			})
		);
	}

	/** Says, over the table, why something the reader asked for failed. */
	fail(message: string) {
		this.failure = message;
	}

	/** Shows `dir` in the folder `id` as a table to open its files from, in the reader's mode or its kind's own. */
	show(id: string, dir: string, picked = this.mode) {
		const kind = this.kindOf(id);
		if (!kind.listed()) return;
		this.#settings = false;
		const asked = ++this.#showAsked;
		// A subfolder not listed yet shows once it is, the table on show staying until then.
		if (kind.onDisk && !this.ws.levelListed(id, dir)) {
			inBackground(
				this.ws.ensureLevel(id, dir).then(() => {
					if (asked === this.#showAsked && this.ws.levelListed(id, dir))
						this.show(id, dir, picked);
				})
			);
			return;
		}
		const mode = kind.fixedMode ?? picked;
		if (!kind.fixedMode) {
			this.mode = mode;
			save(STORE.folderMode, mode);
		}
		const at = {
			id,
			dir,
			mode
		};
		const rows = kind.rows(dir, mode);
		this.#shownRows = rows;
		this.#rowsShown = JSON.stringify(rows);
		this.#hintsShown = this.#hintsText(kind, at);
		this.host.showListing(rows, this.#hintsShown, baseName(dir) || kind.name());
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

	/** Reads a file of the folder `id` with its hints and CSS, and shows it beside the table. */
	async peekAt(id: string, path: string) {
		const asked = ++this.#peekAsked;
		const kind = this.kindOf(id);
		const read = await kind.read(path);
		if (!read || asked !== this.#peekAsked) return;
		const localFile = kind.localFile?.bind(kind);
		this.peek = {
			at: { id, path },
			doc: this.host.peekDoc(read),
			// What it names (a video its own file, a picture beside it) from its folder.
			...(localFile && {
				host: { localFile: (p: string) => localFile(folderOf(path), p) }
			}),
			open: () => kind.open(path)
		};
	}

	/** Closes what shows beside the table, and anything still being read to show there. */
	closePeek() {
		this.#peekAsked++;
		this.peek = undefined;
	}

	/** Lists what `dir` of the folder `id` can open together; only an opened folder's files do. */
	togetherTypesIn(id: string, dir: string): FileType[] {
		if (!this.kindOf(id).onDisk) return [];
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
		return this.kindOf(at.id).localFile?.(at.dir, path);
	}

	/** Forgets folders and files the reader opened, and what was kept for their tables; they stay on disk. */
	forget(opened: readonly Opened[]) {
		inBackground(
			(async () => {
				for (const o of opened) {
					removeStarting(hintsKey(o.entry.id, ''));
					await this.ws.forget(o.entry.id);
				}
			})()
		);
	}

	/** Writes the hints a folder's table shows with: what its kind makes it with, the reader's own kept over them. */
	#hintsText = (kind: FolderKind, at: ShownFolder) =>
		layered(kind.baseHints(at.mode), load(hintsKey(at.id, at.dir)));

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
