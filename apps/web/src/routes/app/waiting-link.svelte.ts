import { toast } from '@arbitrary-ui/viewer/render/toast';
import { supported } from '#web/workspace/handover.ts';
import type { Current, Workspace } from '#web/workspace/workspace.svelte.ts';
import { findLinked, type FolderFile } from './address.ts';
import { whyClosed } from './folder-kinds';

/** Describes why a link's file in a folder couldn't open yet. */
export interface Waiting {
	link: FolderFile;
	problem: 'reconnect' | 'unknown' | 'missing' | 'unsupported';
	/** Names the remembered folder to read again. */
	id?: string;
}

/**
 * Holds a link's file in a folder that couldn't open yet: the banner says why, and the address keeps
 * naming it until the reader opens something else.
 */
export class WaitingLink {
	#ws: Workspace;
	#openDoc: (at: Current) => Promise<void>;
	#shownKey: () => string;

	/** Holds the link waiting, and what showed when it started to: something else showing ends it. */
	waiting = $state<Waiting & { over: string }>();

	/**
	 * Opens files with `openDoc`. `shownKey` names what shows; once it names something else, the link
	 * waits no more. Call while a component starts, as it sets up an effect.
	 */
	constructor(
		ws: Workspace,
		openDoc: (at: Current) => Promise<void>,
		shownKey: () => string
	) {
		this.#ws = ws;
		this.#openDoc = openDoc;
		this.#shownKey = shownKey;
		$effect(() => {
			if (this.waiting && shownKey() !== this.waiting.over)
				this.waiting = undefined;
		});
	}

	/**
	 * Opens a link's file in a folder where the folder is remembered and may be read; else says why not.
	 * `openDoc` opens it another way than a click does: as the visit starts.
	 */
	async tryOpen(
		link: FolderFile,
		openDoc = this.#openDoc
	): Promise<Waiting | undefined> {
		if (!supported()) return { link, problem: 'unsupported' };
		const ws = this.#ws;
		const found = await findLinked(ws.opened, link, (id, p) =>
			ws.inFolder(id, p)
		);
		if ('open' in found) {
			await openDoc(found.open);
			return undefined;
		}
		if ('reconnect' in found)
			return { link, problem: 'reconnect', id: found.reconnect };
		return { link, problem: 'missing' in found ? 'missing' : 'unknown' };
	}

	/** Makes `w` the link waiting, over what shows now; undefined ends the wait. */
	wait(w: Waiting | undefined) {
		this.waiting = w && { ...w, over: this.#shownKey() };
	}

	/** Opens a link's file, or waits on it saying why it can't open yet. */
	async open(link: FolderFile) {
		this.wait(await this.tryOpen(link));
	}

	/** Reads the folder again, or picks it, then opens the waiting link's file: the banner's button. */
	async retry() {
		const w = this.waiting;
		if (!w) return;
		if (w.id) {
			const view = await this.#ws.reconnect(w.id);
			const why = view && whyClosed(view);
			if (why) toast(why, undefined, { tone: 'warn' });
			else await this.open(w.link);
			return;
		}
		const o = await this.#ws.pickFolder();
		// Whatever the folder picked is called, the link's path is looked for in it.
		if (o) await this.open({ ...w.link, folder: o.entry.name });
	}
}
