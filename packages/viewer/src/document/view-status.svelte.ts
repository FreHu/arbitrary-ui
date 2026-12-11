// Holds what a host's View button shows about the document's view: whether the reader changed it
// and hasn't saved it yet, where it saves, and the aui files its options come from. The viewer
// fills it; a host with a line of its own above the viewer (VS Code's toolbar) draws the button
// from it, where the viewer would otherwise show strips above the document.
import type { AuiFileUsed } from '@arbitrary-ui/core/input/sidecar-options';

export class ViewStatus {
	/** Tells whether the reader changed the view and it isn't saved yet. */
	unsaved = $state(false);
	/** Names the aui file Save view writes; unset, the host asks for one. */
	file = $state<string>();
	/** Tells that the aui file isn't JSON, so nothing can be written into it. */
	invalid = $state(false);
	/** Lists the aui files the options come from, with how many options each gives. */
	auiFiles = $state<readonly AuiFileUsed[]>([]);
	/** Saves the view; unset where the host can't keep it. */
	save = $state<() => void>();
	/** Saves it and turns on saving at once; unset where the host keeps no such setting. */
	always = $state<() => void>();
	/** Goes back to the view the aui file describes. */
	discard = $state<() => void>();
	/** Opens one of `auiFiles`; unset, they're only named. */
	openAui = $state<(file: AuiFileUsed) => void>();
}
