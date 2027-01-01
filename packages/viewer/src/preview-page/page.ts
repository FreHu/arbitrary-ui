// Shows one file in a frame of its own, for every host that does: VS Code's preview, Orca's editor, DeepSeek Harness's
// tab, the page in an agent's chat. It mounts the toolbar and the viewer, builds the document the viewer shows and keeps
// it up to date. What hosts do differently they say in PageHost and PageFile, whose keys are all required: `undefined`
// says that the host does nothing there, and a new key asks every host.
import { resolvedLanguage } from '@arbitrary-ui/core/i18n/index';
import type { FileProblem } from '@arbitrary-ui/core/input/sidecar-options';
import { isMarkdownName } from '@arbitrary-ui/core/infer/markdown';
import { mountOwnViewer, type OwnViewerDoc } from '../mount.svelte.ts';
import type { NotEditable } from '../render/edit-mode.svelte.ts';
import { inBackground } from '../render/in-background';
import { shadowOf } from '../render/shadow';
import { browserFormat, type SettingsStore } from '../settings.svelte.ts';
import type { ViewerDoc, ViewerHost } from '../types';
import {
	docShown,
	type BesideFiles,
	type DocShown,
	type ShownDoc,
	type ShownFile
} from './doc-shown';
import {
	mountToolbar,
	type MountedToolbar,
	type ToolbarOptions
} from './toolbar';

/** Says what a host does on its page, whatever the file. */
export interface PageHost {
	/** Gives light or dark as the host shows it now; `recolored` asks again. */
	colorScheme: () => 'light' | 'dark';
	/** Reads a file the document names (ViewerHost.localFile). */
	localFile: ViewerHost['localFile'] | undefined;
	/** Lists the files beside the document, for `/embed` (ViewerHost.filesBeside). */
	filesBeside: ViewerHost['filesBeside'] | undefined;
	/** Says what links in the document lead to (ViewerHost.linkPlaces). */
	linkPlaces: ViewerHost['linkPlaces'] | undefined;
	openLink: NonNullable<ViewerHost['openLink']>;
	/** Shows a value Alt+clicked in the host's text (ViewerHost.showInSource). */
	showInSource: ViewerHost['showInSource'] | undefined;
	/**
	 * Schemas the document goes by: `alone`, the host reads nothing beside the file; `beside`, those in its folder; a
	 * function loads one from the web too, asking first.
	 */
	schemas: 'alone' | 'beside' | ((url: string) => void);
	/**
	 * Says what saves: `host`, the host's own Ctrl+S; `atOnce`, each change is in the file once it is written; a
	 * function saves the changes made so far (ViewerHost.save).
	 */
	save: 'host' | 'atOnce' | (() => void);
	/** Says what the files beside the data say wrong: `page`, above the document; a function, in the host's own place. */
	problems: 'page' | ((problems: readonly FileProblem[]) => void);
	/** Hears whether the values can be changed, and why not; gives why not in the words the Edit button takes. */
	canEdit:
		| ((on: boolean, why?: NotEditable) => NotEditable | undefined)
		| undefined;
	/** Says that the viewer is all the frame shows, and may take its height (ViewerHost.fillsWindow). */
	fillsWindow: boolean;
}

/** Says how the values of a file are changed. */
export interface PageEdits {
	write: NonNullable<ViewerDoc['writeText']>;
	/** Follows a renamed column or block in the aui file; undefined where the host has no aui file. */
	renamed: ViewerDoc['renamed'] | undefined;
	/** Says that saving writes over what another program added meanwhile (ViewerDoc.savesOver). */
	savesOver: boolean;
	/** Has what is typed written as the reader pauses (ViewerDoc.asTyped). */
	asTyped: ViewerDoc['asTyped'] | undefined;
}

/** Holds a file as it shows now, and what can be done with it. */
export interface PageFile {
	/** Names the file, or the files compared: another gets a viewer of its own, with nothing of the last one's view. */
	id: string;
	/** Holds what the file shows as, and what the files beside it say wrong (docShown). */
	shown: { doc: ShownDoc; problems: readonly FileProblem[] };
	language: string;
	/** Holds the CSS of the reader's theme; empty for the colors of the host. */
	theme: string;
	/** Holds the reader's choice on media from the web; undefined, each asks. */
	webMedia: ViewerDoc['webMedia'] | undefined;
	/** Shows the file again, which then reads whole: for Read all. */
	again: (() => void) | undefined;
	/** Says how values are changed; undefined where they can't be. */
	edits: PageEdits | undefined;
	/** Writes the view into the aui file (ViewerDoc.saveView). */
	saveView: ViewerDoc['saveView'] | undefined;
	/** Says that the view saves at once; undefined leaves it to the toolbar's settings, where it offers that. */
	savesView: boolean | undefined;
	/** Opens an aui file the options come from. */
	openAui: ViewerDoc['openAui'] | undefined;
}

export class PreviewPage {
	readonly toolbar: MountedToolbar;
	readonly #target: HTMLElement;
	readonly #host: PageHost;
	#viewer: ReturnType<typeof mountOwnViewer> | undefined;
	/** Names the file the viewer shows. */
	#showing: string | undefined;
	/** Names the file the reader chose Read all for: it reads whole from then on, as it changes too. */
	#whole: string | undefined;
	#reads = 0;

	/**
	 * Mounts the toolbar, its settings kept in `store`. `toolbar.target` holds both it and the viewer, for a host that
	 * draws in a box of its own; unset, they fill the page (`#app`).
	 */
	constructor(store: SettingsStore, host: PageHost, toolbar: ToolbarOptions) {
		this.#host = host;
		this.#target = toolbar.target ?? document.getElementById('app')!;
		this.toolbar = mountToolbar(store, () => this.#viewer, toolbar);
	}

	/** Gives the viewer; undefined until a file shows. */
	get viewer() {
		return this.#viewer;
	}

	/**
	 * Reads the file `id` names with the files beside it (docShown), whole where the reader chose Read all. Undefined
	 * where a newer read began meanwhile: that one shows.
	 */
	async read(
		id: string,
		file: ShownFile,
		beside: BesideFiles,
		language: string
	): Promise<DocShown | undefined> {
		const turn = ++this.#reads;
		const read = await docShown(file, beside, language, this.#whole === id);
		return turn === this.#reads ? read : undefined;
	}

	/** Shows a file, or the same one as it is now; tells whether it got a new viewer. */
	show(file: PageFile): boolean {
		this.toolbar.showsMarkdown(
			isMarkdownName(file.shown.doc.name ?? ''),
			file.id !== this.#showing
		);
		const doc = this.#docOf(file);
		if (typeof this.#host.problems === 'function')
			this.#host.problems(file.shown.problems);
		// In a shadow root the page around it is someone else's.
		if (!shadowOf(this.#target))
			document.documentElement.lang = resolvedLanguage(
				doc.language,
				doc.catalogs
			);
		if (this.#viewer && file.id === this.#showing) {
			this.#viewer.update(doc);
			return false;
		}
		if (this.#viewer) inBackground(this.#viewer.destroy());
		this.#showing = file.id;
		this.#viewer = mountOwnViewer(this.#target, doc, this.#viewerHost());
		return true;
	}

	/**
	 * Builds the document. Everything of the file is named, `undefined` too: the viewer keeps what an update leaves out,
	 * the document before's.
	 */
	#docOf({ id, shown, again, edits, ...file }: PageFile): OwnViewerDoc {
		const { schemas, problems, colorScheme } = this.#host;
		const { schemaFrom } = shown.doc;
		const doc: OwnViewerDoc = {
			format: browserFormat(),
			theme: file.theme,
			language: file.language,
			colorScheme: colorScheme(),
			webMedia: file.webMedia,
			...this.toolbar.chosen,
			...shown.doc,
			fileProblems: problems === 'page' ? shown.problems : undefined,
			readWhole:
				again
				&& (() => {
					this.#whole = id;
					again();
				}),
			writeText: edits?.write,
			renamed: edits?.renamed,
			savesOver: edits?.savesOver,
			asTyped: edits?.asTyped,
			saveView: file.saveView,
			openAui: file.openAui
		};
		if (schemas === 'alone') doc.schemaFrom = { alone: true };
		else if (schemaFrom && schemas !== 'beside')
			doc.schemaFrom = { ...schemaFrom, load: schemas };
		if (file.savesView !== undefined) doc.savesView = file.savesView;
		// Told of the file only now, the toolbar says the rest a moment later.
		doc.view = this.toolbar.viewShown();
		return doc;
	}

	#viewerHost(): ViewerHost {
		const { save, canEdit } = this.#host;
		return {
			localFile: this.#host.localFile,
			filesBeside: this.#host.filesBeside,
			linkPlaces: this.#host.linkPlaces,
			openLink: this.#host.openLink,
			showInSource: this.#host.showInSource,
			fillsWindow: this.#host.fillsWindow,
			savesAtOnce: save === 'atOnce',
			save: typeof save === 'function' ? save : undefined,
			viewStatus: this.toolbar.status,
			canEdit: (on, why) =>
				this.toolbar.canEdit(on, canEdit ? canEdit(on, why) : why)
		};
	}

	/** Draws the viewer in the host's light or dark, after it changed. */
	recolored() {
		this.#viewer?.update({ colorScheme: this.#host.colorScheme() });
	}

	/** Unmounts the viewer and the toolbar. */
	async destroy() {
		const viewer = this.#viewer?.destroy();
		this.#viewer = undefined;
		await Promise.all([viewer, this.toolbar.destroy()]);
	}
}
