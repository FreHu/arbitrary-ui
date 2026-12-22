import type { Example } from '@arbitrary-ui/examples';
import { WebImageAnswers } from '@arbitrary-ui/viewer/render/web-images.svelte.ts';
import {
	readAui,
	type AuiOptions,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import { ViewEdits } from '@arbitrary-ui/viewer/document/view-edits.svelte.ts';
import type { Choice } from '@arbitrary-ui/viewer/document/view-choices.svelte.ts';
import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
import type { ReadFile } from '@arbitrary-ui/core/input/decode';
import { baseName, fileStem } from '@arbitrary-ui/core/input/file-name';
import type { FolderAui } from '@arbitrary-ui/core/input/read-beside';
import type { RulesFrom } from '@arbitrary-ui/core/input/open-together';
import {
	FOLDER_AUI,
	isAuiFile,
	loneDataFile,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import {
	SIDECARS,
	type Current,
	type Sidecar,
	type Workspace
} from '#web/workspace/workspace.svelte.ts';
import type { Compared } from './exporting.svelte.ts';
import { namesTogether, type Content } from './files-to-show.ts';
import type { DocumentState } from '@arbitrary-ui/viewer/document/document-state.svelte.ts';
import type { FromBytes } from '@arbitrary-ui/viewer/document/read';
import type { Searchable } from '@arbitrary-ui/viewer/render/find/document-find.svelte.ts';
import type { SchemaErrors } from '@arbitrary-ui/viewer/render/schema-index';

/** Holds the files opened or dropped together as read, to show them again (another encoding, Back). */
export interface FilesRead {
	read: ReadFile[];
	unreadable: SkippedFile[];
	folder?: string;
	folderAui?: FolderAui[];
}

/** Lends a document what it is named by: the workspace's open file, the examples, what its text reads as. */
export interface ShownContext {
	ws: Workspace;
	examples: readonly Example[];
	parsed: DocumentState;
}

/** Lists what a document may start with; what it isn't given starts empty. */
export type ShownInit = Partial<
	Pick<
		ShownDoc,
		| 'text'
		| 'auiText'
		| 'css'
		| 'schemaText'
		| 'schemaPath'
		| 'schemaRefFiles'
		| 'auiAround'
		| 'arrived'
		| 'arrivedOptions'
		| 'exampleOptions'
		| 'filesRead'
		| 'opened'
		| 'openedFolder'
		| 'openedName'
		| 'aboutOpened'
		| 'comparison'
		| 'compared'
		| 'rulesName'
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
		| 'fromBytes'
		| 'documentOptions'
		| 'partOf'
		| 'jumpedTo'
		| 'imageAnswers'
	>
> & {
	/** Holds the reader's choices in the view to start with (see ShownDoc.viewEdits). */
	choices?: readonly Choice[];
};

/** Holds what the editors take from `c`: its text and the files beside it, empty where it has none. */
export const contentOf = (c: Content): ShownInit => ({
	arrived: c.text,
	text: c.text,
	auiText: c.auiText ?? '',
	arrivedOptions: c.auiText ?? '',
	css: c.css ?? '',
	auiAround: {
		...(c.folderAui && { folderAui: c.folderAui }),
		...(c.compared && { compared: c.compared }),
		...(c.parts && { parts: c.parts }),
		...(c.stated && { stated: c.stated })
	},
	schemaText: c.schema ?? '',
	schemaPath: c.schemaPath,
	schemaRefFiles: c.schemaFiles ?? {}
});

/** Names the field that holds the text of each file beside the data, as its tab has it. */
export const BESIDE_FIELD = {
	aui: 'auiText',
	css: 'css',
	schema: 'schemaText'
} as const satisfies Record<Sidecar, keyof ShownInit>;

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
	/** Holds the aui file's text, as the editor has it. */
	auiText = $state('');
	css = $state('');
	/** Holds the data's JSON Schema, from beside it (see schemaOptions). */
	schemaText = $state('');
	/** Names where the schema was read, by path from the data's folder; unset, `name.schema.json`. */
	schemaPath = $state<string>();
	/** Holds the files its `$ref`s reach, by path from its folder. */
	schemaRefFiles = $state.raw<Record<string, string>>({});
	/**
	 * Holds the aui files that apply around the data's own, read only here: its folders' `aui.json`, and
	 * what files opened together say of their parts, their own aui files' and what they state themselves.
	 */
	auiAround = $state.raw<
		Pick<Content, 'folderAui' | 'compared' | 'parts' | 'stated'>
	>({});
	/** Remembers the text put in the editor whole, by opening rather than typing: it is read with no wait. */
	arrived = $state<string>();
	/** Holds the options that came with it, to tell the reader's changes from them. */
	arrivedOptions = $state<string>();
	/** Holds the example's own options, to tell the reader's changes from them and to reset to. */
	exampleOptions = $state<string>();
	/**
	 * Holds what the reader chose in the view (a sort, a hidden column, a mask) and those choices as
	 * edits for Save view. Starts with the choices it is given: those that came back with a comparison
	 * (OpenDocument.reopenComparison), or the same document's read again in another encoding.
	 */
	readonly viewEdits: ViewEdits;
	/** Holds the files opened or dropped together as read, for another encoding and for Back. */
	filesRead = $state.raw<FilesRead>();

	// Raw: files carry their bytes; nothing here is changed in place, only replaced.
	/** Holds the files last opened or dropped, kept to read one again in another encoding. */
	opened = $state.raw<ReadFile[]>([]);
	/** Names the folder they are, when they were played together from one (a folder's songs). */
	openedFolder = $state<string>();
	/** Names the files last opened by picking or dropping, for naming an export. */
	openedName = $state('');
	/**
	 * Holds a document about files picked or dropped (a song, a playlist): it names them, and only
	 * they can play it, so it isn't kept for the next visit, when they're gone.
	 */
	aboutOpened = $state<string>();
	/** Holds several files open as one comparison: what Export > the files zips while it's unchanged. */
	comparison = $state.raw<Compared>();
	/** Holds the remembered files compared together, picked or dropped: their rules file is kept by them. */
	compared = $state.raw<Current[]>([]);
	/** Names the aui file that keeps the comparison's rules, once Save view wrote it. */
	rulesName = $state<string>();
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
	/**
	 * Holds a document that shows as a value rather than as the editor's text: a file read from its
	 * bytes, while the editor holds its text unchanged (edited, the text is read instead), or a
	 * folder's rows, with no text at all.
	 */
	fromBytes = $state.raw<FromBytes>();
	/** Holds what the shown file states about how it shows (a workbook's number formats), under every other option. */
	documentOptions = $state.raw<AuiOptions>();
	/** Holds the shown file when it was read only in part (a big Parquet file), to read whole when asked. */
	partOf = $state.raw<ReadFile>();

	/** Holds the reader's answers to the offer to show its images from the web: another document asks again. */
	imageAnswers = $state.raw(new WebImageAnswers());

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
		if (this.rulesName) return this.rulesName;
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
		return (
			this.openedFolder
			?? (namesTogether(
				this.opened.map((f) => f.name).filter((n) => !isAuiFile(n))
			)
				|| undefined)
		);
	});
	/** Names the document for a title and an export: its file without the extension, the example, the files opened. */
	docName = $derived.by(
		() =>
			(this.currentName && fileStem(this.currentName))
			|| this.#examples.find((e) => e.id === this.exampleId)?.name
			|| this.openedName
			|| 'Arbitrary UI'
	);
	/** Holds the name printed under the document, and carried in an export for its print. */
	printedName = $derived(this.currentName || this.docName);

	/** Starts a document with what `init` gives it, its options and CSS applied at once. */
	constructor(ctx: ShownContext, init: ShownInit = {}) {
		this.#ws = ctx.ws;
		this.#examples = ctx.examples;
		this.#parsed = ctx.parsed;
		const { choices, ...fields } = init;
		this.viewEdits = new ViewEdits(choices);
		Object.assign(this, fields);
		this.#auiFrom = this.auiText;
		this.auiRead = readAui(this.auiText);
		this.appliedCss = this.css;
	}

	/**
	 * Takes the document as read again from disk. A file beside it whose tab holds something else than
	 * was last read or written (`asRead`) keeps what is typed there, which is in no file.
	 */
	readAgain(c: Content, asRead: (kind: Sidecar) => string | undefined) {
		const { schemaText, schemaPath, schemaRefFiles, ...now } = contentOf(c);
		const { auiText, arrivedOptions, css, ...rest } = now;
		const of = {
			aui: { auiText, arrivedOptions },
			css: { css },
			schema: { schemaText, schemaPath, schemaRefFiles }
		};
		const taken = SIDECARS.filter(
			(kind) => this[BESIDE_FIELD[kind]] === asRead(kind)
		);
		Object.assign(this, rest, ...taken.map((kind) => of[kind]));
		this.applyOptions(this.auiText);
		this.appliedCss = this.css;
		return taken;
	}

	/** Gives what the reader wrote here beyond the data, for showing the same files again (another encoding, Back). */
	get written(): ShownInit {
		return {
			compared: this.compared,
			rulesName: this.rulesName,
			imageAnswers: this.imageAnswers,
			css: this.css,
			schemaText: this.schemaText,
			schemaPath: this.schemaPath,
			schemaRefFiles: this.schemaRefFiles,
			...(this.auiText !== this.arrivedOptions && {
				auiText: this.auiText,
				arrivedOptions: this.arrivedOptions
			})
		};
	}

	/** Reads `src` as the options the preview shows; half-typed JSON keeps the last that parsed. */
	applyOptions(src: string) {
		if (src === this.#auiFrom) return;
		this.#auiFrom = src;
		const next = readAui(src);
		this.auiRead = next.invalid
			? { ...next, file: this.auiRead.file, entries: this.auiRead.entries }
			: next;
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
			this.fromBytes = { text: text ?? f.decoded.text, value: f.value };
		this.documentOptions = f?.auiOptions;
		this.partOf = f?.part ? f : undefined;
	}
}
