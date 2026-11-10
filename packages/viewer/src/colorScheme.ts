import type { Fonts } from './types';

/** Sets which fonts the page draws in (`data-fonts`, which layout.css reads). */
export function useFonts(fonts: Fonts = 'app') {
	document.documentElement.dataset.fonts = fonts;
}

/**
 * Prints in light colours whatever the screen shows: paper is white, and dark ink costs less
 * than a dark page. `data-theme` turns light before printing, so themes and canvas charts redraw
 * too, and back after. Returns what stops it.
 */
export function lightWhilePrinting(): () => void {
	const root = document.documentElement;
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
export function followColorScheme(mode?: 'light' | 'dark'): () => void {
	const root = document.documentElement;
	const printing = lightWhilePrinting();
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
