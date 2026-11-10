import { flushSync } from 'svelte';

/**
 * Printing: what the components lay out differently on paper. `on` from the browser's
 * `beforeprint` to its `afterprint`; the components react to it at once (flushSync), so the print
 * lays out what they render for paper, then each registered `fit` runs on that layout.
 */
export const printing = $state({ on: false, landscape: false });

/** Printable width, in CSS pixels, with layout.css' 12 mm margins: the narrower of A4 and Letter. */
export const PORTRAIT_PX = ((210 - 24) * 96) / 25.4;
export const LANDSCAPE_PX = ((279.4 - 24) * 96) / 25.4;

type Fit = () => void;
// Callbacks, not state: nothing renders from it.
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

let style: HTMLStyleElement | undefined;

function before() {
	printing.on = true;
	printing.landscape = false;
	flushSync();
	for (const fit of fits) fit();
	flushSync();
	if (printing.landscape) {
		style = document.createElement('style');
		style.textContent = '@page { size: landscape; }';
		document.head.append(style);
	}
}

function after() {
	printing.on = false;
	printing.landscape = false;
	style?.remove();
	style = undefined;
}

if (typeof window !== 'undefined') {
	addEventListener('beforeprint', before);
	addEventListener('afterprint', after);
}
