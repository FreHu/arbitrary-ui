// Finds the files in a folder that can keep a comparison's rules: aui files that belong to no data
// file by name and hold options. Several comparisons can share one.
import { readAui } from '../infer/aui';
import { canBeComparisonAui, isAuiFile } from './sidecar';

/** Tells whether an aui file's text sets any option. */
const holdsOptions = (text: string) => {
	const { file, entries } = readAui(text);
	return Object.keys(file).length > 0 || !!entries?.length;
};

/**
 * Lists the names among a folder's `names` that can keep a comparison's rules: aui files no data file
 * there owns by name, not the folder's own `aui.json`, whose text `read` finds holding options.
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
		return t !== undefined && holdsOptions(t);
	});
}
