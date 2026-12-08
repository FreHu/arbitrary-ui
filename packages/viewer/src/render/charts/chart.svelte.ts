import { tick } from 'svelte';
import { createAttachmentKey } from 'svelte/attachments';
import { inBackground } from '../in-background';
import { stringify } from '@arbitrary-ui/core/infer/json';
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

/** Holds where a mark's tooltip goes, in pixels inside the tooltip's box. */
export interface TipPlace {
	x: number;
	y: number;
}

/** Tells a mark from another by value: a number as itself, an object by its fields. */
const markKey = (m: unknown) =>
	typeof m === 'object' && m !== null ? stringify(m) : String(m);

/** Says, for a screen reader, the words of the tooltip the keys showed (keys). */
function liveRegion(figure: Element): HTMLElement {
	const found = figure.querySelector<HTMLElement>(':scope > .au-chart-live');
	if (found) return found;
	const live = document.createElement('span');
	live.className = 'au-chart-live';
	live.setAttribute('aria-live', 'polite');
	// Seen by no one, heard by screen readers.
	Object.assign(live.style, {
		position: 'absolute',
		width: '1px',
		height: '1px',
		overflow: 'hidden',
		clipPath: 'inset(50%)',
		whiteSpace: 'nowrap'
	});
	figure.append(live);
	return live;
}

/**
 * Tracks what the pointer is over and where, relative to `box`, for a chart's tooltip. A mouse shows it
 * by hovering. A finger has no hover: a tap shows it and it stays after the finger lifts, until a
 * tap on another mark or anywhere outside `box`. A finger dragging over the chart is scrolling.
 * The keyboard walks the marks too (keys). `keyOf` tells marks apart where their fields don't
 * (a treemap's box holds its whole cell).
 */
export class PointerTip<T> {
	active = $state<T>();
	at = $state<{ x: number; y: number }>();
	box = $state<HTMLElement>();
	#pinned = false;
	/** Maps each mark (by keyOf) to the elements `on` drew for it, for the keys to walk. */
	// Read on a key press only, never drawn from: not state.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	#drawn = new Map<string, { mark: T; els: Set<Element> }>();

	readonly keyOf: (m: T) => string;

	constructor(keyOf: (m: T) => string = markKey) {
		this.keyOf = keyOf;
	}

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
			},
			// Notes the element as the mark's, for the keys to walk the marks in the page's order.
			[createAttachmentKey()]: (el: Element) => {
				const key = this.keyOf(active);
				const entry = this.#drawn.get(key) ?? {
					mark: active,
					// Part of #drawn, not state.
					// eslint-disable-next-line svelte/prefer-svelte-reactivity
					els: new Set<Element>()
				};
				entry.mark = active;
				entry.els.add(el);
				this.#drawn.set(key, entry);
				return () => {
					entry.els.delete(el);
					if (!entry.els.size && this.#drawn.get(key) === entry)
						this.#drawn.delete(key);
				};
			}
		};
	}

	/**
	 * Lets the keyboard walk the marks; spread onto the chart's figure, which Tab reaches. Left and
	 * Right show the next or previous mark's tooltip, Up and Down too (a line of `perLine` in a grid),
	 * Home and End the first and last, Esc hides it. The marks are `marks` in reading order, each
	 * tooltip at `place`; without them, the marks `on` drew, in the page's order, each at its middle.
	 * A screen reader hears the tooltip's words.
	 */
	keys(
		o: {
			marks?: () => readonly T[];
			place?: (m: T) => TipPlace | undefined;
			perLine?: number;
		} = {}
	) {
		return {
			tabindex: 0,
			onkeydown: (e: KeyboardEvent & { currentTarget: HTMLElement }) =>
				this.#key(e, o),
			onfocusout: (e: FocusEvent & { currentTarget: HTMLElement }) => {
				if (!e.currentTarget.contains(e.relatedTarget as Node | null))
					this.leave();
			}
		};
	}

	/** Lists the marks the keys walk: the chart's own list, else what `on` drew, in the page's order. */
	#walked(marks?: () => readonly T[]): T[] {
		if (marks) return [...marks()];
		const first = (els: Set<Element>) => [...els].find((el) => el.isConnected);
		return [...this.#drawn.values()]
			.map((d) => ({ mark: d.mark, el: first(d.els) }))
			.filter((d): d is { mark: T; el: Element } => d.el !== undefined)
			.sort((a, b) =>
				a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING
					? -1
					: 1
			)
			.map((d) => d.mark);
	}

	/** Finds the middle of the element `on` drew for `m`, inside `box`. */
	#middle(m: T): TipPlace | undefined {
		const el = [...(this.#drawn.get(this.keyOf(m))?.els ?? [])].find(
			(e) => e.isConnected
		);
		if (!el || !this.box) return undefined;
		const r = el.getBoundingClientRect();
		const b = this.box.getBoundingClientRect();
		return {
			x: r.left + r.width / 2 - b.left,
			y: r.top + r.height / 2 - b.top
		};
	}

	#key(
		e: KeyboardEvent & { currentTarget: HTMLElement },
		o: {
			marks?: () => readonly T[];
			place?: (m: T) => TipPlace | undefined;
			perLine?: number;
		}
	) {
		// A key on a control inside (the legend, a treemap's group) is that control's.
		if (e.target !== e.currentTarget || e.altKey || e.ctrlKey || e.metaKey)
			return;
		if (e.key === 'Escape') {
			if (this.active === undefined) return;
			e.preventDefault();
			e.stopPropagation();
			this.leave();
			return;
		}
		const list = this.#walked(o.marks);
		if (!list.length) return;
		const line = o.perLine ?? 1;
		const at =
			this.active === undefined
				? -1
				: list.findIndex((m) => this.keyOf(m) === this.keyOf(this.active as T));
		const back = e.key === 'ArrowLeft' || e.key === 'ArrowUp';
		const step = {
			ArrowRight: 1,
			ArrowLeft: -1,
			ArrowDown: line,
			ArrowUp: -line
		}[e.key];
		let to: number;
		if (e.key === 'Home') to = 0;
		else if (e.key === 'End') to = list.length - 1;
		else if (step === undefined) return;
		// Nothing shown yet: the first mark going on, the last going back.
		else if (at < 0) to = back ? list.length - 1 : 0;
		else to = Math.min(list.length - 1, Math.max(0, at + step));
		e.preventDefault();
		const mark = list[to];
		this.active = mark;
		this.at = o.place?.(mark)
			?? this.#middle(mark)
			?? this.at ?? { x: 0, y: 0 };
		const figure = e.currentTarget;
		inBackground(
			tick().then(() => {
				const words = figure.querySelector('.au-chart-tip')?.textContent;
				if (words)
					liveRegion(figure).textContent = words.replace(/\s+/g, ' ').trim();
			})
		);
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
