import { untrack } from 'svelte';
import { inBackground } from './in-background';

export interface AsyncValueOptions<T> {
	/**
	 * Frees a value no longer shown: the one a newer load replaced, the one shown when the component
	 * went, and one that arrived after it was no longer wanted (`ImageBitmap.close`, `URL.revokeObjectURL`).
	 */
	dispose?: (value: Exclude<T, undefined>) => void;
	/** Keeps showing the last value while the next one loads, in place of nothing. */
	keep?: boolean;
	/**
	 * Says a failed load to the reader, as `inBackground` does (on by default). Off where the component
	 * shows `error` its own way.
	 */
	report?: boolean;
}

/**
 * Loads a value from what `start` reads, in an effect, and loads it again when that changes. `start`
 * returns the work, or `undefined` when there is nothing to load. Only the newest load's result shows:
 * a slower, older one that settles later is dropped, and freed through `dispose`. The page draws at
 * once with what is there; `current` fills in when the work is done. Create it in a component.
 */
export class AsyncValue<T> {
	/** Holds the newest load's result; `undefined` until it settles, or while nothing is asked for. */
	current = $state.raw<T>();
	/** Holds why the newest load failed. */
	error = $state.raw<unknown>();
	/** Is true while the newest load runs. */
	pending = $state(false);

	readonly #dispose?: (value: Exclude<T, undefined>) => void;

	constructor(
		start: () => Promise<T> | undefined,
		{ dispose, keep = false, report = true }: AsyncValueOptions<T> = {}
	) {
		this.#dispose = dispose;
		$effect(() => {
			const work = start();
			untrack(() => {
				this.error = undefined;
				this.pending = !!work;
				if (!work || !keep) this.#show(undefined);
			});
			if (!work) return;
			let stale = false;
			const settled = work.then(
				(value) => {
					if (stale) {
						if (value !== undefined) dispose?.(value as Exclude<T, undefined>);
						return;
					}
					this.pending = false;
					this.#show(value);
				},
				(e: unknown) => {
					if (stale) return;
					this.pending = false;
					this.error = e;
					if (report) throw e;
				}
			);
			inBackground(settled);
			return () => {
				stale = true;
			};
		});
		// No dependencies: runs its cleanup only when the component goes.
		$effect(() => () => {
			this.#show(undefined);
		});
	}

	/** Shows `value` in place of the current one, freeing that one. */
	#show(value: T | undefined) {
		const old = untrack(() => this.current);
		if (old === value) return;
		this.current = value;
		if (old !== undefined) this.#dispose?.(old as Exclude<T, undefined>);
	}
}
