import type { Fonts, TextSize } from './types';

// `root` carries the scheme: the page's html, or a viewer's own element in a shadow root.

/** Sets which fonts the page draws in (`data-fonts`, which tokens.css reads). */
export function useFonts(
	fonts: Fonts = 'app',
	root: HTMLElement = document.documentElement
) {
	root.dataset.fonts = fonts;
}

/** Sets the text's size (`data-text-size`, which tokens.css scales the page's font size by). */
export function useTextSize(
	size: TextSize = 'default',
	root: HTMLElement = document.documentElement
) {
	root.dataset.textSize = size;
}

/**
 * Prints in light colours whatever the screen shows: paper is white, and dark ink costs less
 * than a dark page. `data-theme` turns light before printing, so themes and canvas charts redraw
 * too, and back after. Returns what stops it.
 */
export function lightWhilePrinting(
	root: HTMLElement = document.documentElement
): () => void {
	let shown: string | undefined;
	const before = () => {
		shown = root.dataset.theme;
		root.dataset.theme = 'light';
	};
	const after = () => {
		if (shown !== undefined) root.dataset.theme = shown;
		shown = undefined;
	};
	addEventListener('beforeprint', before);
	addEventListener('afterprint', after);
	return () => {
		removeEventListener('beforeprint', before);
		removeEventListener('afterprint', after);
	};
}

/**
 * Sets the page's colour scheme (`data-theme`, which the renderer's dark variant reads): the mode
 * given, else the system's, followed as it changes; light when printed. Returns what stops
 * following.
 */
export function followColorScheme(
	mode?: 'light' | 'dark',
	root: HTMLElement = document.documentElement
): () => void {
	const printing = lightWhilePrinting(root);
	if (mode) {
		root.dataset.theme = mode;
		return printing;
	}
	const dark = matchMedia('(prefers-color-scheme: dark)');
	const apply = () => (root.dataset.theme = dark.matches ? 'dark' : 'light');
	apply();
	dark.addEventListener('change', apply);
	return () => {
		printing();
		dark.removeEventListener('change', apply);
	};
}
