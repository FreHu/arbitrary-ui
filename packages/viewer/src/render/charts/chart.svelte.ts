import { MAX_SERIES } from '@arbitrary-ui/core/infer/shapes/bars';
import { listOf, t } from '@arbitrary-ui/core/i18n/language.svelte';
import { countFormatter } from '../context';
import { seriesVar, tailStart } from './palette';

/** Caps how many folded groups "Other"'s tooltip names before it says how many more. */
export const OTHER_NAMED = 5;

/**
 * Builds what a slice or series says it holds: "Holds Brno, Ostrava and 4 more" for a folded "Other",
 * the biggest first; nothing for any other. `nameOf` names a folded value that isn't its own name yet,
 * called only for those named. Call it while a component starts, for the page's number format.
 */
export function otherHolds<T = string>(nameOf: (v: T) => string = String) {
	const count = countFormatter();
	return ({ folded }: { folded?: readonly T[] }) => {
		if (!folded?.length) return undefined;
		const named = folded.slice(0, OTHER_NAMED).map(nameOf);
		const more = folded.length - named.length;
		return t('group.otherHolds', {
			names: listOf(named, more ? 'unit' : 'conjunction'),
			count: more,
			n: count(more)
		});
	};
}

/** Turns `v` into a share of `of`: one decimal under 10%, none above; a dash when there is no total. */
export const share = (v: number, of: number) =>
	of ? `${((v / of) * 100).toFixed(v / of < 0.1 ? 1 : 0)}%` : '—';

/**
 * Builds a value axis from `lo` to `hi` in percent of the plot: `at` places a value, `span` sizes a
 * length. An empty range counts as 1 wide.
 */
export function percentScale(lo: number, hi: number) {
	const range = hi - lo || 1;
	return {
		lo,
		hi,
		at: (n: number) => ((n - lo) / range) * 100,
		span: (n: number) => (n / range) * 100
	};
}

/** Label every k-th slot, so labels `gap` pixels wide on slots `slot` pixels wide don't collide. */
export const labelStride = (slot: number, gap: number) =>
	Math.max(1, Math.ceil(gap / Math.max(slot, 0.001)));

/**
 * Picks the palette color by position; the last of `count` is the neutral "Other" when the series
 * were folded into it (`other`). Without a fold, a position past the palette's end goes neutral too.
 */
export const seriesFill = (i: number, count: number, other: boolean) =>
	`var(${seriesVar(i, other ? count - 1 : tailStart(count))})`;

/**
 * Picks the color of overlay line `k`: the palette slot after the `count` series' own. When the
 * series use every slot, the line takes the ink color, so it never shares a color with a series
 * or with "Other".
 */
export const overlayFill = (k: number, count: number) =>
	count + k < MAX_SERIES
		? `var(${seriesVar(count + k)})`
		: 'var(--color-ink-soft)';

/**
 * Tracks what the pointer is over and where, relative to `box`, for a chart's tooltip. A mouse shows it
 * by hovering. A finger has no hover: a tap shows it and it stays after the finger lifts, until a
 * tap on another mark or anywhere outside `box`. A finger dragging over the chart is scrolling.
 */
export class PointerTip<T> {
	active = $state<T>();
	at = $state<{ x: number; y: number }>();
	box = $state<HTMLElement>();
	#pinned = false;

	#away = (e: PointerEvent) => {
		// The path, not the target: from inside a shadow root the target is the root's host.
		if (!this.box?.isConnected || !e.composedPath().includes(this.box))
			this.leave();
	};

	/** Builds the pointer handlers for one mark; `follow: false` for one whose tooltip doesn't move. */
	on(active: T, follow = true) {
		return {
			onpointermove: (e: PointerEvent) => {
				if (e.pointerType !== 'touch') this.#show(e, active, follow);
			},
			onpointerdown: (e: PointerEvent) => {
				if (e.pointerType !== 'touch') return;
				this.#show(e, active, follow);
				if (this.#pinned) return;
				this.#pinned = true;
				document.addEventListener('pointerdown', this.#away, true);
			},
			onpointerleave: (e: PointerEvent) => {
				if (!(e.pointerType === 'touch' && this.#pinned)) this.leave();
			}
		};
	}

	#show(e: PointerEvent, active: T, follow: boolean) {
		this.active = active;
		if (!follow || !this.box) return;
		const r = this.box.getBoundingClientRect();
		this.at = { x: e.clientX - r.left, y: e.clientY - r.top };
	}

	leave() {
		this.active = undefined;
		this.at = undefined;
		this.#pinned = false;
		document.removeEventListener('pointerdown', this.#away, true);
	}
}

/**
 * Changes each time the page's fonts finish loading. Text measured before a web font arrives is
 * measured in the fallback, narrower or wider: a measurement that reads it is taken again.
 */
export const fonts = new (class {
	loaded = $state(0);
	constructor() {
		globalThis.document?.fonts?.addEventListener(
			'loadingdone',
			() => this.loaded++
		);
	}
})();
