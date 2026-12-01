import { flushSync } from 'svelte';

/**
 * Holds the print state: what the components lay out differently on paper. `on` from the browser's
 * `beforeprint` to its `afterprint`; the components react to it at once (flushSync), so the print
 * lays out what they render for paper, then each registered `fit` runs on that layout.
 */
export const printing = $state({ on: false, landscape: false });

/** Holds the printable width, in CSS pixels, with layout.css' 12 mm margins: the narrower of A4 and Letter. */
export const PORTRAIT_PX = ((210 - 24) * 96) / 25.4;
export const LANDSCAPE_PX = ((279.4 - 24) * 96) / 25.4;

type Fit = () => void;
// Holds callbacks, not state: nothing renders from it.
// eslint-disable-next-line svelte/prefer-svelte-reactivity
const fits = new Set<Fit>();

/**
 * Runs `fit` on the layout made for printing, before the page is printed: a table measures
 * itself and decides what fits. Returns what stops it.
 */
export function onPrint(fit: Fit): () => void {
	fits.add(fit);
	return () => fits.delete(fit);
}

/** Limits how far a printed table is scaled down to the page: not below this. */
const MIN_PRINT_SCALE = 0.6;

/**
 * Fits a table to paper as it prints: wider than a portrait page, it turns the page landscape and
 * scales the table down, not below MIN_PRINT_SCALE; still too wide, it keeps the columns that fit,
 * from the left (`cut`). Make it while the table's component starts: it runs effects.
 */
export class PrintedTable {
	/** Holds how many of the table's columns fit, when it is too wide for the page even scaled down. */
	cut = $state<{ shown: number; total: number }>();

	/** Takes the table's scrolling box, which holds the table and is scaled. */
	constructor(box: () => HTMLElement | undefined) {
		$effect(() => onPrint(() => this.#fit(box())));
		$effect(() => {
			if (printing.on) return;
			this.cut = undefined;
			const b = box();
			if (b) b.style.zoom = '';
		});
	}

	#fit(box: HTMLElement | undefined) {
		const table = box?.querySelector('table');
		if (!box || !table) return;
		const width = table.scrollWidth;
		if (width <= PORTRAIT_PX) return;
		printing.landscape = true;
		const scale = Math.min(1, Math.max(MIN_PRINT_SCALE, LANDSCAPE_PX / width));
		box.style.zoom = String(scale);
		if (width * scale <= LANDSCAPE_PX) return;
		const left = table.getBoundingClientRect().left;
		const heads = [...table.querySelectorAll('thead th[data-key]')];
		const shown = heads.filter(
			(th) => (th.getBoundingClientRect().right - left) * scale <= LANDSCAPE_PX
		).length;
		this.cut = { shown: Math.max(1, shown), total: heads.length };
	}
}

/**
 * Puts the sheets' page number at the bottom right. Any margin box replaces the browser's own header and
 * footer, which would print the page's address and title.
 */
const PAGE_NUMBER = `@page { @bottom-right {
	content: counter(page) " / " counter(pages);
	font-family: system-ui, sans-serif; font-size: 8pt; color: #71717a;
} }`;

let style: HTMLStyleElement | undefined;

function before() {
	if (printing.on) return;
	printing.on = true;
	printing.landscape = false;
	flushSync();
	for (const fit of fits) fit();
	flushSync();
	style = document.createElement('style');
	style.textContent =
		PAGE_NUMBER + (printing.landscape ? '@page { size: landscape; }' : '');
	document.head.append(style);
}

function after() {
	printing.on = false;
	printing.landscape = false;
	style?.remove();
	style = undefined;
}

/**
 * Prints from script. `window.print()` pauses the page before `beforeprint`, and a paused page
 * can't render a new Svelte block (Chromium refuses Svelte's Trusted Types callback), so the
 * paper layout renders first.
 */
export function printPage() {
	before();
	print();
}

if (typeof window !== 'undefined') {
	addEventListener('beforeprint', before);
	addEventListener('afterprint', after);
}
