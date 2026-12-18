// Works out color scales on number columns: how much of which color a value gets, then that as CSS.
import type { Extent } from '@arbitrary-ui/core/infer/guards';
import type { ColorScale } from '@arbitrary-ui/core/infer/aui';

export interface ScaleFill {
	/** Sets blue for positive (and every value of a one-hue scale), red below zero. */
	tone: 'pos' | 'neg';
	/** Holds 0..1: how strong the wash is, or how far the bar reaches. */
	share: number;
	bar: boolean;
}

/**
 * Works out a value's fill. Shade: one hue, more color for more, by the value's place between min and max (`t`).
 * Bar: a bar from the left, measured from zero when nothing is negative so the smallest value
 * still has one. Diverge: red below zero, blue above, stronger further from zero.
 */
export function scaleFill(
	scale: ColorScale,
	n: number,
	t: number,
	range: Extent
): ScaleFill {
	if (scale === 'shade')
		return {
			tone: 'pos',
			share: t,
			bar: false
		};
	if (scale === 'bar') {
		const share = range.min >= 0 && range.max > 0 ? n / range.max : t;
		return {
			tone: 'pos',
			share,
			bar: true
		};
	}
	const reach = Math.max(Math.abs(range.min), Math.abs(range.max)) || 1;
	return {
		tone: n < 0 ? 'neg' : 'pos',
		share: Math.abs(n) / reach,
		bar: false
	};
}

/** Caps a shade's strength, in percent of the scale color: the cell's text keeps 4.5:1 on it (themes/accessible.svelte.spec.ts). */
export const SHADE_MAX = 55;
/** Sets a bar's strength, in percent: lighter than the strongest shade. */
export const BAR_SHADE = 30;

/** Turns the fill into a background layer, under the rows' selection and difference washes. */
export function scaleLayer(fill: ScaleFill): string {
	const color = `var(--scale-${fill.tone})`;
	if (fill.bar)
		return `linear-gradient(to right, color-mix(in oklab, ${color} ${BAR_SHADE}%, transparent) ${(fill.share * 100).toFixed(1)}%, transparent 0)`;
	const m = `color-mix(in oklab, ${color} ${(fill.share * SHADE_MAX).toFixed(1)}%, transparent)`;
	return `linear-gradient(${m}, ${m})`;
}
