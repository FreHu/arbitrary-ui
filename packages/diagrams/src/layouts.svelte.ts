// Lays out the diagrams dagre places (layout.ts) without holding up the page: a small one on the
// spot, as it is drawn, a bigger one in a worker (layout.worker.ts) while the diagram shows what it
// showed before, or a frame of about its size on its first draw. Layouts are kept by what was laid
// out (layout-cache.ts), so a layout choice switched back is drawn at once.
import { WorkerChannel } from '@arbitrary-ui/viewer/render/worker-channel';
import { runLayout } from './dagre-run';
import type { LayoutJob } from './layout';
import { LayoutCache, layoutKey } from './layout-cache';
import { estimateSize, layoutCost, SYNC_UP_TO } from './layout-estimate';
import {
	layoutHandler,
	type LayoutMessage,
	type LayoutReply
} from './layout-handler';
import { LayoutQueue } from './layout-queue';
import LayoutWorker from './layout.worker?worker&inline';

const cache = new LayoutCache();

const channel = new WorkerChannel<LayoutMessage, LayoutReply>({
	worker: () => new LayoutWorker(),
	// A host that refuses workers lays out on the page, as it did before there was one.
	handler: layoutHandler,
	onReply: (r) => queue.reply(r),
	// The worker failed mid-layout (out of memory): the page lays it out, slow as that is.
	onLost: () => {
		channel.toPage();
		queue.lost();
	}
});

const queue = new LayoutQueue({
	send: (m) => channel.send(m),
	restart: () => channel.restart(),
	cache
});

/** Says what a diagram shows: its layout, or while that is under way, the last one or a size to hold. */
export interface Shown<T> {
	/** Holds the layout drawn: the one asked for, or while that runs, the one before it. */
	placed?: T;
	/** Says a layout is under way, and `placed`, if any, is the one before it. */
	pending: boolean;
	/** Holds about the size the drawing will have, while there is none to show yet. */
	estimate?: { width: number; height: number };
}

/** Returns Diagram.svelte's size and `layingOut` for what a diagram shows. */
export function layingOut(shown: Shown<{ width: number; height: number }>): {
	width: number;
	height: number;
	layingOut?: 'first' | 'again';
} {
	const size = shown.placed ?? shown.estimate ?? { width: 0, height: 0 };
	return {
		width: size.width,
		height: size.height,
		...(shown.pending ? { layingOut: shown.placed ? 'again' : 'first' } : {})
	};
}

/**
 * Holds one diagram's layout, laid out again whenever what `job` reads changes. Create it as the
 * component starts: it drops its request when the component goes.
 */
export class DagreLayout<T> {
	#job: () => LayoutJob<T> | undefined;
	/** Counts layouts that came in from the worker, to read the cache again. */
	#arrived = $state(0);
	#last?: T;

	constructor(job: () => LayoutJob<T> | undefined) {
		this.#job = job;
		$effect(() => () => queue.drop(this));
	}

	readonly shown: Shown<T> = $derived.by(() => {
		void this.#arrived;
		const job = this.#job();
		if (!job) return { pending: false };
		const key = layoutKey(job.request);
		let result = cache.get(key);
		if (!result && (layoutCost(job.request) <= SYNC_UP_TO || channel.onPage)) {
			result = runLayout(job.request);
			cache.set(key, result);
		}
		if (result) {
			// Asked for nothing else meanwhile: a request still lined up is no longer wanted.
			queue.drop(this);
			this.#last = job.finish(result);
			return { placed: this.#last, pending: false };
		}
		queue.ask(this, key, job.request, () => this.#arrived++);
		return this.#last
			? { placed: this.#last, pending: true }
			: { pending: true, estimate: estimateSize(job.request) };
	});
}
