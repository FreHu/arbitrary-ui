import type { Fonts, PageWidth, TextSize } from './types';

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

/** Sets how wide a markdown page runs (`data-page-width`, which MarkdownDocument reads). */
export function usePageWidth(
	width: PageWidth = 'column',
	root: HTMLElement = document.documentElement
) {
	root.dataset.pageWidth = width;
}

/**
 * Prints in light colors whatever the screen shows: paper is white, and dark ink costs less
 * than a dark page. `data-color-scheme` turns light before printing, so themes and canvas charts redraw
 * too, and back after. Returns what stops it.
 */
export function lightWhilePrinting(
	root: HTMLElement = document.documentElement
): () => void {
	let shown: string | undefined;
	const before = () => {
		shown = root.dataset.colorScheme;
		root.dataset.colorScheme = 'light';
	};
	const after = () => {
		if (shown !== undefined) root.dataset.colorScheme = shown;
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
 * Sets the page's color scheme (`data-color-scheme`, which the renderer's dark variant reads): the one
 * given, else the system's, followed as it changes; light when printed. Returns what stops
 * following.
 */
export function followColorScheme(
	colorScheme?: 'light' | 'dark',
	root: HTMLElement = document.documentElement
): () => void {
	const printing = lightWhilePrinting(root);
	if (colorScheme) {
		root.dataset.colorScheme = colorScheme;
		return printing;
	}
	const dark = matchMedia('(prefers-color-scheme: dark)');
	const apply = () =>
		(root.dataset.colorScheme = dark.matches ? 'dark' : 'light');
	apply();
	dark.addEventListener('change', apply);
	return () => {
		printing();
		dark.removeEventListener('change', apply);
	};
}
