import type { Example } from '@arbitrary-ui/examples';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
import type { ReadFile } from '@arbitrary-ui/core/input/decode';
import { baseName, fileStem } from '@arbitrary-ui/core/input/file-name';
import {
	auiOwner,
	FOLDER_AUI,
	isAuiFile,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import type { Current, Workspace } from '#web/workspace/workspace.svelte.ts';
import type { Compared } from './exporting.svelte.ts';
import { namesTogether } from './files-to-show.ts';
import type { DocumentState } from '@arbitrary-ui/viewer/document/document-state.svelte.ts';
import type { FromBytes } from '@arbitrary-ui/viewer/document/read';

/**
 * Holds what nothing has shown yet, and what `forget` puts back. Every field of ShownDoc that belongs
 * to one document is here, so opening another leaves none of it behind. Its lists are shared and
 * never changed in place: a field gets a new list, never a pushed one.
 */
const BLANK = {
	/** Holds the files last opened or dropped, kept to read one again in another encoding. */
	opened: [] as ReadFile[],
	/** Names the folder they are, when they were played together from one (a folder's songs). */
	openedFolder: undefined as string | undefined,
	/** Names the files last opened by picking or dropping, for naming an export. */
	openedName: '',
	/**
	 * Holds a document about files picked or dropped (a song, a playlist): it names them, and only
	 * they can play it, so it isn't kept for the next visit, when they're gone.
	 */
	aboutOpened: undefined as string | undefined,
	/** Holds several files open as one comparison: what Export > the files zips while it's unchanged. */
	comparison: undefined as Compared | undefined,
	/** Holds the remembered files compared together, picked or dropped: their rules file is kept by them. */
	compared: [] as Current[],
	/** Names the aui file that keeps the comparison's rules, once Save view wrote it. */
	rulesName: undefined as string | undefined,
	/** Lists shown files whose encoding was guessed or picked rather than known. */
	guessed: [] as ReadFile[],
	/** Names the example the editor still matches; '' once the text is edited away from it. */
	exampleId: '',
	/**
	 * Holds the example last picked, edited or not, until something else opens: the files beside it
	 * are what its data names by path (a music block's songs).
	 */
	besideExample: undefined as Example | undefined,
	/** Holds the text of the picked example; undefined while it is still loading. */
	loadedText: undefined as string | undefined,
	/** Holds the heading a link named in the file it opened, for the preview to scroll to. */
	linkedHeading: undefined as { fragment: string } | undefined,
	/** Lists the files that couldn't be read on the last open or drop. */
	skippedFiles: [] as SkippedFile[],
	/** Lists what the own aui files of the files compared say wrong: their entries that do are left out. */
	comparedProblems: [] as SkippedFile[],
	/**
	 * Holds a document that shows as a value rather than as the editor's text: a file read from its
	 * bytes, while the editor holds its text unchanged (edited, the text is read instead), or a
	 * folder's rows, with no text at all.
	 */
	fromBytes: undefined as FromBytes | undefined,
	/** Holds what the shown file states about how it shows (a workbook's number formats), under every other option. */
	documentOptions: undefined as AuiOptions | undefined,
	/** Holds the shown file when it was read only in part (a big Parquet file), to read whole when asked. */
	partOf: undefined as ReadFile | undefined
};

/**
 * Holds what belongs to the document shown, apart from its text and the files beside it: the files it
 * came from, the example it is, what to say about it, and the names it goes by.
 */
export class ShownDoc {
	#ws: Workspace;
	#examples: readonly Example[];
	#parsed: DocumentState;

	// Raw: files carry their bytes; nothing here is changed in place, only replaced.
	opened = $state.raw(BLANK.opened);
	openedFolder = $state(BLANK.openedFolder);
	openedName = $state(BLANK.openedName);
	aboutOpened = $state(BLANK.aboutOpened);
	comparison = $state.raw(BLANK.comparison);
	compared = $state.raw(BLANK.compared);
	rulesName = $state(BLANK.rulesName);
	guessed = $state.raw(BLANK.guessed);
	exampleId = $state(BLANK.exampleId);
	besideExample = $state.raw(BLANK.besideExample);
	loadedText = $state(BLANK.loadedText);
	linkedHeading = $state(BLANK.linkedHeading);
	skippedFiles = $state.raw(BLANK.skippedFiles);
	comparedProblems = $state.raw(BLANK.comparedProblems);
	fromBytes = $state.raw(BLANK.fromBytes);
	documentOptions = $state.raw(BLANK.documentOptions);
	partOf = $state.raw(BLANK.partOf);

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
	/** Holds the shown file's name, for what only a name says: a `.md` file is markdown. */
	dataName = $derived(
		this.currentName
			?? this.exampleFileName
			?? (this.opened.length === 1 ? this.opened[0].name : undefined)
	);
	/**
	 * Names the aui file the options tab edits: the shown file's (`orders.aui.json`), the one opened
	 * among files compared, else a folder's `aui.json`, as pasted data would keep it.
	 */
	auiName = $derived.by(() => {
		if (this.rulesName) return this.rulesName;
		if (this.dataName) return sidecarNames(this.dataName).aui;
		const names = this.opened.map((f) => f.name);
		return names.find((n) => isAuiFile(n) && !auiOwner(n, names)) ?? FOLDER_AUI;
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

	/** Starts on `example`, the one the visit opens with, if any. */
	constructor(
		ws: Workspace,
		examples: readonly Example[],
		parsed: DocumentState,
		example?: Example
	) {
		this.#ws = ws;
		this.#examples = examples;
		this.#parsed = parsed;
		this.exampleId = example?.id ?? '';
		this.besideExample = example;
	}

	/** Forgets what belonged to the document shown: its files, example, name, and what was said about them. */
	forget() {
		Object.assign(this, BLANK);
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

/** Lists the fields `forget` puts back, for its spec. */
export const FORGOTTEN = Object.keys(BLANK) as (keyof typeof BLANK)[];
