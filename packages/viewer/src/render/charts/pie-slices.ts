import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { MAX_SERIES } from '@arbitrary-ui/core/infer/shapes/bars';

export interface Slice {
	label: string;
	/** Holds the source group key when built from grouped rows, for filtering back to those rows. */
	key?: string;
	value: number;
	/** Holds the value formatted for the legend and tooltip. */
	display: string;
	/** Marks the folded tail, drawn neutral. */
	other?: boolean;
	/** Names the slices folded into "Other", the biggest first. */
	folded?: string[];
	/** Holds the source group keys folded into "Other", when known. */
	foldedKeys?: string[];
}

/** Above this share, "Other" swallows the answer and a pie that can offer a treemap says so. */
export const OTHER_WARN = 0.25;

/** Keeps one slice per palette slot, folding the smallest into one "Other" slice when there are more. */
export function foldSlices(
	slices: Slice[],
	format: (n: number) => string
): Slice[] {
	const positive = slices.filter(
		(s) => Number.isFinite(s.value) && s.value > 0
	);
	// One slice per palette slot. Folding is for a small tail only, so it waits until the
	// slots run out; a big "Other" is reported, not hidden.
	if (positive.length <= MAX_SERIES) return positive;
	const sorted = [...positive].sort((a, b) => b.value - a.value);
	const kept = sorted.slice(0, MAX_SERIES - 1);
	const rest = sorted.slice(MAX_SERIES - 1);
	const value = rest.reduce((n, s) => n + s.value, 0);
	return [
		...kept,
		{
			label: t('group.other', { count: rest.length }),
			value,
			display: format(value),
			other: true,
			folded: rest.map((s) => s.label),
			...(rest.every((s) => s.key !== undefined) && {
				foldedKeys: rest.map((s) => s.key!)
			})
		}
	];
}

/** Lists the slices largest first, leaving the folded "Other" last whatever its size. */
export function largestSlicesFirst(slices: Slice[]): Slice[] {
	return [...slices].sort(
		(a, b) => Number(!!a.other) - Number(!!b.other) || b.value - a.value
	);
}
