// Holds what a host's buttons above the document show and take: for Export, the document as it shows, and
// for the View button, what there is to say about the document's view: whether the reader changed it
// and hasn't saved it yet, where it saves, and the aui files its options come from. The viewer
// fills it; a host with a line of its own above the viewer (VS Code's toolbar) draws the button
// from it. Without one, nothing offers to save the view, and the aui files are named in a strip.
import type { AuiFileUsed } from '@arbitrary-ui/core/input/sidecar-options';
import type { DocumentToExport } from '../export/export-document';
import type { Picks } from '../render/picks.svelte';
import type { DocumentFind } from '../render/find/document-find.svelte';
import type { FileLocale } from './file-locale';
import type { SaveView, ViewEdits } from './view-edits.svelte';

export class ViewStatus {
	/** Holds the reader's choices the toolbar's store keeps (DisplaySettings.picks); unset, the viewer keeps none. */
	readonly picks: Picks | undefined;

	constructor(picks?: Picks) {
		this.picks = picks;
	}

	/** Holds the toolbar's search, which every view of the document marks and follows; unset, each view has its own. */
	find = $state.raw<DocumentFind>();
	/** Picks the preview as the view shown, for a place picked in another; set by the toolbar that has the pick. */
	showPreview = $state.raw<() => void>();
	/** Says the toolbar holds the document's Maximize and outline buttons: the viewer then shows none in its corner. */
	holdsTools = $state(false);
	/** Tells whether the document is a markdown page with an outline to show or hide. */
	outlined = $state(false);
	/** Tells whether that search is open: closed, its words don't go on to the next document. */
	searching = $state(false);
	/** Tells whether the reader changed the view and it isn't saved yet. */
	unsaved = $state(false);
	/** Names the aui file Save view writes; unset, the host asks for one. */
	file = $state<string>();
	/** Tells that the aui file isn't JSON, so nothing can be written into it. */
	invalid = $state(false);
	/** Says why no file can keep the view, where none can (SaveView.nowhere). */
	nowhere = $state<string>();
	/** Lists the aui files the options come from, with how many options each gives. */
	auiFiles = $state<readonly AuiFileUsed[]>([]);
	/** Saves the view; unset where the host can't keep it. */
	save = $state<() => void>();
	/** Saves it and turns on saving at once; unset where the host keeps no such setting. */
	always = $state<() => void>();
	/** Goes back to the view the aui file describes. */
	discard = $state<() => void>();
	/** Opens the field for the document's heading; unset where no preview shows the document. */
	editHeading = $state<() => void>();
	/** Holds the locale the file writes numbers and dates in, and states another; unset where that says nothing. */
	fileLocale = $state.raw<FileLocale>();
	/** Opens one of `auiFiles`; unset, they're only named. */
	openAui = $state<(file: AuiFileUsed) => void>();
	/** Holds the document as it shows now, for Export; unset while nothing shows. */
	toExport = $state.raw<DocumentToExport>();
}

/**
 * Fills `status` from what the document offers, as DocumentBars would show it: unsaved while the
 * reader changed the view and it doesn't save at once, or options wait for a file. Call it in an effect, so it follows them.
 */
export function fillViewStatus(
	status: ViewStatus,
	from: {
		saveView?: SaveView;
		edits: ViewEdits;
		auiFiles?: readonly AuiFileUsed[];
		openAui?: (file: AuiFileUsed) => void;
		fileLocale?: FileLocale;
	}
) {
	const { saveView: view, edits } = from;
	status.unsaved =
		!!view?.waits
		|| (!!view && edits.edits.length > 0 && !(view.atOnce && !view.invalid));
	status.file = view?.file;
	status.invalid = !!view?.invalid;
	status.nowhere = view?.nowhere;
	status.auiFiles = from.auiFiles ?? [];
	status.save = view && (() => view.save(edits.edits));
	status.always = view && (() => view.save(edits.edits, { always: true }));
	status.discard = () => edits.discard();
	status.editHeading = edits.choices.editHeading;
	status.fileLocale = from.fileLocale;
	status.openAui = from.openAui;
}
