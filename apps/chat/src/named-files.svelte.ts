// Holds the images and files the document names, for the viewer to show in it. Read as they are asked for, or where
// the chat app may ask the reader about each read, all with one, once the reader says so.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { FilePart } from './protocol';
import { unpacked, type Reader } from './reader';

/** Words why a file can't be shown, inside a sentence that names it. */
export const WHY = {
	tooLarge: 'chat.fileTooLarge',
	unreadable: 'chat.fileLocked',
	changed: 'chat.fileLocked',
	closed: 'chat.closed'
} as const;

interface Waiting {
	resolve: (found: Blob | undefined) => void;
	reject: (e: Error) => void;
}

/** Gives a file as the viewer takes it: undefined where there is none, an error with the reason where it can't be had. */
async function blobOf(found: FilePart): Promise<Blob | undefined> {
	if (!('refused' in found)) return new Blob([await unpacked(found.chunk)]);
	if (found.refused === 'missing') return undefined;
	throw new Error(t(WHY[found.refused]));
}

const keyOf = (view: string, path: string) => `${view} ${path}`;

export class NamedFiles {
	/** Says how many files wait for the reader to load them. */
	waiting = $state(0);
	loading = $state(false);
	readonly #reader: Reader;
	/** Holds the files asked for, by view and path as written: the viewer asks again as the document changes. */
	// Not state, as `waiting` below: nothing is drawn from either.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	readonly #files = new Map<string, Promise<Blob | undefined>>();
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	readonly #waiting = new Map<string, Waiting>();

	constructor(reader: Reader) {
		this.#reader = reader;
	}

	/** Reads the file the document names `path` (ViewerHost.localFile). */
	read = (path: string): Promise<Blob | undefined> => {
		const key = keyOf(this.#reader.view, path);
		let file = this.#files.get(key);
		if (!file) {
			file = this.#read(path);
			this.#files.set(key, file);
			// Asked for again, it may be read then.
			file.catch(() => this.#files.delete(key));
		}
		return file;
	};

	async #read(path: string): Promise<Blob | undefined> {
		const { view } = this.#reader;
		const found = await this.#reader.file(path);
		if (found) return blobOf(found);
		// The reader went on to another file meanwhile: read when they come back.
		if (view !== this.#reader.view) throw new Error(t('chat.fileLocked'));
		return new Promise((resolve, reject) => {
			this.#waiting.set(path, { resolve, reject });
			this.waiting = this.#waiting.size;
		});
	}

	/** Loads the files that wait, with one tool call. */
	async load() {
		if (this.loading) return;
		this.loading = true;
		const { view } = this.#reader;
		try {
			const { files } = await this.#reader.files([...this.#waiting.keys()]);
			for (const [path, found] of Object.entries(files)) {
				let waits: Waiting | undefined;
				if (view === this.#reader.view) {
					waits = this.#waiting.get(path);
					this.#waiting.delete(path);
				}
				const blob = blobOf(found);
				if (waits) blob.then(waits.resolve, waits.reject);
				// What says how a file shows comes with it, and is asked for next.
				else {
					blob.catch(() => {});
					this.#files.set(keyOf(view, path), blob);
				}
			}
		} finally {
			this.waiting = this.#waiting.size;
			this.loading = false;
		}
	}

	/** Drops the wait for files of `view`, which shows no more; back in it, they are asked for again. */
	leave(view: string) {
		for (const path of this.#waiting.keys())
			this.#files.delete(keyOf(view, path));
		this.#waiting.clear();
		this.waiting = 0;
	}

	/** Forgets what was read: the document was read again, and its files may be others too. */
	forget() {
		if (this.#reader.freely) this.#files.clear();
	}
}
