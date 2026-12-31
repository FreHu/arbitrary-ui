// Owns the document the app page shows: each way of opening one is one call here that puts a new
// ShownDoc in place of the old, so nothing of the document before stays behind.
import { untrack } from 'svelte';
import {
	loadExample,
	type Example,
	type LoadedExample
} from '@arbitrary-ui/examples';
import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
import {
	readAs,
	readFile,
	readFiles,
	type ReadFile
} from '@arbitrary-ui/core/input/decode';
import { uncertain } from '@arbitrary-ui/core/input/text-in';
import type { FolderAui } from '@arbitrary-ui/core/input/read-beside';
import {
	FOLDER_AUI,
	loneDataFile,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import {
	renameSideInAui,
	renameSideInText,
	rootKeysIn,
	type Renamed
} from '@arbitrary-ui/core/infer/aui-rename';
import {
	auiChanges,
	editableAui,
	editAui,
	type AuiEdit
} from '@arbitrary-ui/core/infer/aui-edit';
import {
	routedEdits,
	type AuiSources
} from '@arbitrary-ui/core/input/sidecar-options';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { changedText } from '@arbitrary-ui/core/infer/text-shift';
import {
	followed,
	type RenamedLine
} from '@arbitrary-ui/core/infer/waiting-renames';
import { debounced } from '@arbitrary-ui/core/input/debounced.svelte';
import { load, remove, save } from '@arbitrary-ui/core/input/storage';
import { formatList } from '@arbitrary-ui/core/i18n/intl';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { WebImageAnswers } from '@arbitrary-ui/viewer/render/web-images.svelte.ts';
import { ViewEdits } from '@arbitrary-ui/viewer/document/view-edits.svelte.ts';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import {
	typedUnwritten,
	writeTyped
} from '@arbitrary-ui/viewer/render/open-fields';
import { toast } from '@arbitrary-ui/viewer/render/toast';
import type { TextChange } from '@arbitrary-ui/viewer/types';
import {
	SIDECARS,
	type Current,
	type Loaded,
	type Sidecar,
	type Workspace
} from '#web/workspace/workspace.svelte.ts';
import type { Answer } from './ask.svelte.ts';
import { sayExampleFailed } from './example-error.ts';
import { FileOnDisk, type Unfit } from './file-on-disk.svelte.ts';
import { filesToShow } from './files-to-show.ts';
import type { KeptComparison } from './kept-comparison.ts';
import {
	keep,
	keepText,
	KEPT_WRITTEN,
	toKeep,
	writtenToKeep
} from './kept-text.ts';
import {
	contentOf,
	fitsBeside,
	ShownDoc,
	writtenOver,
	type FilesRead,
	type ShownContext,
	type ShownInit,
	type Written
} from './shown-doc.svelte.ts';
import {
	dataOf,
	filesOf,
	isUnnamed,
	kindOf,
	namedAs,
	sideNameProblem,
	sideNames,
	sideOfShown,
	sideOfText,
	type Side,
	type SideFiles
} from './sides.ts';

/** Says how files read together open: anew, or `again` as the document they show already. */
interface OpenedHow {
	again?: ShownDoc;
	/** Lists the remembered files they are, where they are compared by their rules file. */
	compared?: Current[];
	/** Lists those among them the browser remembers. */
	remembered?: Current[];
	/** Names the sides, where one has no file. */
	sides?: Side[];
	/** Leaves what shows where they make no comparison: a side that doesn't read. */
	onlyCompared?: boolean;
	/** Holds what the reader chose in the view on the visit before. */
	viewEdits?: ViewEdits;
	/** Holds the text to show in place of the one the files make: the reader's own, typed over it. */
	typed?: string;
	/** Holds the open file's text whose unsaved changes the reader let go already, not to ask about them twice. */
	left?: string;
}

/** Describes what the page does around an open: bring the document into view, read its text. */
export interface OpenDocumentHost {
	/** Brings the document just opened into view, and makes it what the reader is at. */
	opened(): void;
	/** Reads the document's text at once: on opening, and when its file was read again. */
	read(): void;
	/** Gives the locale numbers and lists are written in, for a note about the files. */
	locale(): string | undefined;
	/** Asks whether to save the open file as UTF-8 (FileOnDiskHost.askUtf8). */
	askUtf8(q: Unfit): Promise<boolean>;
	/** Asks what to do with the changes to `file` that aren't saved: true saves them, 'other' drops them, false stays. */
	askToSave(file: string): Promise<Answer>;
}

/** Names where an example's options, as this browser changed them, are kept: they come back with it. */
const exampleOptionsKey = (id: string) => `arbitrary-ui:example-aui:${id}`;

/**
 * Returns an example's text as the editor will hold it: without a byte-order mark (a spreadsheet's CSV
 * starts with one), which the editor drops, so the example would read as edited away.
 */
const editorText = (s: string) => s.replace(/^\uFEFF/, '');

/** Holds what an example opens with: its text, the files beside it, and the options this browser kept for it. */
function exampleContent(
	l: LoadedExample,
	e: Example,
	imageAnswers: WebImageAnswers
): ShownInit {
	const body = editorText(l.text);
	const auiText = load(exampleOptionsKey(e.id)) || l.auiText;
	return {
		exampleId: e.id,
		besideExample: e,
		...contentOf({ ...l, text: body, auiText }, { imageAnswers }),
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
	loneDataFile(read) ? read : allWhole(read, locale);

/** Reads whole each file read in part. */
const allWhole = (read: ReadFile[], locale: string | undefined) =>
	Promise.all(
		read.map((f) =>
			f.part && f.file
				? readFile(f.file, undefined, locale, { whole: true })
				: f
		)
	);

/** Lists the texts a document holds, to tell whether the reader typed in one of them. */
const textsOf = (doc: ShownDoc) => [
	doc.text,
	...SIDECARS.map((kind) => doc.written[kind])
];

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
	/** Says the app picked that example itself: the visit starts on it, or its folder opens with it. */
	#pickedByApp = $state(false);
	/** Holds the documents of files compared that a jump left; a history entry names one by its place, from 1. */
	#kept: ShownDoc[] = [];

	/**
	 * Holds the reader's answers on the images from the web of each document that can be opened again (a
	 * file, an example, remembered files compared), until the page is left: going back doesn't ask twice.
	 */
	// Not state: read once as a document opens.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	#imageAnswers = new Map<string, WebImageAnswers>();

	/**
	 * Holds what is written on each single file opened, by its id, and what the files beside it hold of that: what no file
	 * holds yet is there again as the file opens again on this visit, by itself or from its folder (`at`).
	 */
	// Not state: read as a document opens, and as the page is left.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	#onFiles = new Map<
		string,
		Pick<ShownDoc, 'written' | 'asRead'> & { at: Current }
	>();
	/** Counts the files asked for, so one found late doesn't open over the next. */
	#loads = 0;

	/** Holds what the pasted text `over` took the place of (before). */
	#before = $state.raw<{
		doc: ShownDoc;
		over: ShownDoc;
		was: 'text' | 'comparison';
	}>();
	/** Holds the document that waits for the other side of a comparison; another shown in its place ends the wait. */
	#waitsFor = $state.raw<ShownDoc>();

	/**
	 * Holds the document the visit itself last showed, with what it held then: what it starts on, then what
	 * it brings back.
	 */
	#visit!: { doc: ShownDoc; texts: string[] };
	/** Counts what the reader asked to open and is still being read. */
	#asked = 0;

	/** Starts on `init`, what the last visit left or nothing. */
	constructor(ctx: ShownContext, host: OpenDocumentHost, init: ShownInit = {}) {
		this.#ctx = ctx;
		this.#ws = ctx.ws;
		this.#host = host;
		this.shown = new ShownDoc(ctx, init);
		this.#showsForVisit();
		this.onDisk = new FileOnDisk(ctx.ws, {
			text: () => this.shown.text,
			show: (d) => this.reread(d),
			showBeside: (d) => this.#takeBeside(d),
			saved: (text) => (this.shown.text = text),
			wrote: (text) => this.#dataSaved(text),
			askUtf8: (q) => host.askUtf8(q),
			guessed: (files) => (this.shown.guessed = files)
		});
		// Options and CSS are small and edited in short bursts; a short pause keeps typing smooth.
		for (const kind of SIDECARS)
			debounced(
				() => this.shown.written[kind],
				200,
				() => this.#put(kind)
			);
		debounced(
			() => ({ awaited: this.shown.awaited, kept: writtenToKeep(this.shown) }),
			200,
			({ awaited, kept }) => {
				if (!awaited) keep(KEPT_WRITTEN, kept);
			}
		);
		// Kept again as what it is changes: a remembered file opened over the text, or a name given to it.
		$effect(() => {
			const s = this.shown;
			void [s.fromRemembered, s.editedFrom, s.openedData];
			untrack(() => this.#keepText());
		});
		// A file deleted here, or the folder it is in forgotten, closes with it.
		ctx.ws.onClosed(() => {
			for (const [id, { written }] of this.#onFiles)
				if (written === this.shown.written) this.#onFiles.delete(id);
			this.close();
		});
		// Files compared together close when one of them, or the folder it is in, is forgotten.
		ctx.ws.onForgotten((id) => {
			this.#onFiles.delete(id);
			if (this.shown.remembered.some((c) => c.id === id)) this.close();
		});
	}

	/** Says an example was asked for and hasn't shown yet. */
	get examplePending() {
		return !!this.#examplePicked;
	}

	/** Says the app is opening an example by itself, as part of what the reader did before. */
	get exampleArriving() {
		return this.examplePending && this.#pickedByApp;
	}

	/** Remembers the document shown as the visit's own. */
	#showsForVisit() {
		this.#visit = { doc: this.shown, texts: textsOf(this.shown) };
	}

	/**
	 * Says the visit may still show something by itself. Not once the reader opened, pasted or typed
	 * something, or waits for it to open: that stays, whatever the visit still had on its way.
	 */
	get leftToVisit() {
		const { doc, texts } = this.#visit;
		return (
			!this.#asked
			&& !this.waiting
			&& this.shown === doc
			&& textsOf(doc).every((text, i) => text === texts[i])
		);
	}

	/** Runs `open`, something the reader asked for: until it is done, the visit opens nothing by itself. */
	async #forReader<T>(open: () => Promise<T>): Promise<T> {
		this.#asked++;
		try {
			return await open();
		} finally {
			this.#asked--;
		}
	}

	/**
	 * Puts `next` in place of the document shown. `fromDisk`: the file `ws.load` just made the open
	 * one, else no file is. `shows`: brings it into view, as opening one does.
	 */
	#replace(next: ShownDoc, how: { fromDisk?: Loaded; shows?: boolean } = {}) {
		this.#before = undefined;
		// Whatever opens now wins over an example still loading.
		this.#examplePicked = '';
		if (!how.fromDisk) {
			this.#putAll();
			this.#ws.current = undefined;
		}
		this.onDisk.forget();
		if (how.fromDisk) this.onDisk.read(how.fromDisk);
		this.#ctx.parsed.opened();
		this.shown = next;
		this.#host.read();
		if (how.shows !== false) this.#host.opened();
	}

	/**
	 * Tells whether leaving the document would lose something: changes to the open file that aren't saved, or text
	 * typed in a field still open on the page. `left`: the text whose changes the reader let go already.
	 */
	#unsaved(left?: string): boolean {
		return typedUnwritten() || (this.onDisk.dirty && this.shown.text !== left);
	}

	/**
	 * Asks about the open file's changes that aren't saved, before another document takes its place. True
	 * where they are saved now, or may go; false to stay on the file, also where saving failed. What is typed in an
	 * open field is written into the text first, and is one of those changes. Ask only where something is
	 * `#unsaved`: without an `await` in between, what opens shows at once.
	 */
	async #mayLeave(): Promise<boolean> {
		const written = await writeTyped();
		// A text no file holds has nothing to save it to: only one its field can't write keeps the reader there.
		if (!this.#ws.current) return written;
		if (written && !this.onDisk.dirty) return true;
		const answer = await this.#host.askToSave(this.shown.currentName ?? '');
		if (answer !== true) return answer === 'other';
		await this.onDisk.save();
		return written && !this.onDisk.dirty;
	}

	/**
	 * Asks about the open file's changes that aren't saved before it closes: with the file or folder `id`, or
	 * whatever is open. False to stay on it, and leave everything as it is.
	 */
	async mayClose(id?: string): Promise<boolean> {
		const goes = id === undefined || this.#ws.current?.id === id;
		return !goes || !this.#unsaved() || this.#mayLeave();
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

	/** Has the preview follow the tab of `kind`, and puts what it holds where it goes: beside the open file, or with its example. */
	#put(kind: Sidecar) {
		const s = this.shown;
		if (kind === 'aui') this.#settleOwed();
		s.apply();
		if (this.#ws.current) {
			inBackground(this.#writeBeside(kind));
		} else if (
			kind === 'aui'
			&& s.exampleId
			&& s.exampleOptions !== undefined
		) {
			const key = exampleOptionsKey(s.exampleId);
			if (s.exampleChanged) save(key, s.written.aui);
			else remove(key);
		}
	}

	/** Writes what the tab of `kind` holds beside the open file. Half-typed JSON isn't: it would break what reads the file. */
	async #writeBeside(kind: Sidecar) {
		const src = this.shown.written[kind];
		if (fitsBeside(kind, src)) await this.onDisk.saveBeside(kind, src);
	}

	/**
	 * Follows a column or a markdown block renamed in `doc` through its options: with the save of a file on disk, or at
	 * once where the app keeps the data and its options itself.
	 */
	renamed(doc: ShownDoc, r: Renamed, line: RenamedLine) {
		doc.renamed(r, line);
		if (doc !== this.shown || this.#ws.current) return;
		// Edited away from its example first: the options kept for that go by its own names.
		this.typed();
		this.#sayUnfollowed(doc.settle(doc.text), 'invalid');
		// Both texts are kept as one: a reload in between would part them.
		if (!doc.awaited) keep(KEPT_WRITTEN, writtenToKeep(doc));
	}

	/** Has the aui file follow what the open file, just saved as `text`, has renamed. */
	async #dataSaved(text: string) {
		const s = this.shown;
		s.written.owed = s.waiting(text).renames.length ? text : undefined;
		if (s.written.owed === undefined) return;
		// One that can't be read now can't be written either, which is said below.
		await this.#takeAuiOnDisk().catch(console.error);
		// Another document opened meanwhile: this one's options went to the file as it was left.
		if (s !== this.shown) return;
		const { renames } = followed(s.written.aui, s.waiting(text));
		const unfollowed = this.#settleOwed();
		if (s.written.owed !== undefined) {
			this.#sayUnfollowed(unfollowed, 'invalid');
			return;
		}
		if (!renames.length) return;
		const saved = await this.#writeBeside('aui').then(
			// Options that no file holds yet wait for one to be picked.
			() => !this.onDisk.needsPick.aui || !s.asRead.aui.trim(),
			(e: unknown) => {
				console.error(e);
				return false;
			}
		);
		if (!saved) this.#sayUnfollowed(renames, 'unsaved');
	}

	/** Has the options follow what the data has renamed and saved, once they read and no other program's text is in question. */
	#settleOwed(): Renamed[] {
		const s = this.shown;
		if (
			s.written.owed === undefined
			|| this.onDisk.besideConflicts.aui !== undefined
		)
			return [];
		return s.settle(s.written.owed);
	}

	/** Says which options don't apply to what was renamed: the aui file doesn't read, or can't be saved. */
	#sayUnfollowed(renames: readonly Renamed[], why: 'invalid' | 'unsaved') {
		if (!renames.length) return;
		const name = this.shown.auiName;
		const words = renames.map(({ kind, from, to }) =>
			t(why === 'invalid' ? 'app.renameAuiInvalid' : 'app.renameAuiNotSaved', {
				kind,
				name,
				from,
				to
			})
		);
		toast(words.join(' '), undefined, { ms: 12000, tone: 'warn' });
	}

	/** Puts away what was typed and still waits for a pause in typing, before another document takes this one's place. */
	#putAll() {
		SIDECARS.forEach((kind) => this.#put(kind));
	}

	/** Goes on with the text as typed, once typing pauses: an example changed is no longer it, and the next visit gets it. */
	typed() {
		const s = this.shown;
		// An undo takes a rename back too.
		if (this.#ws.current) s.applyOptions();
		else s.settle(s.text);
		if (s.text) s.awaited = false;
		if (s.loadedText !== undefined && s.text !== s.loadedText) {
			s.editedFrom ??= s.exampleFileName;
			s.exampleId = '';
		}
		this.#keepText();
	}

	/** Keeps the shown text for the next visit with the name it reads as, or drops what was kept. */
	#keepText() {
		// The stand-in for a file on its way: what the last visit kept stays.
		if (this.shown.awaited) return;
		const { text, aboutOpened, fromRemembered, comparison, openedAs } =
			this.shown;
		const name = this.shown.editedFrom ?? this.shown.openedData?.name;
		keepText(
			toKeep({ text, aboutOpened, fromRemembered, comparison, name, openedAs })
		);
	}

	/** Puts the example's own options back, the reader's choices in the view gone. */
	resetExample() {
		const { written, exampleOptions } = this.shown;
		if (exampleOptions === undefined) return;
		written.aui = exampleOptions;
		written.viewEdits.discard();
		this.#put('aui');
	}

	/**
	 * Keeps what the reader changed in the view in the options' text, which goes on as typing does. An option
	 * a folder's `aui.json` set (`sources`) goes back into it. A comparison's go to its rules file. `ask`,
	 * from a click, asks where that is, or the aui file, and for leave to write it. While the data has a rename not saved,
	 * the options stay under the old name too: the change may still be dropped.
	 */
	saveView(edits: AuiEdit[], sources: AuiSources, ask: boolean) {
		const s = this.shown;
		if (s.comparing) {
			inBackground(this.#saveRules(s, edits, ask));
			return;
		}
		const { own, folders } = routedEdits(edits, sources);
		if (own.length || (ask && this.optionsWait))
			inBackground(this.#saveOwn(s, own, ask));
		for (const [file, into] of folders)
			inBackground(this.#saveFolderEdits(s, file, into));
	}

	/**
	 * Tells that the options are in no file: the open file's aui file has no place, may not be written, or says something
	 * else; a comparison's hold what was typed since its rules file was read or written.
	 */
	get optionsWait(): boolean {
		const s = this.shown;
		if (s.comparing) return s.changesWait || s.written.aui !== s.rulesText;
		return (
			!!this.onDisk.needsPick.aui
			|| this.onDisk.besideConflicts.aui !== undefined
		);
	}

	/**
	 * Puts the view's changes into the options of `doc`, and with `ask` into its aui file. Where that has no place, they
	 * stay changes to the view, unsaved. The place comes first: a file found there has options the changes go into.
	 */
	async #saveOwn(doc: ShownDoc, edits: AuiEdit[], ask: boolean) {
		const toFile = ask && !!this.#ws.current;
		if (toFile && !(await this.#ws.placeBesideOpen('aui'))) return;
		if (doc !== this.shown) return;
		await this.#editOptions((text) => {
			const waiting = { ...doc.waiting(doc.text), every: true };
			return editAui(followed(text, waiting).text, edits);
		});
		if (toFile && doc === this.shown) await this.#writeBeside('aui');
	}

	/**
	 * Puts what the reader set in the comparison `doc`, in the view and in the options' tab, into its rules file: one file
	 * keeps the rules of many. Where nothing is written, the changes stay as they are, unsaved.
	 */
	async #saveRules(doc: ShownDoc, edits: AuiEdit[], ask: boolean) {
		const { written } = doc;
		const typed = written.aui;
		const all = [...auiChanges(doc.rulesText, typed), ...edits];
		if (!all.length) return;
		doc.rulesWait = true;
		const r = await this.#ws.saveComparisonRules(doc.compared, all, ask);
		if (r && 'written' in r) {
			doc.rulesWait = false;
			written.rulesName = r.written;
			written.rulesSaved = editAui(typed, edits);
			// Typed on meanwhile: that stays, to be saved next.
			if (written.aui === typed) written.aui = written.rulesSaved;
		} else if (r)
			toast(
				'invalid' in r
					? t('app.saveViewInvalid', { file: r.invalid })
					: t('app.rulesFileOwned', { name: r.ownAui, data: r.of }),
				undefined,
				{ tone: 'warn' }
			);
	}

	/** Writes edits into the folder's `aui.json` they came from, as it is on disk now, and shows it. */
	async #saveFolderEdits(doc: ShownDoc, file: string, edits: AuiEdit[]) {
		const isIt = (f: FolderAui) => (f.path || FOLDER_AUI) === file;
		const { folderAui } = doc.auiAround;
		const read = folderAui?.find(isIt)?.text;
		if (read === undefined) return;
		const saved = await this.#ws.editFolderAui(edits, read);
		if ('refused' in saved) {
			toast(
				saved.refused === 'folder'
					? t('app.folderAuiNotSaved', { file })
					: t('app.folderAuiChanged', { file }),
				undefined,
				{ tone: 'error' }
			);
			return;
		}
		doc.auiAround = {
			...doc.auiAround,
			folderAui: doc.auiAround.folderAui?.map((f) =>
				isIt(f) ? { ...f, text: saved.written } : f
			)
		};
	}

	/**
	 * Changes the options' text by `edit`, as the aui file is on disk now: what another program wrote
	 * there since it was read comes in first. Not over options typed here that the file lacks, nor from a
	 * file that doesn't read: writing them asks the reader which stays (FileOnDisk.besideConflicts).
	 */
	async #editOptions(edit: (text: string) => string) {
		const s = this.shown;
		if (this.#ws.current) await this.#takeAuiOnDisk();
		s.written.aui = edit(s.written.aui);
	}

	/** Takes the open file's aui file as it is on disk now; where the tab holds options of its own too, the reader picks. */
	async #takeAuiOnDisk() {
		const s = this.shown;
		const now = await this.#ws.besideNow('aui');
		if (now === undefined || s !== this.shown || now === s.asRead.aui) return;
		if (s.written.aui !== s.asRead.aui) {
			if (now !== s.written.aui) this.onDisk.besideConflicts.aui = now;
		} else if (editableAui(now)) s.written.aui = s.asRead.aui = now;
	}

	/** Ends a conflict over the file `kind` beside the data: with the reader's text written over the one there, or that one shown. */
	async settleBeside(kind: Sidecar, choice: 'mine' | 'theirs') {
		const theirs = this.onDisk.besideConflicts[kind];
		if (theirs === undefined) return;
		const { written, asRead } = this.shown;
		if (choice === 'mine' && fitsBeside(kind, written[kind])) {
			await this.onDisk.saveBeside(kind, written[kind], theirs);
			this.#put(kind);
			return;
		}
		this.onDisk.besideConflicts[kind] = undefined;
		// Half-typed JSON goes over theirs once it reads.
		asRead[kind] = theirs;
		if (choice === 'mine') return;
		written[kind] = theirs;
		// The files a schema names, as they are now.
		this.#ws.readBesideAnew();
	}

	/**
	 * Opens a file from disk, with the options and CSS beside it; false where it couldn't be read, undefined
	 * where the reader stays on the open one, whose changes aren't saved.
	 */
	openFile(
		at: Current,
		extra: Pick<ShownInit, 'linkedHeading'> = {}
	): Promise<boolean | undefined> {
		return this.#forReader(async () => {
			if (this.#unsaved() && !(await this.#mayLeave())) return undefined;
			if (this.waiting) return this.#compareWithPicked([at]);
			return this.#load(at, extra);
		});
	}

	/**
	 * Opens the file `at` that the text of `doc` was just saved as. What the reader wrote on the text goes along, as if
	 * written on the file a moment ago: beside it only once they save it there.
	 */
	openSaved(at: Current, doc: ShownDoc) {
		return this.#forReader(async () => {
			if (this.#unsaved() && !(await this.#mayLeave())) return;
			// The same document, now a file: not the other side it may wait for.
			const { waiting } = this;
			const opened = await this.#load(at, {}, undefined, doc.written);
			if (opened && waiting) this.startCompare();
		});
	}

	/**
	 * Opens a file for the visit itself: the one its address names, or the one shown last. Not once the
	 * reader did something (leftToVisit), be it while the file is read. False where it couldn't be read.
	 */
	async bringBack(at: Current): Promise<boolean> {
		if (!this.leftToVisit) return false;
		const opened = await this.#load(at, {}, () => this.leftToVisit);
		if (opened) this.#showsForVisit();
		return opened;
	}

	/** Reads a file and shows it, where `wanted` still says so once it is read, with what is `written` on it already. */
	async #load(
		at: Current,
		extra: Pick<ShownInit, 'linkedHeading'>,
		wanted?: () => boolean,
		written?: Written
	): Promise<boolean> {
		const n = ++this.#loads;
		// Found before the file is the workspace's open one: what is typed meanwhile still goes beside the one that shows.
		const id = await this.#ws.singleOf(at, this.#onFiles.keys());
		if (n !== this.#loads) return false;
		const d = await this.#ws.load(at, () => this.#putAll(), wanted);
		if (!d) return false;
		const asRead = this.#ws.asRead!;
		const kept = id === undefined ? undefined : this.#unsavedOn(id, at, d);
		const next = this.#make({
			...contentOf(d, {
				...(kept && writtenOver(kept, asRead)),
				imageAnswers: this.#answersFor([at]),
				...(written && writtenOver(written, asRead))
			}),
			asRead,
			skippedFiles: d.unreadable ?? [],
			guessed: d.file && uncertain(d.file.decoded) ? [d.file] : [],
			...extra
		});
		next.readFromBytes(d.file);
		if (id !== undefined)
			this.#onFiles.set(id, { at, written: next.written, asRead });
		this.#replace(next, { fromDisk: d });
		return true;
	}

	/** Gives what was written on the single file `id` when it showed last that no file beside `at`, read now as `d`, holds. */
	#unsavedOn(id: string, at: Current, d: Loaded): Written | undefined {
		const last = this.#onFiles.get(id);
		if (!last) return undefined;
		const own = { ...last.written };
		// What was written beside it in its folder isn't known where it opens by itself.
		if (at.path !== undefined || last.at.path === undefined)
			for (const kind of SIDECARS)
				if (own[kind] === last.asRead[kind]) own[kind] = '';
		// With an aui file to go into, changes to the view last until another document opens.
		if (d.auiText !== undefined) own.viewEdits = new ViewEdits();
		return own;
	}

	/** Tells whether options, CSS or a schema of a single file opened on this visit are in no file yet. */
	get unsavedBeside(): boolean {
		return [...this.#onFiles.values()].some(({ written, asRead }) =>
			SIDECARS.some((kind) => written[kind] !== asRead[kind])
		);
	}

	/** Shows the open file as read from disk again, when it changed there: the same document. */
	reread(d: Loaded) {
		const s = this.shown;
		s.readFromBytes(d.file);
		s.guessed = d.file && uncertain(d.file.decoded) ? [d.file] : [];
		this.onDisk.read(d);
		s.text = s.arrived = d.text;
		this.#takeBeside(d);
		this.#host.read();
	}

	/**
	 * Shows the files beside the open one as read again: the data isn't read again for them. A file another
	 * program changed while its tab holds what no file does waits for the reader to pick; one it deleted is
	 * written again from the tab.
	 */
	#takeBeside(d: Loaded) {
		const s = this.shown;
		const there = { aui: d.auiText, css: d.css, schema: d.schema };
		for (const kind of SIDECARS) {
			const theirs = there[kind];
			const known = [undefined, s.asRead[kind], s.written[kind]];
			const typed = s.written[kind] !== s.asRead[kind];
			this.onDisk.besideConflicts[kind] =
				typed && !known.includes(theirs) ? theirs : undefined;
		}
		const now = contentOf(d);
		if (stringify(now.auiAround) !== stringify(s.auiAround))
			s.auiAround = now.auiAround;
		s.readBesideAgain(now);
	}

	/**
	 * Shows files opened or dropped together, as filesToShow decides; where none reads, says why and
	 * leaves what shows. `remembered`: those the browser remembers; `compared`: where they are compared by their
	 * rules file. `again`:
	 * the document they show already, read again: what the reader wrote on it goes along.
	 */
	async openRead(
		read: ReadFile[],
		unreadable: SkippedFile[] = [],
		folder?: string,
		folderAui?: FolderAui[],
		how: OpenedHow = {}
	): Promise<boolean> {
		const files = { read, unreadable, folder, folderAui };
		return this.waiting && !how.again
			? this.#compareWith([{ ...files, remembered: how.remembered }], how.left)
			: this.#openRead(files, how);
	}

	async #openRead(
		filesRead: FilesRead,
		{
			again,
			compared,
			remembered = compared,
			sides = again?.sides,
			onlyCompared,
			viewEdits,
			typed,
			left
		}: OpenedHow = {}
	): Promise<boolean> {
		const { read, unreadable, folder, folderAui, inOrder } = filesRead;
		const s = filesToShow(read, unreadable, folder, folderAui, { inOrder });
		// Opened as what their bytes are, not their names: said, so a wrong name gets fixed.
		if (s.misnamed.length)
			toast(
				t('app.misnamed', {
					names: formatList(this.#host.locale(), 'conjunction', s.misnamed)
				}),
				undefined,
				{ tone: 'warn' }
			);
		if (!('content' in s) || (onlyCompared && !s.comparison)) {
			// Nothing left out with a reason, and nothing compared: the file picked as the other side
			// is the CSS or schema of the one shown.
			if (onlyCompared && !s.skipped?.length)
				toast(t('app.notCompared'), undefined, { tone: 'warn' });
			if (s.skipped) this.shown.skippedFiles = s.skipped;
			return false;
		}
		if (this.#unsaved(left) && !(await this.#mayLeave())) return false;
		again?.readBesideAgain(contentOf(s.content));
		const written = again?.written ?? {
			...(compared && { imageAnswers: this.#answersFor(compared) }),
			...(viewEdits && { viewEdits })
		};
		const next = this.#make({
			...contentOf(s.content, written),
			compared: again?.compared ?? compared ?? [],
			remembered: again?.remembered ?? remembered ?? [],
			filesRead,
			sides,
			opened: s.opened,
			openedFolder: s.openedFolder,
			openedName: s.openedName,
			guessed: s.guessed,
			skippedFiles: s.skipped,
			comparedProblems: s.comparedProblems,
			openedAuiName: s.auiName,
			rulesFrom: s.rules,
			tokens: s.tokens,
			comparison: s.comparison,
			aboutOpened: s.aboutOpened
		});
		// One file read from its bytes shows as its value and keeps what it states, its aui file
		// beside it or not; files compared together don't.
		const lone = loneDataFile(read);
		if (lone) next.readFromBytes(lone, s.content.text);
		if (typed !== undefined) next.text = next.arrived = typed;
		this.#kept = this.#kept.map((doc) => (doc === again ? next : doc));
		this.#replace(next, { shows: !again });
		return true;
	}

	/**
	 * Opens files picked or dropped once (Open files…): one as itself, several together. `gone`: those of
	 * them the browser couldn't hand over, to be said.
	 */
	openFiles(
		list: FileList | File[],
		folder?: string,
		gone: SkippedFile[] = []
	) {
		return this.#forReader(async () => {
			const locale = this.#ws.textLocale;
			const { read, unreadable } = await readFiles(list, locale);
			await this.openRead(
				await wholeWhenTogether(read, locale),
				[...gone, ...unreadable],
				folder
			);
		});
	}

	/**
	 * Opens remembered files: one as itself, several together, compared by their rules file unless
	 * `rules` is false (files dropped).
	 */
	openRemembered(picked: Current[], { rules = true } = {}) {
		return this.#forReader(() => this.#openPicked(picked, rules));
	}

	async #openPicked(picked: Current[], rules: boolean) {
		if (picked.length === 1) {
			await this.openFile(picked[0]);
			return;
		}
		if (!picked.length) return;
		// Asked before the files are read: one saved at the answer is then read as saved.
		if (this.#unsaved() && !(await this.#mayLeave())) return;
		if (this.waiting) {
			await this.#compareWithPicked(picked);
			return;
		}
		const was = this.shown;
		const left = was.text;
		const { read, unreadable } = await this.#ws.readFiles(picked);
		const whole = await wholeWhenTogether(read, this.#ws.textLocale);
		// Something else opened while these were read: it stays.
		if (this.shown !== was) return;
		await this.openRead(whole, unreadable, undefined, undefined, {
			remembered: picked,
			...(rules && { compared: picked }),
			left
		});
	}

	/**
	 * Shows text pasted or handed over. `name`, the one the extension read it as (`clippy.toml`), reads
	 * it the same way: as TOML, markdown, YAML.
	 */
	async openText(text: string, name?: string) {
		if (!this.waiting && this.#unsaved() && !(await this.#mayLeave())) return;
		const next = this.#make({
			...contentOf({ text }),
			...(name && { editedFrom: name }),
			pasted: true
		});
		if (this.waiting) {
			await this.#compareWith([await sideOfText(next)]);
			return;
		}
		const was = this.shown;
		const kind = this.#kindShown();
		this.#replace(next);
		if (was.sides) this.#before = { doc: was, over: next, was: 'comparison' };
		else if (
			was.pasted
			&& kind
			&& kind === this.#kindShown()
			&& was.text.trim() !== text.trim()
		)
			this.#before = { doc: was, over: next, was: 'text' };
	}

	/** Tells what kind of data the document shown is, for comparing; undefined for one that doesn't read. */
	#kindShown() {
		const { error, value } = this.#ctx.parsed;
		return error ? undefined : kindOf(value);
	}

	/**
	 * Says what the text just pasted took the place of, while it shows: a text of the same kind that no file
	 * holds either, or a comparison with one. Nothing else could bring it back.
	 */
	get before(): 'text' | 'comparison' | undefined {
		return this.#before?.over === this.shown ? this.#before.was : undefined;
	}

	/** Compares the text shown with the one pasted before it, or goes back to the comparison before it. */
	async takeBefore() {
		const before = this.#before;
		if (!before || before.over !== this.shown) return;
		if (this.#unsaved() && !(await this.#mayLeave())) return;
		if (before.was === 'comparison') {
			this.#replace(before.doc);
			return;
		}
		const { doc, over } = before;
		const sides = await Promise.all([doc, over].map(sideOfText));
		if (this.shown === over) await this.compare(sides);
	}

	/** Lets go of what the text shown took the place of. */
	dismissBefore() {
		this.#before = undefined;
	}

	/** Waits for the other side of a comparison with the document shown: the next text or file opened is it. */
	startCompare() {
		this.#waitsFor = this.shown;
	}

	/** Stops waiting for the other side: what opens next opens as itself. */
	cancelCompare() {
		this.#waitsFor = undefined;
	}

	/** Says what opens next is compared with the document shown (startCompare). */
	get waiting() {
		return this.#waitsFor === this.shown;
	}

	/** Reads a remembered file as a side of a comparison. */
	async #sideOf(at: Current): Promise<SideFiles> {
		return { ...(await this.#ws.readOne(at)), remembered: [at] };
	}

	/** Compares the document shown with remembered files. What is typed in it while they are read is asked about. */
	async #compareWithPicked(picked: Current[]): Promise<boolean> {
		const { shown } = this;
		const left = shown.text;
		const sides = await Promise.all(picked.map((at) => this.#sideOf(at)));
		return this.shown === shown && this.#compareWith(sides, left);
	}

	/** Compares the document shown with `others`. `left`: as OpenedHow has it. */
	async #compareWith(others: SideFiles[], left?: string): Promise<boolean> {
		// Canceled, or something else opened, while the other side was read.
		if (!this.waiting) return false;
		const doc = this.shown;
		if (this.#unsaved(left) && !(await this.#mayLeave())) return false;
		const given = doc.text;
		const at = this.#ws.current;
		const onDisk = at && (await this.#sideOf(at));
		const first = await sideOfShown(doc, onDisk);
		// The same may have happened while this side was: another may wait for a side of its own by now.
		if (!this.waiting || this.shown !== doc) return false;
		return this.compare([first, ...others], given);
	}

	/**
	 * Compares `sides` in their order, as files opened together are. Where one is a text without a file,
	 * each is named by `sideNames`, for the reader to change; files alone are named as files compared are,
	 * and by their rules file. What can't be compared leaves what shows, and says why. `left`: as OpenedHow
	 * has it.
	 */
	async compare(sides: SideFiles[], left?: string): Promise<boolean> {
		const whole = await Promise.all(
			sides.map(async (s) => ({
				...s,
				read: await allWhole(s.read, this.#ws.textLocale)
			}))
		);
		const keys = whole.some((s) => isUnnamed(s.doc))
			? sideNames(whole)
			: undefined;
		const remembered = whole.flatMap((s) => s.remembered ?? []);
		// Single files each: only those have a rules file (Workspace.rulesFor).
		const byRules =
			!keys
			&& remembered.length === dataOf(whole).length
			&& remembered.every((at) => at.path === undefined);
		const rules = byRules ? await this.#ws.readRules(remembered) : undefined;
		return this.#openRead(
			{
				read: [...filesOf(whole, keys), ...(rules?.read ?? [])],
				unreadable: [
					...whole.flatMap((s) => s.unreadable ?? []),
					...(rules?.unreadable ?? [])
				],
				folderAui: whole.flatMap((s) => s.folderAui ?? []),
				inOrder: true
			},
			{
				remembered,
				...(byRules && { compared: remembered }),
				...(keys && {
					sides: dataOf(whole).map(({ side }, i) => ({
						key: keys[i],
						doc: side.doc,
						...(side.remembered?.length === 1 && {
							remembered: side.remembered[0]
						})
					}))
				}),
				onlyCompared: true,
				left
			}
		);
	}

	/**
	 * Opens the comparison shown last again for the visit itself, as bringBack does a file. False where one of its
	 * files couldn't be read.
	 */
	async bringBackComparison(kept: KeptComparison): Promise<boolean> {
		const wanted = () => this.leftToVisit;
		if (!wanted()) return false;
		const opened = await this.#openKept(kept, wanted);
		if (opened) this.#showsForVisit();
		return opened;
	}

	/** Opens the comparison shown last again, from the reader's click. */
	openKeptComparison(kept: KeptComparison): Promise<boolean> {
		return this.#forReader(() => this.#openKept(kept, () => true));
	}

	async #openKept(
		{ files, inOrder, byRules, viewEdits }: KeptComparison,
		wanted: () => boolean
	): Promise<boolean> {
		const sides = await Promise.all(
			files.map(async (at) => {
				const side = await this.#sideOf(at);
				return {
					...side,
					read: await allWhole(side.read, this.#ws.textLocale)
				};
			})
		);
		const rules = byRules ? await this.#ws.readRules(files) : undefined;
		// One gone since makes another comparison of the rest.
		if (dataOf(sides).length !== files.length || !wanted()) return false;
		const read = inOrder
			? filesOf(sides, undefined)
			: sides.flatMap((s) => s.read);
		return this.#openRead(
			{
				read: [...read, ...(rules?.read ?? [])],
				unreadable: [
					...sides.flatMap((s) => s.unreadable ?? []),
					...(rules?.unreadable ?? [])
				],
				// Two files of a folder each bring its `aui.json`.
				folderAui: sides
					.flatMap((s) => s.folderAui ?? [])
					.filter((a, i, all) => all.findIndex((b) => b.path === a.path) === i),
				inOrder
			},
			{
				remembered: files,
				...(byRules && { compared: files }),
				onlyCompared: true,
				viewEdits: new ViewEdits(viewEdits)
			}
		);
	}

	/** Says what is wrong with `name` for a side of the comparison shown; undefined where it can have it. */
	sideNameProblem(side: Side, name: string) {
		const { sides = [], filesRead, text } = this.shown;
		return sideNameProblem(name, side, {
			sides,
			read: filesRead?.read ?? [],
			keys: rootKeysIn(text).map((k) => k.key)
		});
	}

	/**
	 * Names a side of the comparison shown `name`, wherever its name shows: the same comparison, with what the
	 * reader wrote on it and chose in the view, which follow the side to its new name. A text typed over
	 * stays as typed, the side's key renamed in it.
	 */
	async renameSide(side: Side, name: string) {
		const was = this.shown;
		const files = was.filesRead;
		const data = files?.read.find((f) => f.key === side.key);
		if (!files || !data || name === side.key) return;
		const { written } = was;
		written.aui = renameSideInAui(written.aui, side.key, name);
		written.viewEdits.choices.renameSide(side.key, name);
		if (side.doc) side.doc.sideName = name;
		// The files as first read hold nothing typed since.
		const typed =
			was.text === was.comparison?.text
				? undefined
				: renameSideInText(was.text, side.key, name);
		await this.#openRead(
			{ ...files, read: namedAs(files.read, data, name) },
			{
				again: was,
				sides: was.sides?.map((s) =>
					s.key === side.key ? { ...s, key: name } : s
				),
				typed
			}
		);
	}

	/** Opens a side of the comparison shown by itself: a text as it was left, a file from where it is. */
	async openSide(side: Side) {
		if (side.doc) {
			this.#replace(side.doc);
			return;
		}
		if (side.remembered) {
			await this.openFile(side.remembered);
			return;
		}
		const { read = [], folderAui } = this.shown.filesRead ?? {};
		const data = read.find((f) => f.key === side.key);
		if (!data) return;
		const beside: string[] = Object.values(sidecarNames(data.name));
		await this.openRead(
			[
				{ ...data, key: undefined },
				...read.filter((f) => beside.includes(f.name))
			],
			[],
			undefined,
			folderAui
		);
	}

	/**
	 * Shows the example once its files are loaded, its name and text together. Its name set first
	 * would have the text shown meanwhile, the last document's, read under it: a parse error for a
	 * frame. The last document stays until then. `byApp`: the reader didn't ask for this one.
	 */
	openExample(e: Example, byApp = false) {
		return this.#forReader(() => this.#openPickedExample(e, byApp));
	}

	async #openPickedExample(e: Example, byApp: boolean) {
		if (this.#unsaved() && !(await this.#mayLeave())) return;
		this.#examplePicked = e.id;
		this.#pickedByApp = byApp;
		let l: LoadedExample;
		try {
			l = await loadExample(e);
		} catch (err) {
			if (this.#dropPick(e)) sayExampleFailed(err);
			return;
		}
		if (this.#examplePicked !== e.id) return;
		this.#replace(
			this.#make(exampleContent(l, e, this.#answersFor({ example: e.id })))
		);
	}

	/** Ends the wait for `e`, which won't show; false where another was picked meanwhile. */
	#dropPick(e: Example): boolean {
		if (this.#examplePicked !== e.id) return false;
		this.#examplePicked = '';
		return true;
	}

	/**
	 * Loads the example the visit starts on. With `kept`, the text the last visit left shows, and the
	 * example is only what it is told apart from; else the example shows. Calls `ready` once it does,
	 * to bring it into view; not where something else opened meanwhile, or `wanted` says it no longer
	 * should.
	 */
	async startExample(
		e: Example,
		kept: boolean,
		wanted: () => boolean,
		ready: () => void
	) {
		this.#examplePicked = e.id;
		this.#pickedByApp = true;
		let l: LoadedExample;
		try {
			l = await loadExample(e);
		} catch (err) {
			this.#dropPick(e);
			throw err;
		}
		// A file from disk opened meanwhile, from the last visit, or the extension handed one over;
		// or another example, picked before this one loaded.
		// The text kept from it may be typed in by now: it is still told apart from the example.
		const here = kept ? this.shown === this.#visit.doc : this.leftToVisit;
		// Asked first: the wait ends also where the example isn't to show.
		if (!this.#dropPick(e) || !here || !wanted()) return;
		if (kept) {
			this.shown.loadedText = editorText(l.text);
			this.shown.exampleOptions = l.auiText;
		} else {
			this.#replace(
				this.#make(exampleContent(l, e, this.#answersFor({ example: e.id }))),
				{ shows: false }
			);
			this.#showsForVisit();
		}
		ready();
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
		const text = changedText(c, s.text);
		if (text === undefined) return t('table.editStale');
		s.text = text;
		this.#host.read();
		return undefined;
	}

	/** Shows what the visit starts with where the file its address names couldn't open. */
	showUnlinked(init: ShownInit) {
		this.#replace(this.#make(init), { shows: false });
		this.#showsForVisit();
	}

	/** Closes the document as everything is forgotten: what is in no file yet goes too. */
	closeAll() {
		this.close();
		this.#onFiles.clear();
	}

	/** Closes the document: nothing shows, and nothing of it is kept for the next visit. */
	close() {
		this.#replace(this.#make({}), { shows: false });
	}

	/**
	 * Reads a shown file again as another encoding: the same document, what the reader wrote beside it kept.
	 * Changes to its text can't be: they are asked about first.
	 */
	async readAs(name: string, encoding: string) {
		const was = this.shown;
		if (this.#ws.current) {
			if (this.#unsaved() && !(await this.#mayLeave())) return;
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
		await this.#openRead(
			{
				...files,
				read: files.read.map((f) => (f.name === name ? readAs(f, encoding) : f))
			},
			{ again: was }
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
	 * Keeps the document of files compared that shows, for Back to show again: in memory, as files dropped
	 * can't go into a history entry. Returns the number it is kept by; none where no files compared show.
	 */
	keepComparison(): number | undefined {
		const s = this.shown;
		if (!s.comparison || !s.filesRead) return undefined;
		if (!this.#kept.includes(s)) this.#kept.push(s);
		return this.#kept.indexOf(s) + 1;
	}

	/**
	 * Shows the files compared that a jump left (keepComparison) again, the same document, unless it still shows.
	 * `left`: as OpenedHow has it.
	 */
	async reopenComparison(id: number, left?: string) {
		const doc = this.#kept.at(id - 1);
		if (!doc || doc === this.shown) return;
		if (this.#unsaved(left) && !(await this.#mayLeave())) return;
		this.#replace(doc);
	}
}
