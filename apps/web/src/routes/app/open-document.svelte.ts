// Owns the document the app page shows: each way of opening one is one call here that puts a new
// ShownDoc in place of the old, so nothing of the document before stays behind.
import {
	loadExample,
	type Example,
	type LoadedExample
} from '@arbitrary-ui/examples';
import type { Choice } from '@arbitrary-ui/viewer/document/view-choices.svelte.ts';
import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
import {
	readAs,
	readFile,
	readFiles,
	uncertain,
	type ReadFile
} from '@arbitrary-ui/core/input/decode';
import type { FolderAui } from '@arbitrary-ui/core/input/read-beside';
import { loneDataFile } from '@arbitrary-ui/core/input/sidecar';
import { editableAui } from '@arbitrary-ui/core/infer/aui-edit';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { rangeAfter } from '@arbitrary-ui/core/infer/text-shift';
import { load } from '@arbitrary-ui/core/input/storage';
import { formatList } from '@arbitrary-ui/core/i18n/intl';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { WebImageAnswers } from '@arbitrary-ui/viewer/render/web-images.svelte.ts';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import { toast } from '@arbitrary-ui/viewer/render/toast';
import type { TextChange } from '@arbitrary-ui/viewer/types';
import {
	SIDECARS,
	type Current,
	type Loaded,
	type Sidecar,
	type Workspace
} from '#web/workspace/workspace.svelte.ts';
import type { Compared } from './exporting.svelte.ts';
import { sayExampleFailed } from './example-error.ts';
import { FileOnDisk, type Unfit } from './file-on-disk.svelte.ts';
import { filesToShow } from './files-to-show.ts';
import {
	BESIDE_FIELD,
	contentOf,
	fitsBeside,
	ShownDoc,
	type FilesRead,
	type ShownContext,
	type ShownInit
} from './shown-doc.svelte.ts';

/** Describes what the page does around an open: bring the document into view, read its text. */
export interface OpenDocumentHost {
	/** Brings the document just opened into view, and makes it what the reader is at. */
	opened(): void;
	/** Reads the document's text at once: on opening, and when its file was read again. */
	read(): void;
	/** Forgets what the browser keeps of a document closed, so it doesn't come back on the next visit. */
	closed(): void;
	/** Gives the locale numbers and lists are written in, for a note about the files. */
	locale(): string | undefined;
	/** Asks whether to save the open file as UTF-8 (FileOnDiskHost.askUtf8). */
	askUtf8(q: Unfit): Promise<boolean>;
}

/** Holds files compared that a jump left, to show again on Back as they were. */
export interface KeptComparison {
	/** Holds the comparison as it showed, to tell whether it still does. */
	comparison: Compared;
	files: FilesRead;
	/** Holds what the reader wrote there (ShownDoc.written) and their choices in the view, not saved yet. */
	written: ShownInit;
}

/** Names where an example's options, as this browser changed them, are kept: they come back with it. */
export const exampleOptionsKey = (id: string) =>
	`arbitrary-ui:example-aui:${id}`;

/**
 * Returns an example's text as the editor will hold it: without a byte-order mark (a spreadsheet's CSV
 * starts with one), which the editor drops, so the example would read as edited away.
 */
const editorText = (s: string) => s.replace(/^\uFEFF/, '');

/** Holds what an example opens with: its text, the files beside it, and the options this browser kept for it. */
function exampleContent(l: LoadedExample, id: string): ShownInit {
	const body = editorText(l.text);
	const auiText = load(exampleOptionsKey(id)) || l.auiText;
	return {
		...contentOf({ ...l, text: body }),
		auiText,
		arrivedOptions: auiText,
		exampleOptions: l.auiText,
		loadedText: body,
		comparison: l.files && {
			files: l.files,
			text: l.text,
			auiText: l.auiText
		},
		documentOptions: l.documentOptions
	};
}

/**
 * Reads whole the files read in part (a big Parquet file's first rows) when several data files open
 * together: compared or combined, a part would stand for the file with nothing saying so. One with
 * only its aui file or schema beside it stays a part, as it would alone.
 */
const wholeWhenTogether = (read: ReadFile[], locale: string | undefined) =>
	loneDataFile(read)
		? read
		: Promise.all(
				read.map((f) =>
					f.part && f.file
						? readFile(f.file, undefined, locale, { whole: true })
						: f
				)
			);

/**
 * Holds the document the app page shows, and opens another in its place. Each way in builds a new
 * ShownDoc and replaces the old one whole; reading the same document again (from disk, in another
 * encoding, whole) changes it in place.
 */
export class OpenDocument {
	/** Holds the document shown. */
	shown = $state.raw() as ShownDoc;
	/** Keeps the open file in step with its copy on disk. */
	readonly onDisk: FileOnDisk;

	#ctx: ShownContext;
	#ws: Workspace;
	#host: OpenDocumentHost;
	/**
	 * Names the example last asked for, until it shows or something else opens: an earlier one whose
	 * files load later is dropped, not shown over what opened since.
	 */
	#examplePicked = $state('');
	/** Holds files compared that a jump left, by the number a history entry names them by. */
	// Not state: only Back reads it, nothing draws from it.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	#kept = new Map<number, KeptComparison>();

	/**
	 * Holds the reader's answers on the images from the web of each document that can be opened again (a
	 * file, an example, remembered files compared), until the page is left: going back doesn't ask twice.
	 */
	// Not state: read once as a document opens.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	#imageAnswers = new Map<string, WebImageAnswers>();

	/** Starts on `init`, what the last visit left or nothing. */
	constructor(ctx: ShownContext, host: OpenDocumentHost, init: ShownInit = {}) {
		this.#ctx = ctx;
		this.#ws = ctx.ws;
		this.#host = host;
		this.shown = new ShownDoc(ctx, init);
		this.onDisk = new FileOnDisk(ctx.ws, {
			text: () => this.shown.text,
			show: (d) => this.reread(d),
			saved: (text) => (this.shown.text = text),
			askUtf8: (q) => host.askUtf8(q),
			guessed: (files) => (this.shown.guessed = files)
		});
		// A file deleted here, or the folder it is in forgotten, closes with it.
		ctx.ws.onClosed(() => this.close());
		// Files compared together close when one of them, or the folder it is in, is forgotten.
		ctx.ws.onForgotten((id) => {
			if (this.shown.compared.some((c) => c.id === id)) this.close();
		});
	}

	/** Says an example was asked for and hasn't shown yet. */
	get examplePending() {
		return !!this.#examplePicked;
	}

	/**
	 * Puts `next` in place of the document shown. `fromDisk`: the file `ws.load` just made the open
	 * one, else no file is. `shows`: brings it into view, as opening one does.
	 */
	#replace(next: ShownDoc, how: { fromDisk?: Loaded; shows?: boolean } = {}) {
		// Whatever opens now wins over an example still loading.
		this.#examplePicked = '';
		if (!how.fromDisk) this.#writeWaiting();
		if (!how.fromDisk) this.#ws.current = undefined;
		this.onDisk.forget();
		if (how.fromDisk) this.onDisk.read(how.fromDisk);
		this.#ctx.parsed.opened();
		this.shown = next;
		this.#host.read();
		if (how.shows !== false) this.#host.opened();
	}

	/** Finds the answers kept for the document `id` names (its files, or its example), or starts them. */
	#answersFor(id: Current[] | { example: string }): WebImageAnswers {
		const key = stringify(
			Array.isArray(id) ? id.map((f) => [f.id, f.path ?? null]) : id
		);
		const kept = this.#imageAnswers.get(key) ?? new WebImageAnswers();
		this.#imageAnswers.set(key, kept);
		return kept;
	}

	#make(init: ShownInit) {
		return new ShownDoc(this.#ctx, init);
	}

	/** Writes the shown document's `kind` beside the open file, once it reads as what it is. */
	async writeBeside(kind: Sidecar) {
		const src = this.shown[BESIDE_FIELD[kind]];
		if (fitsBeside(kind, src)) await this.onDisk.saveBeside(kind, src);
	}

	/** Writes what was typed beside the open file and still waits for a pause in typing, before another file is the open one. */
	#writeWaiting() {
		if (!this.#ws.current) return;
		for (const kind of SIDECARS)
			if (this.shown[BESIDE_FIELD[kind]] !== this.#ws.besideAsRead(kind))
				inBackground(this.writeBeside(kind));
	}

	/**
	 * Changes the options' text by `edit`, as the aui file is on disk now: what another program wrote
	 * there since it was read comes in first. Not over options typed here that the file lacks, nor from a
	 * file that doesn't read: writing them asks the reader which stays (FileOnDisk.besideConflicts).
	 */
	async editOptions(edit: (text: string) => string) {
		const s = this.shown;
		if (this.#ws.current && s.auiText === this.#ws.besideAsRead('aui')) {
			const now = await this.#ws.besideChanged('aui');
			const same =
				s === this.shown && s.auiText === this.#ws.besideAsRead('aui');
			if (now !== undefined && same && editableAui(now)) {
				this.#ws.tookBeside('aui', now);
				s.auiText = now;
			}
		}
		s.auiText = edit(s.auiText);
	}

	/** Ends a conflict over the file `kind` beside the data: with the reader's text written over the one there, or that one shown. */
	async settleBeside(kind: Sidecar, keep: 'mine' | 'theirs') {
		const theirs = this.onDisk.besideConflicts[kind];
		if (theirs === undefined) return;
		const s = this.shown;
		if (keep === 'mine') {
			await this.onDisk.saveBeside(kind, s[BESIDE_FIELD[kind]], theirs);
			return;
		}
		this.onDisk.besideConflicts[kind] = undefined;
		this.#ws.tookBeside(kind, theirs);
		s[BESIDE_FIELD[kind]] = theirs;
	}

	/** Opens a file from disk, with the options and CSS beside it; false where it couldn't be read. */
	async openFile(
		at: Current,
		extra: Pick<ShownInit, 'linkedHeading'> = {}
	): Promise<boolean> {
		this.#writeWaiting();
		const d = await this.#ws.load(at);
		if (!d) return false;
		const next = this.#make({
			...contentOf(d),
			skippedFiles: d.unreadable ?? [],
			guessed: d.file && uncertain(d.file.decoded) ? [d.file] : [],
			imageAnswers: this.#answersFor([at]),
			...extra
		});
		next.readFromBytes(d.file);
		this.#replace(next, { fromDisk: d });
		return true;
	}

	/** Shows the open file as read from disk again, when it changed there: the same document. */
	reread(d: Loaded) {
		const s = this.shown;
		s.readFromBytes(d.file);
		s.guessed = d.file && uncertain(d.file.decoded) ? [d.file] : [];
		this.onDisk.read(d);
		const now = contentOf(d);
		for (const kind of s.readAgain(d, (k) => this.#ws.besideAsRead(k)))
			this.#ws.tookBeside(kind, now[BESIDE_FIELD[kind]] ?? '');
		this.#host.read();
	}

	/**
	 * Shows files opened or dropped together, as filesToShow decides; where none reads, says why and
	 * leaves what shows. `extra` is what the caller knows of them beyond their bytes.
	 */
	openRead(
		read: ReadFile[],
		unreadable: SkippedFile[] = [],
		folder?: string,
		folderAui?: FolderAui[],
		extra: ShownInit = {},
		how: { shows?: boolean } = {}
	): boolean {
		const s = filesToShow(read, unreadable, folder, folderAui);
		// Opened as what their bytes are, not their names: said, so a wrong name gets fixed.
		if (s.misnamed.length)
			toast(
				t('app.misnamed', {
					names: formatList(this.#host.locale(), 'conjunction', s.misnamed)
				}),
				undefined,
				{ tone: 'warn' }
			);
		if (!('content' in s)) {
			if (s.skipped) this.shown.skippedFiles = s.skipped;
			return false;
		}
		const next = this.#make({
			...contentOf(s.content),
			filesRead: { read, unreadable, folder, folderAui },
			opened: s.opened,
			openedFolder: s.openedFolder,
			openedName: s.openedName,
			guessed: s.guessed,
			skippedFiles: s.skipped,
			comparedProblems: s.comparedProblems,
			openedAuiName: s.auiName,
			rulesFrom: s.rules,
			comparison: s.comparison,
			aboutOpened: s.aboutOpened,
			...(extra.compared && {
				imageAnswers: this.#answersFor(extra.compared)
			}),
			...extra
		});
		// One file read from its bytes shows as its value and keeps what it states, its aui file
		// beside it or not; files compared together don't.
		const lone = loneDataFile(read);
		if (lone) next.readFromBytes(lone, s.content.text);
		this.#replace(next, how);
		return true;
	}

	/** Opens files picked or dropped once (Open files…): one as itself, several together. */
	async openFiles(list: FileList | File[], folder?: string) {
		const locale = this.#ws.textLocale;
		const { read, unreadable } = await readFiles(list, locale);
		this.openRead(await wholeWhenTogether(read, locale), unreadable, folder);
	}

	/**
	 * Opens remembered files: one as itself, several together, compared by their rules file unless
	 * `rules` is false (files dropped).
	 */
	async openRemembered(picked: Current[], { rules = true } = {}) {
		if (picked.length === 1) {
			await this.openFile(picked[0]);
			return;
		}
		if (!picked.length) return;
		const { read, unreadable } = await this.#ws.readFiles(picked);
		this.openRead(
			await wholeWhenTogether(read, this.#ws.textLocale),
			unreadable,
			undefined,
			undefined,
			rules ? { compared: picked } : {}
		);
	}

	/**
	 * Shows text pasted or handed over. `name`, the one the extension read it as (`clippy.toml`), reads
	 * it the same way: as TOML, markdown, YAML.
	 */
	openText(text: string, name?: string) {
		this.#replace(
			this.#make({ ...contentOf({ text }), ...(name && { editedFrom: name }) })
		);
	}

	/**
	 * Shows the example once its files are loaded, its name and text together. Its name set first
	 * would have the text shown meanwhile, the last document's, read under it: a parse error for a
	 * frame. The last document stays until then.
	 */
	async openExample(e: Example) {
		this.#examplePicked = e.id;
		let l: LoadedExample;
		try {
			l = await loadExample(e);
		} catch (err) {
			if (this.#examplePicked === e.id) sayExampleFailed(err);
			return;
		}
		if (this.#examplePicked !== e.id) return;
		this.#replace(
			this.#make({
				exampleId: e.id,
				besideExample: e,
				imageAnswers: this.#answersFor({ example: e.id }),
				...exampleContent(l, e.id)
			})
		);
	}

	/**
	 * Loads the example the visit starts on. With `kept`, the text the last visit left shows, and the
	 * example is only what it is told apart from; else the example shows. False where something else
	 * opened meanwhile, or `wanted` says it no longer should.
	 */
	async startExample(e: Example, kept: boolean, wanted: () => boolean) {
		this.#examplePicked = e.id;
		const l = await loadExample(e);
		// A file from disk opened meanwhile, from the last visit, or the extension handed one over;
		// or another example, picked before this one loaded.
		if (this.#ws.current || !wanted() || this.#examplePicked !== e.id)
			return false;
		this.#examplePicked = '';
		if (kept) {
			this.shown.loadedText = editorText(l.text);
			this.shown.exampleOptions = l.auiText;
		} else
			this.#replace(
				this.#make({
					exampleId: e.id,
					besideExample: e,
					imageAnswers: this.#answersFor({ example: e.id }),
					...exampleContent(l, e.id)
				}),
				{ shows: false }
			);
		return true;
	}

	/**
	 * Changes the characters from `start` to `end` of the shown text to `text`: a value changed in the
	 * preview. The text is read again at once, not after the pause typing gets, so the next change
	 * finds the places this one moved. Unsaved until the reader saves, as typing is. Says why nothing
	 * changed: what it replaces was typed over since the preview read it.
	 */
	write(c: TextChange): string | undefined {
		const s = this.shown;
		// The editor may be ahead of the preview.
		const at = rangeAfter(c, c.of, s.text);
		if (!at) return t('table.editStale');
		s.text = s.text.slice(0, at.start) + c.text + s.text.slice(at.end);
		this.#host.read();
		return undefined;
	}

	/** Closes the document: nothing shows, and nothing of it is kept for the next visit. */
	close() {
		this.#replace(this.#make({}), { shows: false });
		this.#host.closed();
	}

	/** Reads a shown file again as another encoding: the same document, the reader's changes kept. */
	readAs(name: string, encoding: string) {
		const was = this.shown;
		if (this.#ws.current) {
			const f = this.#ws.readAs(encoding);
			if (!f) return;
			was.guessed = [f];
			this.onDisk.text = f.decoded.text;
			was.arrived = f.decoded.text;
			was.text = f.decoded.text;
			return;
		}
		const files = was.filesRead;
		if (!files) return;
		this.openRead(
			files.read.map((f) => (f.name === name ? readAs(f, encoding) : f)),
			files.unreadable,
			files.folder,
			files.folderAui,
			{ ...was.written, choices: was.viewEdits.choices.list },
			{ shows: false }
		);
	}

	/** Reads the shown file whole, where it showed only its first items, and shows all of them. */
	async readWhole() {
		const was = this.shown;
		const file = was.partOf?.file;
		if (!file) return;
		const read = await readFile(file, undefined, this.#ws.textLocale, {
			whole: true
		});
		if (this.shown !== was || was.partOf?.file !== file) return;
		// Opened or dropped, it shows no text (filesToShow); from a folder, its JSON in the Data tab.
		const opened = was.aboutOpened !== undefined;
		const text = opened ? '' : read.decoded.text;
		if (opened) was.opened = [read];
		was.readFromBytes(read, text);
		was.arrived = text;
		was.text = text;
		this.#host.read();
	}

	/**
	 * Keeps the files compared that show, with their rules file, options and `choices` (the view choices
	 * not saved yet), for Back to show again: in memory, as files dropped can't go into a history entry.
	 * Returns the number they are kept by; none where no files compared show.
	 */
	keepComparison(choices: Choice[]): number | undefined {
		const s = this.shown;
		if (!s.comparison || !s.filesRead) return undefined;
		const id = this.#kept.size + 1;
		this.#kept.set(id, {
			comparison: s.comparison,
			files: s.filesRead,
			written: { ...s.written, choices }
		});
		return id;
	}

	/** Shows files compared that a jump left (keepComparison) again, as they were, unless they still show. */
	reopenComparison(id: number) {
		const k = this.#kept.get(id);
		if (!k || this.shown.comparison === k.comparison) return;
		const { read, unreadable, folder, folderAui } = k.files;
		this.openRead(read, unreadable, folder, folderAui, k.written);
	}
}
