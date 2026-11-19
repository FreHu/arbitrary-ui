// Names the chart palette's slots (palette.css) by number.

/** Returns a slot's colour as the custom property palette.css sets: 0 is `--cat-1`. */
export const slotVar = (slot: number | 'other') =>
	slot === 'other' ? '--cat-other' : `--cat-${slot + 1}`;
