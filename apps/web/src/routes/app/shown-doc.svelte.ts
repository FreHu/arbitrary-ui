import type { Example } from '@arbitrary-ui/examples';
import { WebImageAnswers } from '@arbitrary-ui/viewer/render/web-images.svelte.ts';
import {
	auiReads,
	readAui,
	sameAui,
	type AuiOptions,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import { ViewEdits } from '@arbitrary-ui/viewer/document/view-edits.svelte.ts';
import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
import type { ReadFile } from '@arbitrary-ui/core/input/decode';
import type { Renamed } from '@arbitrary-ui/core/infer/aui-rename';
import { stringify } from '@arbitrary-ui/core/infer/json';
import {
	followed,
	RenamesMade,
	type RenamedLine,
	type ToFollow
} from '@arbitrary-ui/core/infer/waiting-renames';
import { baseName, fileStem } from '@arbitrary-ui/core/input/file-name';
import type { FolderAui } from '@arbitrary-ui/core/input/read-beside';
import type {
	RulesFrom,
	Together
} from '@arbitrary-ui/core/input/open-together';
import {
	FOLDER_AUI,
	dataFilesAmong,
	loneDataFile,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import {
	SIDECARS,
	textsBeside,
	type Current,
	type Sidecar,
	type Workspace
} from '#web/workspace/workspace.svelte.ts';
import type { Compared } from './exporting.svelte.ts';
import { namesTogether, type Content } from './files-to-show.ts';
import type { DocumentState } from '@arbitrary-ui/viewer/document/document-state.svelte.ts';
import type { FromBytes } from '@arbitrary-ui/viewer/document/read';
import type { Searchable } from '@arbitrary-ui/viewer/render/find/document-find.svelte.ts';
import type { Side } from './sides.ts';
import type { SchemaErrors } from '@arbitrary-ui/viewer/render/schema-index';

/** Holds the files opened or dropped together as read, to show them again (another encoding, Back). */
export interface FilesRead {
	read: ReadFile[];
	unreadable: SkippedFile[];
	folder?: string;
	folderAui?: FolderAui[];
	/** Compares them in this order, not by their names. */
	inOrder?: boolean;
}

/** Lends a document what it is named by: the workspace's open file, the examples, what its text reads as. */
export interface ShownContext {
	ws: Workspace;
	examples: readonly Example[];
	parsed: DocumentState;
}

/**
 * Holds what the reader wrote on a document beyond its data. It goes along whole wherever the document
 * shows again (another encoding, Back, the next visit, which gets its JSON), so what is added here does too.
 * Only the answers on images and the renames end with the visit (writtenToKeep).
 */
export interface Written extends Record<Sidecar, string> {
	/**
	 * Names where the schema was read, by path from the data's folder (unset, `name.schema.json`), and
	 * holds the files its `$ref`s reach, by path from its folder.
	 */
	schemaFrom: { path?: string; files: Record<string, string> };
	/** Names the aui file that keeps the comparison's rules, once Save view wrote it. */
	rulesName: string | undefined;
	/** Holds the options' text of a comparison as Save view last wrote it into that file; unset, as read (ShownDoc.asRead). */
	rulesSaved: string | undefined;
	/** Holds what the reader chose in the view (a sort, a hidden column, a mask) and those choices as edits for Save view. */
	viewEdits: ViewEdits;
	/** Holds the reader's answers to the offer to show its images from the web: another document asks again. */
	imageAnswers: WebImageAnswers;
	/** Remembers the columns and blocks renamed in the data, for its options to follow (ShownDoc.settle). */
	renames: RenamesMade;
	/** Holds the options' text as it last read: what shows while more of it is typed. */
	auiReadable: string;
	/** Holds the data's text as saved, where its options couldn't follow what it has renamed yet (ShownDoc.settle). */
	owed: string | undefined;
}

const nothingWritten = (): Written => ({
	aui: '',
	css: '',
	schema: '',
	schemaFrom: { files: {} },
	rulesName: undefined,
	rulesSaved: undefined,
	viewEdits: new ViewEdits(),
	imageAnswers: new WebImageAnswers(),
	renames: new RenamesMade(),
	auiReadable: '',
	owed: undefined
});

/** Names files opened by picking or dropping: as the header shows them, and as a title or an export is named. */
export interface OpenedAs {
	shown: string;
	title: string;
}

/** Lists what a document may start with; what it isn't given starts empty. */
export type ShownInit = Partial<
	Pick<
		ShownDoc,
		| 'text'
		| 'asRead'
		| 'auiAround'
		| 'arrived'
		| 'exampleOptions'
		| 'filesRead'
		| 'opened'
		| 'openedFolder'
		| 'openedName'
		| 'keptAs'
		| 'aboutOpened'
		| 'comparison'
		| 'compared'
		| 'remembered'
		| 'sides'
		| 'pasted'
		| 'awaited'
		| 'guessed'
		| 'exampleId'
		| 'editedFrom'
		| 'besideExample'
		| 'loadedText'
		| 'linkedHeading'
		| 'skippedFiles'
		| 'comparedProblems'
		| 'openedAuiName'
		| 'rulesFrom'
		| 'tokens'
		| 'fromBytes'
		| 'documentOptions'
		| 'partOf'
		| 'jumpedTo'
	>
> & { written?: Partial<Written> };

/** Holds what a document takes from `c`: its text and the files beside it, empty where it has none, under what is `written` already. */
export const contentOf = (c: Content, written?: Partial<Written>) => ({
	arrived: c.text,
	text: c.text,
	asRead: textsBeside(c),
	auiAround: {
		...(c.folderAui && { folderAui: c.folderAui }),
		...(c.compared && { compared: c.compared }),
		...(c.parts && { parts: c.parts }),
		...(c.stated && { stated: c.stated })
	},
	written: {
		...textsBeside(c),
		schemaFrom: { path: c.schemaPath, files: c.schemaFiles ?? {} },
		...written
	}
});

/**
 * Gives what is `written` on a text for the file it is saved as, whose files beside it hold `asRead`. One of them
 * stays where the text had none of its kind; another counts as not read, so nothing is written over it unasked. What
 * the file goes on with is its own: the text may still show, as a side of a comparison.
 */
export function writtenOver(
	written: Written,
	asRead: Record<Sidecar, string>
): Partial<Written> {
	const over: Partial<Written> = {
		...written,
		viewEdits: written.viewEdits.copy(),
		renames: written.renames.copy()
	};
	for (const kind of SIDECARS)
		if (written[kind].trim()) asRead[kind] = '';
		else for (const field of GO_WITH[kind]) delete over[field];
	if (written.viewEdits.empty) delete over.viewEdits;
	return over;
}

/** Lists the fields of Written that say something of each file beside the data, and go where it goes. */
const GO_WITH: Record<Sidecar, readonly (keyof Written)[]> = {
	aui: ['aui', 'auiReadable', 'owed', 'renames'],
	css: ['css'],
	schema: ['schema', 'schemaFrom']
};

/** Tells whether `src` may be written as the file `kind` beside the data: half-typed JSON there would break its reader. */
export function fitsBeside(kind: Sidecar, src: string): boolean {
	if (kind === 'css' || !src.trim()) return true;
	if (kind === 'aui') return !readAui(src).invalid;
	try {
		JSON.parse(src);
		return true;
	} catch {
		return false;
	}
}

/**
 * Holds everything about one document: its text and the files beside it, where it came from, what
 * to say about it, and the names it goes by. Each open makes a new one (OpenDocument), so nothing
 * of the document before can stay behind: a field added here starts empty for every document.
 */
export class ShownDoc {
	#ws: Workspace;
	#examples: readonly Example[];
	#parsed: DocumentState;

	/** Holds the data editor's text. */
	text = $state('');
	/** Holds what the reader wrote here beyond the data. */
	readonly written = $state(nothingWritten());
	/**
	 * Holds each file beside the data as last read or written: what a tab holds beyond it is the reader's.
	 * An open file's is the workspace's own (Workspace.asRead).
	 */
	readonly asRead: Record<Sidecar, string> = textsBeside({});
	/**
	 * Holds the aui files that apply around the data's own, read only here: its folders' `aui.json`, and
	 * what files opened together say of their parts, their own aui files' and what they state themselves.
	 */
	auiAround = $state.raw<
		Pick<Content, 'folderAui' | 'compared' | 'parts' | 'stated'>
	>({});
	/** Remembers the text put in the editor whole, by opening rather than typing: it is read with no wait. */
	arrived = $state<string>();
	/** Holds the example's own options, to tell the reader's changes from them and to reset to. */
	exampleOptions = $state<string>();
	/** Holds the files opened or dropped together as read, for another encoding and for Back. */
	filesRead = $state.raw<FilesRead>();

	// Raw: files carry their bytes; nothing here is changed in place, only replaced.
	/** Holds the files last opened or dropped, kept to read one again in another encoding. */
	opened = $state.raw<ReadFile[]>([]);
	/** Names the folder they are, when they were played together from one (a folder's songs). */
	openedFolder = $state<string>();
	/** Names the files last opened by picking or dropping, for naming an export. */
	openedName = $state('');
	/** Holds the names of the files the text was opened from on the visit before: the files themselves are gone. */
	keptAs = $state.raw<OpenedAs>();
	/**
	 * Holds a document about files picked or dropped (a song, a playlist): it names them, and only
	 * they can play it, so it isn't kept for the next visit, when they're gone.
	 */
	aboutOpened = $state<string>();
	/** Holds several files open as one comparison: what Export > the files zips while it's unchanged. */
	comparison = $state.raw<Compared>();
	/** Holds the remembered files compared together, picked or dropped: their rules file is kept by them. */
	compared = $state.raw<Current[]>([]);
	/** Lists every file behind a document made from several that the browser remembers, compared by a rules file or not. */
	remembered = $state.raw<Current[]>([]);
	/** Lists the sides of files compared where one of them is a text without a file: its name is the reader's to change. */
	sides = $state.raw<Side[]>();
	/** Says the document stands in for a linked file on its way: nothing of it is kept, until something is typed in it. */
	awaited = $state(false);
	/** Says the text came without a file: pasted, or sent by the browser extension. */
	pasted = $state(false);
	/** Holds the name the reader gave the text as a side of a comparison: it goes by it in the next one too. */
	sideName: string | undefined;
	/** Lists shown files whose encoding was guessed or picked rather than known. */
	guessed = $state.raw<ReadFile[]>([]);
	/** Names the example the editor still matches; '' once the text is edited away from it. */
	exampleId = $state('');
	/**
	 * Names the file the text is read as without being that file: the example it was edited away from
	 * (`welcome.md`), so one value changed keeps it markdown, or the name the extension handed it over
	 * with (`clippy.toml`).
	 */
	editedFrom = $state<string>();
	/**
	 * Holds the example last picked, edited or not, until something else opens: the files beside it
	 * are what its data names by path (a music block's songs).
	 */
	besideExample = $state.raw<Example>();
	/** Holds the text of the picked example; undefined while it is still loading. */
	loadedText = $state<string>();
	/** Holds the heading a link named in the file it opened, for the preview to scroll to. */
	linkedHeading = $state<{ fragment: string }>();
	/** Lists the files that couldn't be read on the last open or drop. */
	skippedFiles = $state.raw<SkippedFile[]>([]);
	/** Lists what the own aui files of the files compared say wrong: their entries that do are left out. */
	comparedProblems = $state.raw<SkippedFile[]>([]);
	/** Names the aui file opened or dropped with the data whose text the options editor holds (core's openTogether). */
	openedAuiName = $state<string>();
	/** Names the aui files the rules of the files compared come from, and counts them; unset without any. */
	rulesFrom = $state.raw<RulesFrom>();
	/** Lists the files compared that are tokens, whose signatures nobody checked. */
	tokens = $state.raw<Together['tokens']>();
	/**
	 * Holds a document that shows as a value rather than as the editor's text: a file read from its
	 * bytes, while the editor holds its text unchanged (edited, the text is read instead), or a
	 * folder's rows, with no text at all.
	 */
	fromBytes = $state.raw<FromBytes & { file?: File }>();
	/** Holds what the shown file states about how it shows (a workbook's number formats), under every other option. */
	documentOptions = $state.raw<AuiOptions>();
	/** Holds the shown file when it was read only in part (a big Parquet file), to read whole when asked. */
	partOf = $state.raw<ReadFile>();

	/**
	 * Holds the value last jumped to, with the name the document had then: the address names it while
	 * the document goes by that name (an example edited away has none).
	 */
	jumpedTo = $state.raw<{ path: Path; name: string | undefined }>();
	/** Holds where the data editor's cursor rests, as a path into the data, for the header. */
	cursorPath = $state.raw<Path>();
	/** Holds the part of the document the preview shows (the select option), for the value it was found on. */
	searchable = $state.raw<{ of: unknown } & Searchable>();
	/** Holds where the preview's last schema check found the data breaks its schema. */
	schemaErrors = $state.raw<SchemaErrors>();

	/** Holds the options as last read; half-typed JSON keeps the last that parsed, in this document only. */
	auiRead = $state.raw(readAui(''));
	/** Remembers the options text `auiRead` was read from: the same text again is read once. */
	#auiFrom = '';
	/** Counts the renames made and followed, for what goes by them to be told anew. */
	#renamed = $state(0);
	/** Gives the options' text as the data goes by it: with what is renamed there and not saved yet. */
	readonly auiNow = $derived.by(() => {
		void this.#renamed;
		return this.auiFor(this.text);
	});
	/** Holds the CSS the preview applies: what arrived at once, the reader's typing after a pause. */
	appliedCss = $state('');

	/** Names the open file: in a folder by its path, a single file by its own. */
	currentName = $derived.by(() => {
		const at = this.#ws.current;
		if (!at) return undefined;
		if (at.path !== undefined) return baseName(at.path);
		return this.#ws.openedOf(at.id)?.entry.name;
	});
	/** Holds a single-file example's own file name (`claude-md-with-a-soundtrack.md`); a folder example has none. */
	exampleFileName = $derived.by(
		() => this.#examples.find((e) => e.id === this.exampleId)?.file
	);
	/** Holds the one data file opened or dropped, its aui file and schema beside it left out. */
	openedData = $derived(loneDataFile(this.opened));
	/** Holds the shown file's name, for what only a name says: a `.md` file is markdown. */
	dataName = $derived(
		this.currentName
			?? this.exampleFileName
			?? this.openedData?.name
			?? this.editedFrom
	);
	/**
	 * Names the aui file the options tab edits: the shown file's (`orders.aui.json`), the one opened
	 * with the data, else a folder's `aui.json`, as pasted data would keep it.
	 */
	auiName = $derived.by(() => {
		if (this.written.rulesName) return this.written.rulesName;
		if (this.dataName) return sidecarNames(this.dataName).aui;
		return this.openedAuiName ?? FOLDER_AUI;
	});
	/** Gives the name the header shows: the open file, the example, the folder played, or the files dropped or picked. */
	shownName = $derived.by(() => {
		const name = this.currentName ?? this.exampleFileName;
		if (name) return name;
		if (this.exampleId) {
			const { format, tabs } = this.#parsed;
			return `${this.exampleId}.${format === 'csv' && tabs ? 'tsv' : format}`;
		}
		// The data files alone: the aui file, CSS and schema of one don't name the document.
		const data = dataFilesAmong(this.opened).map((f) => f.key ?? f.name);
		return this.openedFolder ?? (namesTogether(data) || this.keptAs?.shown);
	});
	/** Names the document for a title and an export: its file without the extension, the example, the files opened. */
	docName = $derived.by(
		() =>
			(this.currentName && fileStem(this.currentName))
			|| this.#examples.find((e) => e.id === this.exampleId)?.name
			|| this.openedName
			|| this.keptAs?.title
			|| 'Arbitrary UI'
	);
	/** Names the files it was opened from, on this visit or the one before, to keep for the next. */
	get openedAs(): OpenedAs | undefined {
		if (this.exampleId || !this.openedName) return this.keptAs;
		return { shown: this.shownName ?? this.openedName, title: this.openedName };
	}
	/** Holds the name printed under the document, and carried in an export for its print. */
	printedName = $derived(this.currentName || this.docName);

	/** Says the last Save view didn't write the comparison's rules file. */
	rulesWait = $state(false);
	/** Says changes to the view wait for a click, though Save view goes by itself. */
	get changesWait(): boolean {
		return this.rulesWait && this.written.viewEdits.edits.length > 0;
	}
	/** Holds the options' text as the comparison's rules file has it. */
	get rulesText(): string {
		return this.written.rulesSaved ?? this.asRead.aui;
	}
	/** Says a side of the comparison shown is no file the app can open again, so no file can keep its view. An example's is kept with it. */
	get savesNowhere(): boolean {
		return !!this.comparison && !this.comparing && !this.exampleId;
	}
	/** Says files picked together are compared: Save view writes into their rules file. */
	get comparing() {
		return this.compared.length > 1;
	}
	/**
	 * Says a file the browser remembers is behind the document: open, or among several. It comes back from
	 * there, so nothing of it is kept in page storage, where forgetting the file wouldn't reach.
	 */
	get fromRemembered() {
		return !!this.#ws.current || this.remembered.length > 0;
	}
	/** Says the example's options were changed here. */
	exampleChanged = $derived.by(
		() =>
			!!this.exampleId
			&& this.exampleOptions !== undefined
			&& !sameAui(this.written.aui, this.exampleOptions)
	);

	/** Starts a document with what `init` gives it, its options and CSS applied at once. */
	constructor(ctx: ShownContext, { written, ...init }: ShownInit = {}) {
		this.#ws = ctx.ws;
		this.#examples = ctx.examples;
		this.#parsed = ctx.parsed;
		Object.assign(this, init);
		Object.assign(this.written, written);
		this.apply();
	}

	/**
	 * Takes the files beside the data as read again. One whose tab holds something else than was last read
	 * or written keeps what is typed there, which is in no file.
	 */
	readBesideAgain({ written: now }: ReturnType<typeof contentOf>) {
		for (const kind of SIDECARS) {
			const mine = this.written[kind];
			if (mine !== this.asRead[kind] && mine !== now[kind]) continue;
			this.written[kind] = this.asRead[kind] = now[kind];
			// The same again would check the data against it again.
			if (
				kind === 'schema'
				&& stringify(now.schemaFrom) !== stringify(this.written.schemaFrom)
			)
				this.written.schemaFrom = now.schemaFrom;
		}
		this.apply();
	}

	/** Follows a column or a markdown block renamed by changing `line` of the data, which holds the change already. */
	renamed(r: Renamed, line: RenamedLine) {
		this.written.renames.add(r, line, this.text);
		this.#renamed++;
		this.applyOptions();
	}

	/** Gives the renames the options have to follow to go by the data's `text`. */
	waiting(text: string): ToFollow {
		return this.written.renames.waiting(text);
	}

	/** Gives the options' text as the data's `text` goes by it. */
	auiFor(text: string): string {
		return followed(this.written.aui, this.waiting(text)).text;
	}

	/**
	 * Puts what `text`, the data as saved, has renamed into the options' text. Options half typed can't take it: they
	 * follow once they read. Gives the renames they have something for and don't follow yet.
	 */
	settle(text: string): Renamed[] {
		const { written } = this;
		const waiting = this.waiting(text);
		written.owed = undefined;
		if (!waiting.renames.length) return [];
		if (!auiReads(written.aui)) {
			written.owed = text;
			return followed(written.auiReadable, waiting).renames;
		}
		written.renames.saved(text);
		written.aui = followed(written.aui, waiting).text;
		this.#renamed++;
		this.applyOptions();
		return [];
	}

	/** Has the preview follow the options and CSS as their tabs hold them. */
	apply() {
		this.applyOptions();
		this.appliedCss = this.written.css;
	}

	/** Reads the options the preview shows, by the data's names; half-typed JSON keeps the last that parsed. */
	applyOptions() {
		const { written } = this;
		const { aui } = written;
		const reads = aui === written.auiReadable || !readAui(aui).invalid;
		if (reads) written.auiReadable = aui;
		const { text } = followed(written.auiReadable, this.waiting(this.text));
		const from = reads ? text : `${text}\0${aui}`;
		if (from === this.#auiFrom) return;
		this.#auiFrom = from;
		const read = readAui(text);
		this.auiRead = reads
			? read
			: { ...readAui(aui), file: read.file, entries: read.entries };
	}

	/**
	 * Tells whether the preview may change values in the text: the text is the document, a file's or
	 * typed. Not a document about files (a comparison, a song), a file read from its bytes, or one read
	 * only in part.
	 */
	get writesInPlace() {
		const aboutFiles =
			this.aboutOpened !== undefined && this.text === this.aboutOpened;
		return !aboutFiles && !this.comparison && !this.fromBytes && !this.partOf;
	}

	/**
	 * Keeps what a file read from its bytes states, and its value while the editor holds `text`: its
	 * JSON for a file opened from a folder, whose Data tab shows; '' for one opened or dropped, whose
	 * editor doesn't (a document made from files), so its JSON is never written for it.
	 */
	readFromBytes(f: ReadFile | undefined, text?: string) {
		if (f?.value)
			this.fromBytes = {
				text: text ?? f.decoded.text,
				value: f.value,
				file: f.file
			};
		this.documentOptions = f?.auiOptions;
		this.partOf = f?.part ? f : undefined;
	}
}
