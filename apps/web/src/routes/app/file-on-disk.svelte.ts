// Keeps the open file in step with its copy on disk: saving it, reading it again when it changes
// there, and what the page says about either (unsaved edits, a conflict, a file gone).
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { type ReadFile } from '@arbitrary-ui/core/input/decode';
import { uncertain } from '@arbitrary-ui/core/input/text-in';
import { fileTypeOf } from '@arbitrary-ui/core/plugins';
import { baseName } from '@arbitrary-ui/core/input/file-name';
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
	/** Shows the files beside the open one read again from disk, its data as it is. */
	showBeside(d: Loaded): void;
	/** Puts the text as saved in the editor, its cursor kept: a character went as an escape. */
	saved(text: string): void;
	/** Has what goes by the data's names follow `text`, once that is on disk. */
	wrote(text: string): Promise<void>;
	/** Asks whether to save the file as UTF-8, as its encoding lacks a character; false goes back to the text. */
	askUtf8(q: Unfit): Promise<boolean>;
	/** Says which files' encoding was guessed rather than known, after a save. */
	guessed(files: ReadFile[]): void;
}

/** Holds a character the open file's encoding lacks, and its place in the text. */
export interface Unfit {
	file: string;
	encoding: string;
	char: string;
	at: number;
}

export class FileOnDisk {
	/** Holds the open file's data as on disk, to tell whether the editor holds unsaved edits. */
	text = $state<string>();
	/** Marks options, CSS or a schema in no file until the reader clicks: they have no place, or couldn't be written. */
	needsPick = $state<Partial<Record<Sidecar, boolean>>>({});
	/** Holds the open file as changed on disk while the editor held unsaved edits. */
	conflict = $state<Loaded>();
	/**
	 * Holds the text of each file beside the data that another program changed since it was read, while its
	 * tab held the reader's own: neither is written over until the reader picks.
	 */
	besideConflicts = $state<Partial<Record<Sidecar, string>>>({});
	/** Holds what the last save wrote with an escape, as the file's encoding has no such character: the first, and how many. */
	escaped = $state<{
		encoding: string;
		char: string;
		as: string;
		count: number;
	}>();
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
		// Apart from the file: a theme's folder on a drive that is slow to answer doesn't hold it up.
		$effect(() => followDisk(() => this.ws.followThemes()));
	}

	/** Takes `d` as the file on disk now: read, or read again. */
	read(d: Loaded) {
		this.escaped = undefined;
		this.text = d.text;
	}

	/** Counts the documents opened, so a save finishing after another opened leaves it alone. */
	#opens = 0;

	/** Forgets the file before, once something else opens. */
	forget() {
		this.#opens++;
		this.text = undefined;
		this.escaped = undefined;
		this.conflict = undefined;
		this.besideConflicts = {};
		this.gone = false;
		this.rereadFailed = undefined;
		this.needsPick = {};
	}

	async save() {
		if (!this.dirty) return;
		const t = this.host.text();
		const opens = this.#opens;
		let saved = await this.ws.saveData(t);
		if (saved && saved !== 'refused' && saved.missing !== undefined) {
			const { missing: char, at, encoding } = saved;
			const file = baseName(this.ws.current?.path ?? '');
			const utf8 =
				opens === this.#opens
				&& (await this.host.askUtf8({ file, encoding, char, at }));
			// Back to the text, or on to another file: nothing is written.
			if (!utf8 || opens !== this.#opens) return;
			saved = await this.ws.saveData(t, true);
		}
		// Another document opened meanwhile: what the save found is about the one before.
		if (opens !== this.#opens) return;
		// Writing was refused in the browser's question: the edits stay unsaved.
		if (saved === 'refused') return;
		if (!saved?.file) {
			this.text = t;
			await this.host.wrote(t);
			return;
		}
		const { file, written } = saved;
		this.text = file.decoded.text;
		// Typed on meanwhile: that text stays, to be saved next.
		if (this.text !== t && this.host.text() === t) this.host.saved(this.text);
		this.host.guessed(uncertain(file.decoded) ? [file] : []);
		this.escaped = written.length
			? {
					encoding: file.decoded.encoding,
					...written[0],
					count: written.length
				}
			: undefined;
		await this.host.wrote(t);
	}

	/**
	 * Writes the open file's aui file, CSS or schema beside it, or marks them waiting for a file picked,
	 * or for the reader to pick between theirs and what another program wrote there meanwhile. `over`:
	 * the text there they saw and chose theirs over.
	 */
	async saveBeside(kind: Sidecar, src: string, over?: string) {
		if (!this.ws.current) return;
		const opens = this.#opens;
		const saved = await this.ws
			.saveSidecar(kind, src, over)
			.catch((e: unknown) => {
				// Locked, or read-only: it waits for a click, as one without a place does.
				if (opens === this.#opens) this.needsPick[kind] = true;
				throw e;
			});
		// Another document opened meanwhile: what the save found is about the one before.
		if (opens !== this.#opens) return;
		this.needsPick[kind] = saved === 'needs-pick';
		// Typed back to what was read, while the file says something else: that shows.
		if (saved === 'unchanged' && this.besideConflicts[kind] !== undefined)
			this.ws.readBesideAnew();
		this.besideConflicts[kind] =
			typeof saved === 'object' ? saved.changed : undefined;
	}

	/** Asks the reader for the file to write `kind` into, from a click. */
	async pickBeside(kind: Sidecar, src: string) {
		const saved = await this.ws.pickSidecar(kind, src);
		if (saved) this.needsPick[kind] = false;
		if (typeof saved === 'object') this.besideConflicts[kind] = saved.changed;
	}

	/** Reads the open file again on returning to the page, if it changed meanwhile. */
	async recheck() {
		// A theme file edited in another editor shows as soon as the page is back.
		inBackground(this.ws.refreshThemes());
		await this.reloadIfChanged();
	}

	/** Reads the open file and those beside it again if they changed on disk; with unsaved edits, the reader decides. */
	async reloadIfChanged() {
		let fresh, beside;
		try {
			fresh = await this.ws.changedOnDisk();
			beside = fresh ? undefined : await this.ws.besideChangedOnDisk();
		} catch (e) {
			this.rereadFailed = messageOf(e);
			return;
		}
		this.rereadFailed = undefined;
		this.gone = fresh === 'gone';
		if (fresh === 'gone') return;
		if (fresh && !this.dirty) {
			this.host.show(fresh);
			return;
		}
		// The data stays as edited; what is beside it doesn't wait for the reader's choice.
		if (fresh) this.conflict = fresh;
		else if (beside && this.conflict) {
			const { text, file } = this.conflict;
			this.conflict = { ...beside, text, file };
		}
		const around = fresh ?? beside;
		if (around) this.host.showBeside(around);
	}

	/** Shows the file as on disk now, dropping the edits: the conflict's way out. */
	takeConflict() {
		if (this.conflict) this.host.show(this.conflict);
		this.conflict = undefined;
	}
}
