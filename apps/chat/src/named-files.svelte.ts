// Holds the images and files the document names, for the viewer to show in it. Read as they are asked for, or where
// the chat app may ask the reader about each read, all with one, once the reader says so.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { FilePart } from './protocol';
import { unpacked, type Reader } from './reader';

/** Words why a file can't be shown, inside a sentence that names it. */
const WHY = {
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

export class NamedFiles {
	/** Says how many files wait for the reader to load them. */
	waiting = $state(0);
	loading = $state(false);
	readonly #reader: Reader;
	/** Holds the files asked for, by their paths as written: the viewer asks again as the document changes. */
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
		let file = this.#files.get(path);
		if (!file) {
			file = this.#read(path);
			this.#files.set(path, file);
			// Asked for again, it may be read then.
			file.catch(() => this.#files.delete(path));
		}
		return file;
	};

	async #read(path: string): Promise<Blob | undefined> {
		const found = await this.#reader.file(path);
		if (found) return blobOf(found);
		return new Promise((resolve, reject) => {
			this.#waiting.set(path, { resolve, reject });
			this.waiting = this.#waiting.size;
		});
	}

	/** Loads the files that wait, with one tool call. */
	async load() {
		if (this.loading) return;
		this.loading = true;
		try {
			const { files } = await this.#reader.files([...this.#waiting.keys()]);
			for (const [path, found] of Object.entries(files)) {
				const waits = this.#waiting.get(path);
				this.#waiting.delete(path);
				const blob = blobOf(found);
				if (waits) blob.then(waits.resolve, waits.reject);
				// What says how a file shows comes with it, and is asked for next.
				else {
					blob.catch(() => {});
					this.#files.set(path, blob);
				}
			}
		} finally {
			this.waiting = this.#waiting.size;
			this.loading = false;
		}
	}

	/** Forgets what was read: the document was read again, and its files may be others too. */
	forget() {
		if (this.#reader.freely) this.#files.clear();
	}
}
