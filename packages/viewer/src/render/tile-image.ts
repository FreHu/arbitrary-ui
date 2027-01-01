// Finds the picture an item holds, for its tile (TilesView) and for a table to know tiles suit it, and the field that
// names the tile.
import { isEmpty } from '@arbitrary-ui/core/infer/guards';
import { titleRank } from '@arbitrary-ui/core/infer/title-rank';
import { formatValue } from '@arbitrary-ui/core/infer/values';

/** Limits how many items hasPicture reads: a table asks as it is made. */
const SAMPLE = 100;

/** Finds the picture a row holds: in a file beside the document, by its path, or in the data. */
export function imageOf(
	row: Record<string, unknown>,
	keys: readonly string[] = Object.keys(row)
): { local: string } | { inline: string } | undefined {
	for (const k of keys) {
		const v = row[k];
		if (typeof v !== 'string') continue;
		const f = formatValue(k, v, row);
		if (f.kind !== 'image') continue;
		if (f.local) return { local: f.local };
		if (f.inline && f.href) return { inline: f.href };
	}
	return undefined;
}

/** Picks the field that names each tile: the `title` option's, else the one that best reads as a name. */
export function tileTitle(
	items: readonly Record<string, unknown>[],
	keys: readonly string[],
	title: string | undefined
): string | undefined {
	if (title && keys.includes(title)) return title;
	let best = keys.find((k) => typeof items[0]?.[k] === 'string');
	let rank = 0;
	for (const k of keys)
		if (titleRank(k) > rank) [best, rank] = [k, titleRank(k)];
	return best;
}

/** Tells whether tiles leave out a value of the first items: a tile shows its name and its picture alone. */
export function tilesLeaveOut(
	items: readonly Record<string, unknown>[],
	title: string | undefined
): boolean {
	const sample = items.slice(0, SAMPLE);
	const keys = [...new Set(sample.flatMap((r) => Object.keys(r)))];
	const name = tileTitle(items, keys, title);
	return sample.some((row) =>
		keys.some((k) => k !== name && !isEmpty(row[k]) && !imageOf(row, [k]))
	);
}

/** Tells whether one of the first items holds a picture that can show: one in a file only where `files` can be read. */
export const hasPicture = (
	items: readonly Record<string, unknown>[],
	files: boolean
) =>
	items.slice(0, SAMPLE).some((row) => {
		const image = imageOf(row);
		return !!image && ('inline' in image || files);
	});
