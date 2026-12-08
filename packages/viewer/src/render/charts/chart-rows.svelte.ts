// Draws a chart as rows, in SVG: each row's name, its track, its figure (bars across, box plots).
import { cutText } from '@arbitrary-ui/core/infer/shorten';
import { canvasFont } from '../canvas-font';
import { fonts } from './chart.svelte';

/** Sets a row's height and the room between rows. */
export const ROW = 16;
export const ROW_GAP = 4;
/** Sets the room between a row's name, its track and its figure. */
const COLUMN_GAP = 12;
/** Sets the narrowest a track gets; the names give way first. */
const MIN_TRACK = 128;

/** Returns the top of row `i`. */
export const rowY = (i: number) => i * (ROW + ROW_GAP);

/** Measures how wide text is in `probe`'s font, and again when the page's fonts finish loading. */
export function textWidth(probe: Element | undefined): (s: string) => number {
	void fonts.loaded;
	const ctx = document.createElement('canvas').getContext('2d');
	if (!probe || !ctx) return (s) => s.length * 7;
	ctx.font = canvasFont(getComputedStyle(probe));
	return (s) => ctx.measureText(s).width;
}

/**
 * Measures the widest `<text>` drawn in `group`, in the font and digits it's drawn in (tabular
 * digits, which a canvas can't measure). It reads the page's layout: call it from an effect.
 */
export function widestText(group: Element | undefined): number {
	const drawn = group?.querySelectorAll<SVGTextElement>('text') ?? [];
	return Math.max(0, ...[...drawn].map((t) => t.getComputedTextLength()));
}

/**
 * Places a row chart's columns in `width`: the names as wide as the widest (cut to leave the
 * track `MIN_TRACK`), the figures as wide as the widest drawn, the track between.
 */
export class ChartRows {
	width = $state(0);
	/** Holds a hidden name, in the names' style, to measure them against. */
	probe = $state<SVGTextElement>();
	/** Holds the figures as drawn: in tabular digits, which a canvas can't measure. */
	values = $state<SVGGElement>();
	#valueRoom = $state(0);
	#names: () => string[] = () => [];
	#measure = $derived(textWidth(this.probe));

	constructor(names: () => string[]) {
		this.#names = names;
		// At the right edge, the figures don't move with the track: measured once drawn, it settles.
		$effect(() => {
			void this.#names();
			void this.width;
			void fonts.loaded;
			this.#valueRoom = widestText(this.values);
		});
	}

	nameRoom = $derived(
		Math.min(
			Math.max(0, ...this.#names().map((n) => this.#measure(n))),
			Math.max(0, this.width - this.#valueRoom - 2 * COLUMN_GAP - MIN_TRACK)
		)
	);

	trackX = $derived(this.nameRoom + COLUMN_GAP);
	trackW = $derived(
		Math.max(1, this.width - this.nameRoom - this.#valueRoom - 2 * COLUMN_GAP)
	);

	/** Cuts `name` to fit the names' room, with an ellipsis where it was cut. */
	fit(name: string): string {
		if (this.#measure(name) <= this.nameRoom) return name;
		let n = name.length;
		while (n > 1 && this.#measure(`${cutText(name, n)}…`) > this.nameRoom) n--;
		return `${cutText(name, n)}…`;
	}

	/** Finds where `percent` of the track is. */
	x = (percent: number) => this.trackX + (this.trackW * percent) / 100;
}
