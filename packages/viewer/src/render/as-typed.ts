// Puts what is typed in a field into the document as the reader pauses, for a host whose document is unsaved from then
// on, as a text editor's is (ValueEditing.typed). Its first change goes in at once.
import type { ValueEditing } from './context';
import { inBackground } from './in-background';

/** Writes what is typed so far in a field into the document, by its editing. */
export interface LiveWrites<T extends unknown[]> {
	write(...typed: T): Promise<string | undefined>;
	/** Takes back what was written since the field opened or `keep`; `open`, the field stays. */
	takeBack(open?: boolean): Promise<void>;
	/** Has what is written stay whatever comes next: the reader saved it. */
	keep(): Promise<void>;
}

/** Gives a field's way to write what is typed so far with `write`; undefined where the host takes a text only once it is done. */
export const liveWrites = <T extends unknown[]>(
	edit: ValueEditing,
	write: LiveWrites<T>['write']
): LiveWrites<T> | undefined =>
	edit.asTyped
		? {
				write: (...typed) => edit.typed(() => write(...typed)),
				takeBack: (open) => edit.takeBack(open),
				keep: () => edit.keep()
			}
		: undefined;

/** Sets how long (ms) typing pauses before it is written. */
const PAUSE = 300;
/** Limits how long (ms) typing without a pause goes unwritten. */
const LONGEST = 1500;
/** Sets how many times longer than a write takes the pause is: a large document isn't read again all the time. */
const PER_COST = 8;

export class AsTyped {
	readonly #write: () => Promise<boolean>;
	#timer: ReturnType<typeof setTimeout> | undefined;
	/** Remembers since when something is typed that isn't written. */
	#since: number | undefined;
	#begun = false;
	#cost = 0;
	/** Counts the writes on their way. */
	#writing = 0;
	/** Holds the write on its way; the next one waits for it. */
	#running: Promise<unknown> = Promise.resolve();

	/** `write` writes what the field holds by then, where it isn't written yet; resolves to whether the document has it. */
	constructor(write: () => Promise<boolean>) {
		this.#write = write;
	}

	/** Hears that the field's text changed. */
	hear() {
		clearTimeout(this.#timer);
		const now = performance.now();
		this.#since ??= now;
		const pause = Math.max(PAUSE, this.#cost * PER_COST);
		const longest = Math.max(LONGEST, pause);
		const wait = this.#begun
			? Math.min(pause, Math.max(0, this.#since + longest - now))
			: 0;
		this.#begun = true;
		this.#timer = setTimeout(() => inBackground(this.flush()), wait);
	}

	/** Writes what is typed now; resolves to whether the document has it. */
	flush(): Promise<boolean> {
		this.stop();
		const run = this.#running.then(async () => {
			const start = performance.now();
			const taken = await this.#write();
			this.#cost = performance.now() - start;
			return taken;
		});
		this.#writing++;
		this.#running = run.catch(() => undefined).finally(() => this.#writing--);
		return run;
	}

	/** Tells whether a write is on its way: what it writes isn't in the document yet. */
	get writing() {
		return this.#writing > 0;
	}

	/** Writes nothing more by itself: the field is closing. */
	stop() {
		clearTimeout(this.#timer);
		this.#timer = this.#since = undefined;
	}
}
