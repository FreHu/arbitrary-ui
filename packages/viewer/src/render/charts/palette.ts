// Names the chart palette's slots (palette.css) by number.

import { MAX_SERIES } from '@arbitrary-ui/core/infer/shapes/bars';

/** Returns a slot's color as the custom property palette.css sets: 0 is `--cat-1`. */
export const slotVar = (slot: number | 'other') =>
	slot === 'other' ? '--cat-other' : `--cat-${slot + 1}`;

/**
 * Finds the first entry that shares the neutral "Other" color when `count` entries are drawn: up to
 * `MAX_SERIES` entries each have a color of their own; with more, the last color is given up so
 * the tail has one that means "the rest".
 */
export const tailStart = (count: number) =>
	count > MAX_SERIES ? MAX_SERIES - 1 : MAX_SERIES;

/**
 * Returns the color of entry `i`, which is the neutral "Other" from `tail` on (see `tailStart`). A
 * color is never reused for a second entry.
 */
export const seriesVar = (i: number, tail = MAX_SERIES) =>
	slotVar(i >= tail ? 'other' : i);
