// Holds what the Files pane shows: the home page, the examples, a folder the reader opened, as a
// table of their files; files of a type opened together; and the path above. A file clicked there
// opens as the document, in the preview, while the folder stays where it is. A folder's table is
// its rows, never text in the editor; what the reader changes in it is kept per folder in this
// browser. What each kind of folder does is its kind's (folder-kinds.ts, home.ts).
import { dataFilesAmong } from '@arbitrary-ui/core/input/sidecar';
import { untrack } from 'svelte';
import { own, setOwn } from '@arbitrary-ui/core/infer/record';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { SvelteMap } from 'svelte/reactivity';
import type { ExampleGroup } from '@arbitrary-ui/examples';
import { formatCount } from '@arbitrary-ui/core/i18n/intl';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { isOneOf, isPlainObject } from '@arbitrary-ui/core/infer/guards';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { editAui, type AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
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
} from '@arbitrary-ui/viewer/render/table/row-commands';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import type { FolderFile as DiskFile } from '#web/workspace/folder.ts';
import {
	FOLDER_MODES,
	isFolderRow,
	listsAllBelow,
	DETAILS,
	KIND_COLUMNS,
	readOnShow,
	withRead,
	type DetailsReader,
	type FileDetails,
	type FileRow,
	type FolderMode,
	type Listed
} from '#web/workspace/listing.ts';
import {
	treeOf,
	type Current,
	type Opened,
	type Workspace
} from '#web/workspace/workspace.svelte.ts';
import type { FolderPlace } from './address.ts';
import { askCreate } from './file-actions';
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
	folderMode: 'arbitrary-ui:folder-mode',
	/** Starts the keys of the reader's options for each folder, see auiKey. */
	folderOptions: 'arbitrary-ui:folder-aui:'
};

/** Names where the reader's changes to a folder's table are kept: per opened folder and subfolder. */
const auiKey = (id: string, dir: string) =>
	`${STORE.folderOptions}${KEPT_AS[id] ?? id}:${dir}`;

/** Names the home page and the examples in a storage key, in place of their ids' control character. */
const KEPT_AS: Record<string, string> = {
	[HOME_FOLDER]: 'home',
	[EXAMPLES_FOLDER]: 'examples'
};

/**
 * Lays the reader's options for a folder (`own`, as kept) over the ones its table is made with: an
 * option of theirs wins, and one they set to null takes the table's away.
 */
function layered(base: AuiOptions, own: string | null): string {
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
	return stringify(out, 2);
}

/** Names files read in the folder `id`, as the browser remembers them. */
const filesIn = (id: string, read: readonly { path?: string }[]) =>
	read.map(({ path }) => ({ id, path }));

/** Lists the files `dir` of `o` holds itself, as listed now. */
const levelFiles = (o: Opened, dir: string) =>
	(o.files ?? []).filter((f) => folderOf(f.path) === dir);

/** Tells whether two lists hold the same files as listed, in the same order: a folder not listed again since. */
const sameFiles = (a: readonly DiskFile[], b: readonly DiskFile[]) =>
	a.length === b.length && a.every((f, i) => f === b[i]);

/**
 * Describes a step of a path in the top bar: a folder to show, or (no `folder`) what shows. `here`
 * marks the folder Files shows, on the open document's path; `home`, the home page, drawn as an icon.
 */
export type TrailStep = {
	name: string;
	folder?: { id: string; dir: string };
	here?: true;
	home?: true;
};

export class Folders implements KindHost {
	/** Holds the folder the Files pane shows as a table of its files; a document opening leaves it there. */
	#shown = $state<ShownFolder>();
	readonly onShow = $derived(this.#shown);
	/** Holds what the Files pane shows of the folder on show: its rows, the options its table is made with, its name. */
	listing = $state.raw<{ rows: FileRow[]; auiOptions: string; name: string }>();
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
	 * then by path. A file listed again is read again, and shows what is known of it until then: a folder
	 * listed again with nothing changed on disk changes nothing on screen.
	 */
	#details = new SvelteMap<string, Map<string, Record<string, unknown>>>();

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
	/** Says a folder was asked to show, though it may still be listing (`onShow` then unset). */
	get asked() {
		return this.#showAsked > 0;
	}
	/** Names the folder asked to show while it is still being listed. */
	awaited = $state<string>();
	/** Says the folder last asked for was no click: an address names it, or the open file is in it. */
	#unclicked = $state(false);
	/** Says a folder nobody clicked is still being listed. */
	get arriving() {
		return this.#unclicked && this.awaited !== undefined;
	}
	/** Holds why opening or changing something in a folder failed, for the banner over its table. */
	failure = $state<string>();

	/** Holds how folders show, the reader's last pick: one level at a time, or as a tree. */
	mode = $state<FolderMode>(
		oneOf(load(STORE.folderMode), FOLDER_MODES, 'tree')
	);

	/** Holds the rows the table shows: a row the table names by its place is found here; not state. */
	#shownRows: FileRow[] = [];
	/** Remembers the rows last shown, as JSON, to tell when a relist changed them; not state. */
	#rowsShown: string | undefined;
	/** Remembers the options last shown, to tell when the home page's names changed; not state. */
	#auiShown: string | undefined;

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
		const tree = listsAllBelow(at.mode) && treeOf(o, at.dir)?.tree;
		if (tree && !tree.done)
			out.push(
				t('folders.walking', {
					count: tree.seen,
					n: formatCount(tree.seen, this.host.numberLocale())
				})
			);
		return out;
	});

	/** Holds a folder's files opened together, and the text they made: the path in the top bar names them. */
	#together = $state.raw<{
		id: string;
		dir: string;
		type: FileType;
		name: string;
		text: string;
	}>();

	/** Holds the files opened together while the editor still holds what they made: the document is theirs. */
	readonly togetherOn = $derived.by(() => {
		const tg = this.#together;
		return tg && this.host.text() === tg.text ? tg : undefined;
	});

	/** Lists what the folder on show can open together, by its files' types: its songs, its images. */
	readonly togetherTypes = $derived.by(() => {
		const at = this.onShow;
		return at ? this.togetherTypesIn(at.id, at.dir) : [];
	});

	/**
	 * Tells where Files is, for the address to name: a folder or the examples and how it shows, or
	 * what its files make together while that is the document.
	 */
	readonly place = $derived.by((): FolderPlace | undefined => {
		const tg = this.togetherOn;
		const at = this.onShow ?? tg;
		if (!at) return undefined;
		const view =
			tg && tg.id === at.id && tg.dir === at.dir
				? tg.type.together?.rootOptions.view
				: undefined;
		return this.kindOf(at.id).place(at.dir, view ?? this.onShow?.mode);
	});

	/** Holds the opened folder on show, where files and folders may be made; none on the home page or in the examples. */
	readonly changeable = $derived(this.#kind?.onDisk ? this.onShow : undefined);

	/** Asks for a name and makes an empty file or folder of it in the folder on show. */
	async create(kind: 'file' | 'folder') {
		const at = this.changeable;
		if (!at) return;
		this.failure = undefined;
		await askCreate(this.ws, at.id, at.dir, kind);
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

	/**
	 * Names the folder left by going from `before` up to `now` (Backspace, the path above), as its row
	 * or tile in `now` reads: the one under `now` on the way down to `before`. Undefined for any other move.
	 */
	nameLeftGoingUp(
		before: ShownFolder | undefined,
		now: ShownFolder
	): string | undefined {
		if (!before || before.id === HOME_FOLDER) return undefined;
		if (now.id === HOME_FOLDER) return this.name(before.id);
		if (now.id !== before.id || before.dir === now.dir) return undefined;
		if (now.dir && !before.dir.startsWith(`${now.dir}/`)) return undefined;
		return before.dir.slice(now.dir ? now.dir.length + 1 : 0).split('/')[0];
	}

	/** Goes up a folder from the one on show, to the home page from an opened folder or the examples (Backspace). */
	up() {
		const at = this.onShow;
		if (!at || at.id === HOME_FOLDER) return;
		if (at.dir) this.show(at.id, folderOf(at.dir), at.mode);
		else this.showHome();
	}

	/**
	 * Lists where Files is, for the top bar: the folder on show after the folders it's in, each of
	 * those a click from showing; the settings page over the home page. The last is what shows.
	 */
	readonly trail = $derived.by((): TrailStep[] => {
		if (this.#settings)
			return [
				...this.#foldersTo(HOME_FOLDER, ''),
				{ name: t('common.settings') }
			];
		const at = this.onShow;
		if (!at) return [];
		const steps = this.#foldersTo(at.id, at.dir);
		const { name, home } = steps.at(-1)!;
		return [...steps.slice(0, -1), { name, ...(home && { home }) }];
	});

	/**
	 * Lists where the open document sits, for the top bar while the preview shows it: a file opened
	 * from a folder or an example, files opened together, after the folders it's in, each of those a
	 * click from showing in Files. Empty for a document from no folder.
	 */
	readonly docTrail = $derived.by((): TrailStep[] => {
		const at = this.onShow;
		return this.#documentSteps().map((s) =>
			at && s.folder?.id === at.id && s.folder.dir === at.dir
				? { ...s, here: true }
				: s
		);
	});

	/**
	 * Says whether the folder Files shows is a step of the open document's path: the top bar marks it,
	 * and Files carries no path of its own.
	 */
	readonly onDocTrail = $derived(this.docTrail.some((s) => s.here));

	/**
	 * Names the open document's row in the folder on show, by its key (the path from the folder's
	 * root), so the listing marks it; none when the document isn't in that folder.
	 */
	readonly openKey = $derived.by((): string | undefined => {
		const on = this.onShow;
		if (!on) return undefined;
		const cur = this.ws.current;
		if (cur?.path && cur.id === on.id) return cur.path;
		if (on.id !== EXAMPLES_FOLDER) return undefined;
		const example = this.#examples.whereIs(this.host.exampleId());
		return example && `${example.dir}/${example.name}`;
	});

	/** Lists the open document's path, unmarked (docTrail). */
	#documentSteps(): TrailStep[] {
		const tg = this.togetherOn;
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

	readonly ws: Workspace;
	readonly host: FoldersHost;
	readonly #home: FolderKind;
	readonly #examples: ExamplesKind;

	/** Call it where effects may start: a component's script. */
	constructor(ws: Workspace, host: FoldersHost, groups: ExampleGroup[]) {
		this.ws = ws;
		this.host = host;
		this.#home = homeKind(this);
		this.#examples = examplesKind(this, groups);
		// Back from another program, the folder on show is listed again: a file it saved, moved or deleted.
		$effect(() => {
			const refresh = () => {
				const at = this.changeable;
				if (at && document.visibilityState === 'visible')
					inBackground(
						this.ws.refresh(at.id, {
							dir: at.dir,
							tree: listsAllBelow(at.mode)
						})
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
				if (listsAllBelow(at.mode))
					untrack(() => inBackground(this.ws.ensureTree(at.id, at.dir)));
			}
			const rows = kind.rows(at.dir, at.mode);
			if (kind.onDisk)
				untrack(() => {
					this.#readFiles(at.id, rows, this.#detailsAsked, DETAILS);
					this.#readShownColumns(kind, at, rows);
				});
			const json = stringify(rows);
			// The home page's names change on their own: a folder reconnected, or found gone.
			const auiOptions = this.#auiText(kind, at);
			if (json === this.#rowsShown && auiOptions === this.#auiShown) return;
			this.#rowsShown = json;
			this.#shownRows = rows;
			this.#auiShown = auiOptions;
			this.listing = {
				rows,
				auiOptions,
				name: untrack(() => this.listing?.name) ?? ''
			};
		});
	}

	/** Finds the kind of the folder `id`: the home page, the examples, or a folder the reader opened. */
	kindOf(id: string): FolderKind {
		if (id === HOME_FOLDER) return this.#home;
		if (id === EXAMPLES_FOLDER) return this.#examples;
		return openedKind(this, id);
	}

	/**
	 * Keeps what the reader changed in the folder's table (a column sorted, a group picked) for this
	 * folder, in this browser, and shows its table with them.
	 */
	keepEdits(edits: readonly AuiEdit[]) {
		const at = this.#shown;
		const kind = this.#kind;
		if (!at || !kind || !this.listing) return;
		const key = auiKey(at.id, at.dir);
		const base = kind.baseOptions(at.mode) as Record<
			string,
			Record<string, unknown>
		>;
		// An option the table is made with, taken away, is kept as null: else the table's comes back.
		const own = editAui(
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
		this.#auiShown = this.#auiText(kind, at);
		this.listing = { ...this.listing, auiOptions: this.#auiShown };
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
				const d = known.get(f.path);
				if (d) add(f.path, d);
			}
		for (const [key, read] of this.#ignored) {
			const [of, dir] = key.split('\n');
			if (of !== id || !o) continue;
			// Listed again since, what was found then stays until it is found anew (#readIgnored).
			for (const f of levelFiles(o, dir))
				add(f.path, { ignored: read.paths.has(f.path) });
			for (const d of o.dirs ?? [])
				if (folderOf(d) === dir) add(d, { ignored: read.paths.has(d) });
		}
		return out;
	}

	/**
	 * Reads with `reader` what the files among `rows` of the folder `id` haven't had read yet (`asked`
	 * holds those that have), and keeps it with what was read of them before.
	 */
	#readFiles(
		id: string,
		rows: readonly FileRow[],
		asked: WeakSet<DiskFile>,
		reader: DetailsReader
	) {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local value built whole, not state
		const keys = new Set(rows.flatMap((r) => (isFolderRow(r) ? [] : [r.key])));
		const files = (this.ws.openedOf(id)?.files ?? []).filter(
			(f) => keys.has(f.path) && !asked.has(f)
		);
		if (!files.length) return;
		for (const f of files) asked.add(f);
		inBackground(
			reader.read(files).then((d) => {
				const now = this.ws.openedOf(id)?.files ?? [];
				// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local value built whole, not state
				const listed = new Set(now);
				// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local value built whole, not state
				const paths = new Set(now.map((f) => f.path));
				// What was read of a file no longer listed goes.
				// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local value built whole, not state
				const known = new Map(
					[...(this.#details.get(id) ?? [])].filter(([path]) => paths.has(path))
				);
				// One listed again meanwhile is read again: this would be the older answer.
				const still = files.filter((f) => listed.has(f));
				this.#details.set(id, withRead(known, still, reader, d));
			})
		);
	}

	/** Lists the columns read only once shown (readOnShow) that the table at `at` shows. */
	#shownOnRead(kind: FolderKind, at: ShownFolder): Set<string> {
		let auiOptions: Record<string, { hidden?: unknown } | undefined> = {};
		try {
			auiOptions = JSON.parse(this.#auiText(kind, at));
		} catch {
			// The kind's own options are JSON; a broken keep of the reader's falls back to them.
		}
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local value built whole, not state
		return new Set(
			readOnShow().filter((k) => own(auiOptions, k)?.hidden !== true)
		);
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
		if (shown.has('ignored') && !listsAllBelow(at.mode))
			this.#readIgnored(at.id, at.dir);
		if (fileColumns().some((c) => shown.has(c.key)))
			this.#readFiles(at.id, rows, this.#columnsAsked, KIND_COLUMNS);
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

	/**
	 * Shows `dir` in the folder `id` as a table to open its files from, in the reader's mode or its
	 * kind's own. `bring` brings Files into view, as opening a folder does.
	 */
	show(id: string, dir: string, picked = this.mode, bring = true) {
		const kind = this.kindOf(id);
		if (!kind.listed()) return;
		this.#settings = false;
		this.#unclicked = false;
		const asked = ++this.#showAsked;
		// A subfolder not listed yet shows once it is, the table on show staying until then.
		if (kind.onDisk && !this.ws.levelListed(id, dir)) {
			this.awaited = baseName(dir) || kind.name();
			inBackground(
				this.ws.ensureLevel(id, dir).finally(() => {
					if (asked !== this.#showAsked) return;
					this.awaited = undefined;
					if (this.ws.levelListed(id, dir)) this.show(id, dir, picked, bring);
				})
			);
			return;
		}
		this.awaited = undefined;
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
		this.#rowsShown = stringify(rows);
		this.#auiShown = this.#auiText(kind, at);
		this.listing = {
			rows,
			auiOptions: this.#auiShown,
			name: baseName(dir) || kind.name()
		};
		this.#shown = at;
		if (bring) this.host.showFilesPane();
		// The examples with nothing open beside them open their first, which the table has focused.
		if (id === EXAMPLES_FOLDER && this.host.nothingOpen()) {
			const first = rows.find((r) => r.type !== 'folder');
			if (first) kind.open(first.key, true);
		}
	}

	/**
	 * Shows the home page: where the examples and everything the reader opened are a click away. Without
	 * `bring`, the panes stay as laid out.
	 */
	showHome(bring = true) {
		this.show(HOME_FOLDER, '', this.mode, bring);
	}

	/** Shows the folder the open file `at` is in, else the home page, the panes left as laid out. */
	showFolderOf(at: Current | undefined) {
		if (at?.path) this.show(at.id, folderOf(at.path), this.mode, false);
		else this.showHome(false);
		this.#unclicked = true;
	}

	/** Shows the examples' folder holding the example `id` in Files, the panes left as laid out. */
	showExampleFolder(id: string) {
		this.show(
			EXAMPLES_FOLDER,
			this.#examples.whereIs(id)?.dir ?? '',
			this.mode,
			false
		);
	}

	/**
	 * Shows a folder an address names, as it was shown; false where there's no such folder now. It
	 * comes into view, with what its files make together, only while `wanted` says so.
	 */
	async showPlace(
		p: FolderPlace,
		wanted: () => boolean = () => true
	): Promise<boolean> {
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
			(t) => t.together?.rootOptions.view === p.mode
		);
		this.show(
			id,
			p.dir,
			isOneOf(FOLDER_MODES, p.mode) ? p.mode : this.mode,
			wanted()
		);
		this.#unclicked = true;
		// What its files make together is the document, beside the folder.
		if (type) await this.openTogether(id, p.dir, type, wanted);
		return true;
	}

	/** Asks for a folder to keep, and shows it. */
	async pickFolder() {
		const o = await this.ws.pickFolder();
		if (o) this.show(o.entry.id, '');
	}

	/** Lists what `dir` of the folder `id` can open together; only an opened folder's files do. */
	togetherTypesIn(id: string, dir: string): FileType[] {
		if (!this.kindOf(id).onDisk) return [];
		const files = this.ws.openedOf(id)?.files ?? [];
		return togetherIn(files, dir).map((g) => g.type);
	}

	/**
	 * Opens a folder's files of a type as one document (a playlist, a gallery), the folder staying in
	 * Files; not once `wanted` says no, be it while they are read.
	 */
	async openTogether(
		id: string,
		dir: string,
		type: FileType,
		wanted: () => boolean = () => true
	) {
		if (!wanted()) return;
		// Asked before the files are read: one saved at the answer is then read as saved.
		if (!(await this.host.mayClose())) return;
		const left = this.host.text();
		const { read, unreadable, folderAui } = await this.ws.togetherIn(
			id,
			dir,
			type
		);
		if (!wanted()) return;
		const folder = baseName(dir) || this.name(id);
		const name = type.together?.name?.() ?? folder;
		const shows = await this.host.showFiles(
			read,
			unreadable,
			folder,
			folderAui,
			filesIn(id, read),
			left
		);
		if (!shows) return;
		this.#together = {
			id,
			dir,
			type,
			name,
			text: this.host.text()
		};
	}

	/** Opens files of the folder `id`, by their paths from its root, compared together; the folder stays in Files. */
	async compare(id: string, paths: readonly string[]) {
		if (!(await this.host.mayClose())) return;
		const left = this.host.text();
		const { read, unreadable, folderAui } = await this.ws.readPaths(id, paths);
		await this.host.showFiles(
			read,
			unreadable,
			undefined,
			folderAui,
			filesIn(id, dataFilesAmong(read)),
			left
		);
	}

	/** Finds a file a folder's table names by its path from the folder on show: an image for its tile. */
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
					if (!(await this.host.mayClose(o.entry.id))) continue;
					removeStarting(auiKey(o.entry.id, ''));
					// The document open from it goes with it (Workspace.onClosed), so nothing of it is kept or comes back.
					await this.ws.forget(o.entry.id);
				}
			})()
		);
	}

	/** Writes the options a folder's table shows with: what its kind makes it with, the reader's own kept over them. */
	#auiText = (kind: FolderKind, at: ShownFolder) =>
		layered(kind.baseOptions(at.mode), load(auiKey(at.id, at.dir)));

	/** Lists the folder `dir` of `id` and those above it, the opened folder first, each one to show. */
	#foldersTo = (id: string, dir: string): TrailStep[] => {
		const parts = dir ? dir.split('/') : [];
		const home: TrailStep = {
			name: this.name(HOME_FOLDER),
			folder: { id: HOME_FOLDER, dir: '' },
			home: true
		};
		return [
			home,
			...(id === HOME_FOLDER
				? []
				: [{ name: this.name(id), folder: { id, dir: '' } }]),
			...parts.map((p, i) => ({
				name: p,
				folder: { id, dir: parts.slice(0, i + 1).join('/') }
			}))
		];
	};
}
