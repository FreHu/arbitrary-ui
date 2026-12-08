// Measures a diagram's text as drawn on the page: its font, wrapped as Mermaid wraps it.
import { canvasFont } from '../canvas-font';

/** Sets how far apart lines of text are, as a multiple of the font size. */
export const LINE = 1.3;

/** Holds a text's lines and the room they take. */
export interface Measured {
	lines: string[];
	width: number;
	height: number;
}

/**
 * Measures text in `el`'s font, a line breaking where the text does and before a word that would
 * run past `wrapAt` pixels (Mermaid wraps its labels so).
 */
export function measurer(el: Element, wrapAt = 220) {
	const style = getComputedStyle(el);
	const ctx = document.createElement('canvas').getContext('2d')!;
	ctx.font = canvasFont(style);
	const size = parseFloat(style.fontSize);
	const width = (s: string) => ctx.measureText(s).width;
	return (text: string): Measured => {
		const lines = text.split('\n').flatMap((line) => wrap(width, line, wrapAt));
		return {
			lines,
			width: Math.max(...lines.map(width)),
			height: lines.length * size * LINE
		};
	};
}

function wrap(width: (s: string) => number, line: string, max: number) {
	const out: string[] = [];
	let current = '';
	for (const word of line.split(/\s+/)) {
		const next = current ? `${current} ${word}` : word;
		if (current && width(next) > max) {
			out.push(current);
			current = word;
		} else current = next;
	}
	out.push(current);
	return out;
}
