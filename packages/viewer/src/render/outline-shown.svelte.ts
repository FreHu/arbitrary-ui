// Remembers whether a markdown page shows its outline: the reader's choice from the corner's button,
// kept for the next document they open.
import { createContext } from 'svelte';

/** Holds whether outlines show; the reader hides them from the document's corner. */
export const outline = $state({ shown: true });

/**
 * Holds whether the markdown page showing has an outline once the files it embeds have loaded, for
 * the corner's button: their headings count too, and only the page knows them.
 */
export class OutlineFound {
	has = $state(false);
}

export const [getOutlineFound, setOutlineFound, hasOutlineFound] =
	createContext<OutlineFound>();
