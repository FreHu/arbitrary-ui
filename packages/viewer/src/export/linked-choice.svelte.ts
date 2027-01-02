// Works out which files an export takes, for its dialog: what the document shows, what its links lead to, and what
// stays out. It runs the walk the export runs (core's carriedFiles) on files read once, so what is listed is what goes.
// The sets and maps made here are read in the same call, but for those of Svelte's: none is state.
/* eslint-disable svelte/prefer-svelte-reactivity */
import { formatCount } from '@arbitrary-ui/core/i18n/intl';
import { t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import type { PlainKey } from '@arbitrary-ui/core/i18n/index';
import { reasonOf } from '@arbitrary-ui/core/infer/guards';
import { namedLeftOut } from '@arbitrary-ui/core/infer/left-out';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import { embedMaxBytes } from '@arbitrary-ui/core/infer/markdown/markdown-embeds';
import { formatBytes } from '@arbitrary-ui/core/infer/values/bytes-and-rates';
import {
	documentFiles,
	documentLinks,
	FolderFiles
} from '@arbitrary-ui/core/input/document-files';
import type { DocumentPart } from '@arbitrary-ui/core/plugins';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import type {
	CarriedFile,
	LeftOutFor
} from '@arbitrary-ui/core/input/masked-file';
import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import {
	LinkedFilesModel,
	type FileNode,
	type LinkedFile
} from '../render/diagram/linked-files.svelte.ts';
import { inBackground } from '../render/in-background';
import type { CoveredFields } from './covered-fields';
import type { DocumentToExport } from './export-page';
import {
	besideOf,
	coveredSaid,
	fieldsOf,
	isSide,
	lineOf,
	ownCovered,
	placesAmong,
	sizeOfDocument,
	walkOf,
	type Folder,
	type PartOut,
	type Planned,
	type Said
} from './linked-plan';
import { pack } from './page';

/** Words why a file that is there stays out. */
const LEFT_FOR: Record<LeftOutFor, PlainKey> = {
	format: 'exportFiles.format',
	unreadable: 'exportFiles.unreadable',
	settings: 'exportFiles.settings'
};

/** Names at most this many of the files that stop an export. */
const NAMED_STOPS = 3;

/** Stands for a document opened without its folder, or one none of whose files go along. */
const NO_FOLDER: Folder = {
	files: [],
	read: () => Promise.resolve(undefined)
};

/** Says that only the items read go out. */
function partSaid({ shown, total }: DocumentPart) {
	const n = (count: number) => formatCount(count, uiLanguage());
	return t('exportFiles.part', { n: n(shown), count: shown, total: n(total) });
}

/** Remembers the files ticked and unticked while a document is open. */
export class Ticks {
	/** Holds the files unticked among those that start ticked. */
	readonly off = new SvelteSet<string>();
	/** Holds the files ticked among those that don't. */
	readonly on = new SvelteSet<string>();
}

/** Holds a file the document names that doesn't go, and why; `shown`, its content is missing from the page. */
export interface StaysOut {
	file: LinkedFile;
	why: string;
	shown: boolean;
}

export class LinkedChoice {
	/** Names the file the export saves. */
	readonly saves: string;
	/** Says it is a page, whose own weight counts too. */
	readonly page: boolean;
	/** Holds the document itself: its name, and how large it is, unless only what the select option found goes. */
	readonly document: { file: LinkedFile; size: string | undefined };
	/** Holds what is said of the document itself, once it was looked through. */
	own = $state.raw<readonly Said[]>([]);
	/** Says it goes out with its first items alone, as only those were read: what to say of it, and what reads the rest. */
	readonly part: { text: string; readWhole?: () => void } | undefined;
	readonly ticks: Ticks;
	/** Lists the files and, under a linked document, those it shows and links to. */
	readonly model: LinkedFilesModel;

	/** Lists the linked files that start ticked: those one step away. */
	#linked = $state.raw<readonly string[]>([]);
	/** Says why a file can't go, for those that can't be read, or that bring one that can't. */
	readonly #blocked = new SvelteMap<string, string>();
	/** Holds every file looked at, as it would go: its masks applied. */
	readonly #known = new SvelteMap<string, CarriedFile>();
	readonly #said = new SvelteMap<string, Said[]>();
	/** Holds how large the files are that a linked document leads to, once that is open. */
	readonly #sizes = new SvelteMap<string, number>();
	/** Says why each file that is there stays out, as soon as one look at it tells. */
	readonly #leftFor = new SvelteMap<string, LeftOutFor>();
	/** Names the files that stop the export: shown, or beside one that is, and not to be read. */
	#stops = $state.raw<readonly string[]>([]);
	#plan = $state.raw<Planned>();
	#bytes = $state<number>();
	/** Ends once every file that goes as the ticks start was looked at: only then is `going` whole. */
	looked: Promise<void> = Promise.resolve();
	/** Is true while the list follows a change of the ticks. */
	working = $state(true);

	readonly #d: DocumentToExport;
	/** Holds the files that may go along: none until their folder was listed. */
	#folder: Folder = NO_FOLDER;
	readonly #listed: Promise<Folder | undefined>;
	readonly #part: PartOut;
	readonly #itself: string;
	/** Lists the files the document shows itself. */
	#shown = $state.raw<readonly string[]>([]);
	#places = placesAmong(NO_FOLDER);
	readonly #weight: () => Promise<number>;
	readonly #packed = new WeakMap<Uint8Array, Promise<number>>();

	/**
	 * Starts looking at what an export of `d` takes. `folder` gives the files that may go along, undefined for none;
	 * `part` what goes out of the document; `weight` gives how much the export weighs without the files.
	 */
	constructor(
		d: DocumentToExport,
		folder: Promise<Folder | undefined>,
		o: {
			part: PartOut;
			page: boolean;
			ticks: Ticks;
			weight: () => Promise<number>;
		}
	) {
		const { part } = o;
		this.#d = d;
		this.#listed = folder;
		this.#part = part;
		this.#itself = d.work.name;
		this.page = o.page;
		this.ticks = o.ticks;
		this.#weight = o.weight;
		this.saves = `${d.title}.${o.page ? 'html' : 'zip'}`;
		this.document = {
			file: {
				...lineOf('', false),
				name: d.comparison ? d.printedName : d.work.name
			},
			size: part.selected
				? undefined
				: formatBytes(sizeOfDocument(d), uiLanguage())
		};
		this.part =
			d.part && this.page
				? { text: partSaid(d.part), readWhole: d.readWhole }
				: undefined;
		this.model = new LinkedFilesModel(
			() => ({
				files: [
					...this.#shown
						.filter((path) => !this.#tooLarge(path))
						.map((path) => lineOf(path, true)),
					...this.#linked
						.filter((path) => !this.#left.has(path))
						.map((path) => lineOf(path, false))
				],
				web: []
			}),
			() => this.#itself,
			() => ({
				linkPlaces: async (hrefs) => {
					const places = await this.#places(hrefs);
					inBackground(
						this.#measure(
							places.flatMap((p) => (p.kind === 'file' ? [p.path] : []))
						)
					);
					return places;
				},
				// As it goes out, so no name a mask hides is listed.
				localFile: (path) => {
					const file = this.#known.get(path.replace(/^\//, ''));
					return Promise.resolve(
						file && new Blob([file.bytes as Uint8Array<ArrayBuffer>])
					);
				},
				mayOpen: (path) => this.#known.has(path)
			})
		);
		this.looked = this.#start().catch((e: unknown) => {
			// The export meets the same, and says it.
			console.error(e);
			this.working = false;
		});
	}

	/** Says linked files are there to pick from. */
	get picks(): boolean {
		return this.#linked.length > 0;
	}

	/** Says files go along or stay out: the document isn't alone. */
	get files(): boolean {
		return this.picks || this.#shown.length > 0;
	}

	/** Runs the export's walk, the linked files that go being `linked`. */
	#walk(linked: ReadonlySet<string> | undefined) {
		return walkOf(this.#d, this.#folder, this.#part, this.page, linked);
	}

	/** Lists the files the document names itself, in the folder as it was listed. */
	#list(folder: Folder) {
		this.#folder = folder;
		this.#places = placesAmong(folder);
		const named = documentFiles(
			this.#part.value,
			'',
			new FolderFiles(folder.files),
			this.#part,
			this.#part.path
		);
		this.#shown = named.flatMap((f) =>
			f.shown && !isSide(f.path) ? [f.path] : []
		);
		// A link to a name without an extension may lead to a folder: only reading it tells.
		const listed = new Set(folder.files);
		this.#linked = named.flatMap((f) =>
			f.shown || f.part || f.path === this.#itself || !listed.has(f.path)
				? []
				: [f.path]
		);
	}

	/** Looks at the document and every file that goes as the ticks start, then as they stand. */
	async #start(): Promise<void> {
		const folder = await this.#listed;
		if (folder?.files.length) this.#list(folder);
		// The dialog shows first: looking through a large table takes a moment.
		setTimeout(() => {
			this.own = [
				...coveredSaid(ownCovered(this.#d, this.#part)),
				...this.#aloneSaid()
			];
		});
		if (!this.#folder.files.length) return inBackground(this.#follow());
		inBackground(this.#lookUp());
		const { plan, failed } = await this.#walk(undefined);
		const linked = plan.linked ?? [];
		const reached = new Set<string>();
		for (const path of linked) this.#block(path, plan, failed, reached);
		// One that can't go as it is stays among them: it is listed below, and the export says why.
		const direct = new Set(this.#linked);
		this.#linked = [
			...linked,
			...plan.left.flatMap(({ path }) => (direct.has(path) ? [path] : []))
		];
		this.#take(plan);
		const stops = [...failed.keys()].filter((path) => !reached.has(path));
		if (stops.length) {
			for (const path of this.#shown)
				this.#block(path, plan, failed, new Set());
			this.#stops = stops;
			this.working = false;
			return;
		}
		inBackground(Promise.all([this.#look(), this.#follow()]));
	}

	/** Says that what the document links to can't go along, as it was opened without its folder. */
	#aloneSaid(): Said[] {
		const links = this.#folder.files.length ? [] : this.#links();
		return links.length && !this.#d.comparison
			? [{ text: t('exportFiles.alone'), warn: false }]
			: [];
	}

	/** Lists the files and folders the document links to or shows, as it writes them. */
	#links() {
		return documentLinks(this.#part.value, this.#part).filter(
			(l) => !l.web && !l.unsure
		);
	}

	/** Notes that the linked file at `path` can't go, where it or a file it brings is among `failed`. */
	#block(
		path: string,
		plan: Planned,
		failed: ReadonlyMap<string, unknown>,
		reached: Set<string>
	) {
		const seen = new Set<string>();
		const waiting = [path];
		for (const p of waiting) {
			if (seen.has(p)) continue;
			seen.add(p);
			for (const next of [...(plan.referred.get(p) ?? []), ...besideOf(p)])
				if (plan.files.has(next) || failed.has(next)) waiting.push(next);
			if (!failed.has(p)) continue;
			reached.add(p);
			const error = failed.get(p);
			if (p !== path)
				this.#blocked.set(path, t('exportFiles.needs', { file: baseName(p) }));
			else
				this.#blocked.set(
					path,
					error === undefined
						? t('linked.failed')
						: t('linked.failedBecause', { reason: reasonOf(error) })
				);
		}
	}

	#take(plan: Planned) {
		for (const [path, file] of plan.files) this.#known.set(path, file);
		for (const { path, why } of plan.left) this.#leftFor.set(path, why);
		this.#plan = plan;
	}

	/** Reads the files an open document leads to, for how large they are and whether they can go. */
	async #measure(paths: readonly string[]) {
		for (const path of paths) {
			if (path === this.#itself) continue;
			if (this.#known.has(path) || this.#sizes.has(path)) continue;
			try {
				const bytes = await this.#folder.read(path);
				if (bytes) this.#sizes.set(path, bytes.length);
				else this.#blocked.set(path, t('linked.failed'));
			} catch (e) {
				this.#blocked.set(
					path,
					t('linked.failedBecause', { reason: reasonOf(e) })
				);
			}
		}
	}

	/** Counts the ticks' changes: a walk for an older one is dropped. */
	#turn = 0;

	/** Follows the ticks: what goes along now, and how much it weighs. */
	async #follow(): Promise<void> {
		const turn = ++this.#turn;
		this.working = true;
		const { plan, failed } = await this.#walk(this.going);
		if (turn !== this.#turn) return;
		if (failed.size) {
			const before = this.#blocked.size;
			for (const path of this.going) this.#block(path, plan, failed, new Set());
			// Without what can't go; where no linked file explains the failure, the export says it.
			if (this.#blocked.size > before) return this.#follow();
		}
		this.#take(plan);
		inBackground(this.#look());
		const sizes = await Promise.all([
			this.#weight(),
			...[...plan.files.values()].map((f) => this.#weighed(f))
		]).catch((e: unknown) => {
			// What can't be weighed is said without a size: the export says what is wrong, where it matters.
			console.error(e);
			return undefined;
		});
		if (turn !== this.#turn) return;
		this.#bytes = sizes?.reduce((a, b) => a + b, 0);
		this.working = false;
	}

	/** Gives what a file weighs in the export: a page holds it as text. */
	#weighed({ bytes, text }: CarriedFile): Promise<number> {
		let known = this.#packed.get(bytes);
		if (!known) {
			const inPage = (n: number) => (this.page ? n : (n * 3) / 4);
			known = text
				? pack(bytes as Uint8Array<ArrayBuffer>).then((p) => inPage(p.length))
				: Promise.resolve(inPage((bytes.length * 4) / 3));
			this.#packed.set(bytes, known);
		}
		return known;
	}

	/** Finds what is hidden or masked in each file looked at, one after another. */
	async #look() {
		for (const path of this.#known.keys()) {
			if (this.#said.has(path) || isSide(path)) continue;
			this.#said.set(path, []);
			if (this.#known.get(path)?.unlooked) continue;
			const fields = await fieldsOf(path, this.#folder.read, this.#d).catch(
				(): CoveredFields => ({ hidden: [], masked: [] })
			);
			this.#said.set(path, coveredSaid(fields));
		}
	}

	/** Names the linked files that go, as the ticks stand. */
	get going(): ReadonlySet<string> {
		return new Set(
			[
				...this.#linked.filter((p) => !this.ticks.off.has(p)),
				...this.ticks.on
			].filter((p) => !this.#blocked.has(p))
		);
	}

	readonly #left = $derived(
		new Map([...this.#leftFor].filter(([path]) => !this.#blocked.has(path)))
	);

	/** Names the linked files unticked, for the page to show their links as words. */
	get unticked(): ReadonlySet<string> {
		return new Set(this.#linked.filter((p) => !this.going.has(p)));
	}

	/** Tells whether a linked file is ticked. */
	#ticked(path: string): boolean {
		if (this.#blocked.has(path)) return false;
		return this.#linked.includes(path)
			? !this.ticks.off.has(path)
			: this.ticks.on.has(path);
	}

	/** Gives the box of a file's line: none where nothing is there to go along. */
	boxOf(node: FileNode): { checked: boolean; fixed: boolean } | undefined {
		const { key, shown, found } = node.file;
		if (found !== 'file') return undefined;
		// The document itself goes in any case.
		if (key === this.#itself) return { checked: true, fixed: true };
		if (this.#left.has(key)) return undefined;
		if (this.#shown.includes(key))
			return { checked: !this.#blocked.has(key), fixed: true };
		// What a document that stays behind shows or links to stays with it.
		const over = node.id.split('\n').slice(0, -1);
		const go = (keys: string[]) =>
			keys.every((k) => this.#shown.includes(k) || this.#ticked(k));
		if (shown) return { checked: go(over), fixed: true };
		// Listed under itself, it can be ticked again there.
		const along = go(over.filter((k) => k !== key));
		return {
			checked: along && this.#ticked(key),
			fixed: !along || this.#blocked.has(key)
		};
	}

	toggle(node: FileNode) {
		const box = this.boxOf(node);
		if (!box || box.fixed) return;
		const { key } = node.file;
		const set = this.#linked.includes(key) ? this.ticks.off : this.ticks.on;
		if (!set.delete(key)) set.add(key);
		inBackground(this.#follow());
	}

	/** Tells how many of the linked files are ticked. */
	get all(): 'all' | 'some' | 'none' {
		const can = this.#linked.filter(
			(p) => !this.#blocked.has(p) && !this.#left.has(p)
		);
		const on = can.filter((p) => this.#ticked(p));
		if (can.length && on.length === can.length) return 'all';
		const deeper = [...this.ticks.on].some((p) => this.#ticked(p));
		return on.length || deeper ? 'some' : 'none';
	}

	/** Ticks every linked file, or none where all are. */
	toggleAll() {
		const none = this.all === 'all';
		this.ticks.off.clear();
		if (none) {
			this.ticks.on.clear();
			for (const path of this.#linked)
				if (!this.#left.has(path)) this.ticks.off.add(path);
		}
		inBackground(this.#follow());
	}

	/** Gives how large a file is, once it is read. */
	sizeOf({ file }: FileNode): string | undefined {
		if (file.key === this.#itself) return this.document.size;
		if (this.#blocked.has(file.key)) return undefined;
		const size =
			this.#known.get(file.key)?.bytes.length ?? this.#sizes.get(file.key);
		return size === undefined ? undefined : formatBytes(size, uiLanguage());
	}

	/** Gives what is said under a file's name. */
	saidOf({ file }: FileNode): readonly Said[] {
		const why = this.#blocked.get(file.key);
		if (why !== undefined) return [{ text: why, warn: true }];
		const left = this.#left.get(file.key);
		return left === undefined
			? (this.#said.get(file.key) ?? [])
			: [{ text: t(LEFT_FOR[left]), warn: false }];
	}

	/** Counts the files that go along, those that say how another shows aside. */
	get count(): number {
		const { files, linked } = this.#plan ?? {};
		return [...(files?.keys() ?? [])].filter(
			(p) => !isSide(p) || linked?.includes(p)
		).length;
	}

	/** Says a file the document shows can't be read, so nothing can be exported. */
	get stopped(): boolean {
		return this.#stops.length > 0;
	}

	/** Says how many files go along, and how large the export gets; or which file stops it. */
	get total(): string {
		if (this.#stops.length)
			return t('exportFiles.stops', {
				files: namedLeftOut(this.#stops.map(baseName), NAMED_STOPS),
				count: this.#stops.length
			});
		const n = this.count;
		const size =
			this.#bytes === undefined
				? undefined
				: formatBytes(this.#bytes, uiLanguage());
		if (!this.files)
			return size === undefined
				? ''
				: t(this.page ? 'exportFiles.page' : 'exportFiles.zip', { size });
		const files = t('exportFiles.count', {
			n: formatCount(n, uiLanguage()),
			count: n
		});
		if (size === undefined) return files;
		return t(this.page ? 'exportFiles.pageOf' : 'exportFiles.zipOf', {
			files,
			size
		});
	}

	/** Holds the files the document names that aren't there to go along, once they are looked up. */
	#absent = $state.raw<readonly StaysOut[]>([]);

	/** Looks up the links that lead to no file of the folder. */
	async #lookUp() {
		// Nothing is known of them without the folder.
		if (!this.#folder.files.length) return;
		const links = this.#links();
		const places = await this.#places(links.map((l) => l.href));
		this.#absent = links.flatMap((link, i) => {
			const { kind } = places[i];
			if (kind === 'file' || kind === 'several') return [];
			const why = {
				missing: t('linked.notFound'),
				outside: t('linked.outside'),
				folder: t('exportFiles.folder')
			}[kind];
			return [
				{
					file: { ...lineOf(link.path, link.shown), found: kind },
					why,
					shown: link.shown
				}
			];
		});
	}

	/** Lists what the document names that stays out, and why; what it shows first. */
	get out(): readonly StaysOut[] {
		const left = [...this.#left].map(([path, why]) => ({
			file: lineOf(path, this.#shown.includes(path)),
			why: t(LEFT_FOR[why]),
			shown: false
		}));
		const large = this.#shown
			.filter((path) => this.#tooLarge(path))
			.map((path) => ({
				file: lineOf(path, true),
				why: t('exportFiles.large'),
				shown: false
			}));
		return [...this.#absent, ...left, ...large].toSorted(
			(a, b) => Number(b.shown) - Number(a.shown)
		);
	}

	/** Tells whether the page leaves the file at `path` a link, as it is too large to show in the text. */
	#tooLarge(path: string): boolean {
		const { value } = this.#part;
		return (
			this.page
			&& (this.#known.get(path)?.bytes.length ?? 0) > embedMaxBytes(path)
			&& value instanceof MarkdownDoc
			&& value.blocks.some((b) => b.kind === 'embed' && b.path === path)
		);
	}
}

/** Asks which files go along, for a component to draw the dialog of `asked`, and remembers the ticks of the document open. */
export class FileAsker {
	/** Holds the choice being made, which ExportFilesDialog shows. */
	asked = $state.raw<LinkedChoice>();
	#answer?: (go: boolean) => void;
	#of?: string;
	#ticks = new Ticks();

	/** Gives the ticks of the document `of` names: another document starts anew. */
	ticksOf(of: string): Ticks {
		if (of !== this.#of) {
			this.#of = of;
			this.#ticks = new Ticks();
		}
		return this.#ticks;
	}

	/** Shows `choice` and waits: true exports, false cancels. */
	ask(choice: LinkedChoice): Promise<boolean> {
		this.answer(false);
		this.asked = choice;
		return new Promise((resolve) => (this.#answer = resolve));
	}

	answer(go: boolean) {
		this.asked = undefined;
		this.#answer?.(go);
		this.#answer = undefined;
	}
}
