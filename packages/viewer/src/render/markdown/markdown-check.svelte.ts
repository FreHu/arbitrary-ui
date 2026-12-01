// Says whether a markdown file can be read on the page without freezing it. Some texts take
// micromark far longer than their length (unclosed emphasis, deep nesting: see the micromark
// backlog), and reading happens on the page, where nothing can stop it. So a long markdown text is
// first read in a worker (markdown-check.worker.ts), only for how long that takes: done within
// LIMIT, the page reads it; not, the worker is stopped and the file is shown as its text. Inline,
// so every host's single-file bundle carries it. Where no worker can start (a Chromium extension's
// pages refuse blob: workers), the page reads every text as before.
import { isMarkdownName } from '@arbitrary-ui/core/infer/markdown';
import CheckWorker from './markdown-check.worker?worker&inline';
import { WorkerChannel } from '../worker-channel';

/** Says how a text may be read: on the page, not yet known, or as its text alone. */
export type MarkdownVerdict = 'fine' | 'checking' | 'slow';

/** Gives the time a worker may take to read a text before it counts as too slow for the page. */
const LIMIT = 2000;
/** Skips the check below this many characters: the slowest texts known this short read in tens of milliseconds. */
const SHORT = 8 * 1024;
/** Keeps the verdicts on this many texts: an edited file is checked again, the last few aren't. */
const KEPT = 8;

class MarkdownCheck {
	/** Holds the verdicts given, as state: a reading that asked while checking runs again on one. */
	#verdicts = $state.raw(new Map<string, 'fine' | 'slow'>());
	#id = 0;
	#pending?: { id: number; text: string; timer: ReturnType<typeof setTimeout> };
	#waiting: { text: string; then: () => void }[] = [];
	#channel = new WorkerChannel<{ id: number; text: string }, { id: number }>({
		worker: () => new CheckWorker(),
		// No handler: on the page the check would freeze it as the reading would.
		onReply: (r) => {
			if (r.id === this.#pending?.id) this.#settle('fine');
		},
		// No worker after all, or it failed: the page reads the text, as without the check.
		onLost: () => queueMicrotask(() => this.#settle('fine'))
	});

	/**
	 * Says whether `text`, named `name`, may be read on the page. While it is checking, `then` runs once
	 * the verdict is in (state readers rerun on their own). Never writes state itself: a `$derived` asks.
	 */
	verdict(text: string, name?: string, then?: () => void): MarkdownVerdict {
		if (!name || !isMarkdownName(name) || text.length < SHORT) return 'fine';
		if (this.#channel.onPage) return 'fine';
		const known = this.#verdicts.get(text);
		if (known) return known;
		if (then) this.#waiting.push({ text, then });
		if (this.#pending?.text !== text) this.#start(text);
		return 'checking';
	}

	#start(text: string) {
		if (this.#pending) {
			clearTimeout(this.#pending.timer);
			this.#channel.restart();
		}
		const id = ++this.#id;
		this.#pending = {
			id,
			text,
			timer: setTimeout(() => {
				if (this.#pending?.id !== id) return;
				this.#channel.restart();
				this.#settle('slow');
			}, LIMIT)
		};
		this.#channel.send({ id, text });
	}

	#settle(verdict: 'fine' | 'slow') {
		const pending = this.#pending;
		if (!pending) return;
		clearTimeout(pending.timer);
		this.#pending = undefined;
		// The newest last, the oldest let go past KEPT.
		this.#verdicts = new Map([
			...[...this.#verdicts]
				.filter(([t]) => t !== pending.text)
				.slice(1 - KEPT),
			[pending.text, verdict]
		]);
		const ready = this.#waiting.filter((w) => w.text === pending.text);
		this.#waiting = this.#waiting.filter((w) => w.text !== pending.text);
		for (const w of ready) w.then();
	}
}

/** Checks markdown texts for every viewer on the page: one worker at a time. */
export const markdownCheck = new MarkdownCheck();
