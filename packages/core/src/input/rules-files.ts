// Finds the files in a folder that can keep a comparison's rules: aui files that belong to no data
// file by name and hold `compare` options. Several comparisons can share one.
import { readAui } from '../infer/aui';
import { auiOwner, FOLDER_AUI, isAuiFile } from './sidecar';

/** Tells whether an aui file's text sets any `compare` option. */
export const holdsCompareRules = (text: string) =>
	Object.values(readAui(text).file).some(
		(o) => o !== null && typeof o === 'object' && 'compare' in o
	);

/**
 * Lists the names among a folder's `names` that can keep a comparison's rules: aui files no data file
 * there owns by name, not the folder's own `aui.json`, whose text `read` finds holding `compare`.
 */
export async function rulesFileNames(
	names: readonly string[],
	read: (name: string) => Promise<string | undefined>
): Promise<string[]> {
	const data = names.filter((n) => !isAuiFile(n));
	const candidates = names.filter(
		(n) => isAuiFile(n) && n.toLowerCase() !== FOLDER_AUI && !auiOwner(n, data)
	);
	const texts = await Promise.all(candidates.map(read));
	return candidates.filter((_, i) => {
		const t = texts[i];
		return t !== undefined && holdsCompareRules(t);
	});
}
