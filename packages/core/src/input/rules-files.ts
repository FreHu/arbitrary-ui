// Finds the files in a folder that can keep a comparison's rules: aui files that belong to no data
// file by name and hold `compare` options. Several comparisons can share one.
import { readAui } from '../infer/aui';
import { canBeComparisonAui, isAuiFile } from './sidecar';

/** Counts the `compare` options an aui file's text sets: on fields, and on the whole document. */
const countCompareRules = (text: string) =>
	Object.values(readAui(text).file).filter(
		(o) => o !== null && typeof o === 'object' && 'compare' in o
	).length;

/** Tells whether an aui file's text sets any `compare` option. */
export const holdsCompareRules = (text: string) => countCompareRules(text) > 0;

/**
 * Lists the names among a folder's `names` that can keep a comparison's rules: aui files no data file
 * there owns by name, not the folder's own `aui.json`, whose text `read` finds holding `compare`.
 */
export async function rulesFileNames(
	names: readonly string[],
	read: (name: string) => Promise<string | undefined>
): Promise<string[]> {
	const data = names.filter((n) => !isAuiFile(n));
	const candidates = names.filter((n) => canBeComparisonAui(n, data));
	const texts = await Promise.all(candidates.map(read));
	return candidates.filter((_, i) => {
		const t = texts[i];
		return t !== undefined && holdsCompareRules(t);
	});
}
