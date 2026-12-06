// Keeps the open file in step with its copy on disk: saving it, reading it again when it changes
// there, and what the page says about either (unsaved edits, a conflict, a file gone).
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { uncertain, type ReadFile } from '@arbitrary-ui/core/input/decode';
import { fileTypeOf } from '@arbitrary-ui/core/plugins';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import { followDisk } from '#web/workspace/follow.ts';
import type {
	Loaded,
	Sidecar,
	Workspace
} from '#web/workspace/workspace.svelte.ts';

/** Describes what the page lends: the editor's text, and how it shows what it reads. */
export interface FileOnDiskHost {
	text(): string;
	/** Shows the open file read again from disk, as on opening it. */
	show(d: Loaded): void;
	/** Says which files' encoding was guessed rather than known, after a save. */
	guessed(files: ReadFile[]): void;
}

export class FileOnDisk {
	/** Holds the open file's data as on disk, to tell whether the editor holds unsaved edits. */
	text = $state<string>();
	/** Marks a single file's options or CSS with nowhere to go until the reader picks a file for them. */
	needsPick = $state<Partial<Record<Sidecar, boolean>>>({});
	/** Holds the open file as changed on disk while the editor held unsaved edits. */
	conflict = $state<Loaded>();
	/** Holds what the last save lacked: the file's encoding has no such character, so it went as UTF-8. */
	savedAsUtf8 = $state<{ file: string; encoding: string; char: string }>();
	/** Says the open file isn't on disk any more: what shows is the text as last read. */
	gone = $state(false);
	/** Holds why reading the open file again failed, while it keeps failing (a sidecar deleted mid-read). */
	rereadFailed = $state<string>();
	/** Says the editor holds edits the file on disk doesn't; a file read from its bytes is a document about it, never saved back. */
	readonly dirty = $derived.by(() => {
		const at = this.ws.current;
		return (
			!!at
			&& !fileTypeOf(at.path ?? '')?.document
			&& this.text !== undefined
			&& this.host.text() !== this.text
		);
	});

	readonly ws: Workspace;
	readonly host: FileOnDiskHost;

	constructor(ws: Workspace, host: FileOnDiskHost) {
		this.ws = ws;
		this.host = host;
		// A file something else writes to, a log, follows along while the page is in view.
		$effect(() => followDisk(() => this.reloadIfChanged()));
	}

	/** Takes `d` as the file on disk now: read, or read again. */
	read(d: Loaded) {
		this.savedAsUtf8 = undefined;
		this.text = d.text;
	}

	/** Counts the documents opened, so a save finishing after another opened leaves it alone. */
	#opens = 0;

	/** Forgets the file before, once something else opens. */
	forget() {
		this.#opens++;
		this.text = undefined;
		this.savedAsUtf8 = undefined;
		this.conflict = undefined;
		this.gone = false;
		this.rereadFailed = undefined;
		this.needsPick = {};
	}

	async save() {
		if (!this.dirty) return;
		const t = this.host.text();
		const opens = this.#opens;
		const saved = await this.ws.saveData(t);
		// Another document opened meanwhile: what the save found is about the one before.
		if (opens !== this.#opens) return;
		// Writing was refused in the browser's question: the edits stay unsaved.
		if (saved === 'refused') return;
		this.text = t;
		if (!saved) return;
		this.host.guessed(uncertain(saved.file.decoded) ? [saved.file] : []);
		this.savedAsUtf8 = saved.missing && {
			file: saved.file.name,
			...saved.missing
		};
	}

	/** Writes the open file's aui file, CSS or schema beside it, or marks them waiting for a file picked. */
	async saveBeside(kind: Sidecar, src: string) {
		if (!this.ws.current) return;
		this.needsPick[kind] =
			(await this.ws.saveSidecar(kind, src)) === 'needs-pick';
	}

	/** Asks the reader for the file to write `kind` into, from a click. */
	async pickBeside(kind: Sidecar, src: string) {
		if (await this.ws.pickSidecar(kind, src)) this.needsPick[kind] = false;
	}

	/** Reads the open file again on returning to the page, if it changed meanwhile. */
	async recheck() {
		// A theme file edited in another editor shows as soon as the page is back.
		inBackground(this.ws.refreshThemes());
		await this.reloadIfChanged();
	}

	/** Reads the open file again if it changed on disk; with unsaved edits, the reader decides. */
	async reloadIfChanged() {
		let fresh;
		try {
			fresh = await this.ws.changedOnDisk();
		} catch (e) {
			this.rereadFailed = messageOf(e);
			return;
		}
		this.rereadFailed = undefined;
		this.gone = fresh === 'gone';
		if (!fresh || fresh === 'gone') return;
		if (this.dirty) this.conflict = fresh;
		else this.host.show(fresh);
	}

	/** Shows the file as on disk now, dropping the edits: the conflict's way out. */
	takeConflict() {
		if (this.conflict) this.host.show(this.conflict);
		this.conflict = undefined;
	}
}
