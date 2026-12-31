// Tells whether a markdown page shows its outline: the reader's choice from the corner's button, kept for
// the next document they open.
import { createContext } from 'svelte';
import { PICKS, picks } from '../picks.svelte';

/** Gives whether outlines show, for a component to read and change: call it as the component starts. */
export function outlineShown() {
	const kept = picks();
	return {
		get shown() {
			return kept.get(PICKS.outline) !== 'off';
		},
		set shown(on: boolean) {
			kept.set(PICKS.outline, on ? 'on' : 'off');
		}
	};
}

/**
 * Holds whether the markdown page showing has an outline once the files it embeds have loaded, for
 * the corner's button: their headings count too, and only the page knows them.
 */
export class OutlineFound {
	has = $state(false);
}

export const [getOutlineFound, setOutlineFound, hasOutlineFound] =
	createContext<OutlineFound>();
