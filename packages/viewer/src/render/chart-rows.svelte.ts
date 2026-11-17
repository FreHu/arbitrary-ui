// A chart drawn as rows, in SVG: each row's name, its track, its figure (bars across, box plots).
import { fonts } from './chart.svelte';

/** A row's height and the room between rows. */
export const ROW = 16;
export const ROW_GAP = 4;
/** Room between a row's name, its track and its figure. */
const COLUMN_GAP = 12;
/** The narrowest a track gets; the names give way first. */
const MIN_TRACK = 128;

/** The top of row `i`. */
export const rowY = (i: number) => i * (ROW + ROW_GAP);

/** How wide text is in `probe`'s font, measured again when the page's fonts finish loading. */
export function textWidth(probe: Element | undefined): (s: string) => number {
	void fonts.loaded;
	const ctx = document.createElement('canvas').getContext('2d');
	if (!probe || !ctx) return (s) => s.length * 7;
	ctx.font = getComputedStyle(probe).font;
	return (s) => ctx.measureText(s).width;
}

/**
 * Where a row chart's columns go in `width`: the names as wide as the widest (cut to leave the
 * track `MIN_TRACK`), the figures as wide as the widest drawn, the track between.
 */
export class ChartRows {
	width = $state(0);
	/** A hidden name, in the names' style, to measure them against. */
	probe = $state<SVGTextElement>();
	/** The figures as drawn: in tabular digits, which a canvas can't measure. */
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
			const drawn = this.values?.querySelectorAll<SVGTextElement>('text') ?? [];
			this.#valueRoom = Math.max(
				0,
				...[...drawn].map((v) => v.getComputedTextLength())
			);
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

	/** `name` cut to fit the names' room, with an ellipsis where it was cut. */
	fit(name: string): string {
		if (this.#measure(name) <= this.nameRoom) return name;
		let n = name.length;
		while (n > 1 && this.#measure(`${name.slice(0, n)}…`) > this.nameRoom) n--;
		return `${name.slice(0, n)}…`;
	}

	/** Where `percent` of the track is. */
	x = (percent: number) => this.trackX + (this.trackW * percent) / 100;
}
