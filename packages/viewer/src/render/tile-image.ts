// Finds the picture an item holds, for its tile (TilesView) and for a table to know tiles suit it.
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

/** Tells whether one of the first items holds a picture that can show: one in a file only where `files` can be read. */
export const hasPicture = (
	items: readonly Record<string, unknown>[],
	files: boolean
) =>
	items.slice(0, SAMPLE).some((row) => {
		const image = imageOf(row);
		return !!image && ('inline' in image || files);
	});
