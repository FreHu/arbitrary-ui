import { clock } from './audio';

/** Lists round steps for a time axis, in seconds. */
const STEPS = [
	0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600
];

/** Sets the least space between two labels, in CSS pixels. */
const MIN_GAP = 64;

/**
 * Lists the times under a roll of `end` seconds across `width` pixels: the first round step that
 * leaves room between labels. None sits so near the end that its label would run off the roll.
 */
export function timeTicks(end: number, width: number): number[] {
	if (!width) return [];
	const step = STEPS.find((s) => (s / end) * width >= MIN_GAP) ?? end;
	const out: number[] = [];
	for (let s = 0; s <= end - step * 0.4; s += step)
		out.push(Math.round(s * 10) / 10);
	return out;
}

/** Formats a time on an axis of `end` seconds: "2.5 s" under a minute, else "1:30". */
export const tickLabel = (end: number, s: number) =>
	end < 60 ? `${Number(s.toFixed(1))} s` : clock(s, false);
