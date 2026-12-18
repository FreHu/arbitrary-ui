// Helpers the diagrams' layout specs share, in node: no page.
import type { Measured } from '@arbitrary-ui/viewer/render/diagram/measure';

/** Measures text as a page would: 7 px a character, 16 px a line. */
export const fakeMeasure = (text: string): Measured => {
	const lines = text.split('\n');
	return {
		lines,
		width: Math.max(...lines.map((l) => l.length * 7)),
		height: lines.length * 16
	};
};
