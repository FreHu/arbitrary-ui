// Finds the files in a folder that can keep a comparison's rules: aui files that belong to no data
// file by name and hold `compare` options. Several comparisons can share one.
import { readAui } from '../infer/aui';
import { editAui, type AuiEdit } from '../infer/aui-edit';
import { auiOwner, FOLDER_AUI, isAuiFile } from './sidecar';

/** Counts the `compare` options an aui file's text sets: on fields, and on the whole document. */
export const countCompareRules = (text: string) =>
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
	const candidates = names.filter(
		(n) => isAuiFile(n) && n.toLowerCase() !== FOLDER_AUI && !auiOwner(n, data)
	);
	const texts = await Promise.all(candidates.map(read));
	return candidates.filter((_, i) => {
		const t = texts[i];
		return t !== undefined && holdsCompareRules(t);
	});
}

/** Names the options a comparison's rules file keeps: how it compares, the changes it expects, notes on its items. */
const RULE_OPTIONS = ['compare', 'expected', 'notes'] as const;

/**
 * Writes a comparison's rules, the `compare`, `expected` and `notes` options of `options`, into a rules file's
 * text `current`: each set as `options` has it, those it no longer has taken out. Its other options
 * stay as they are, and none other comes in: one file keeps the rules of many comparisons.
 */
export function withRulesOf(current: string, options: string): string {
	const now = readAui(options).file;
	const was = readAui(current).file;
	const edits: AuiEdit[] = RULE_OPTIONS.flatMap((option) => {
		const has = (o: object | undefined) => !!o && option in o;
		return [
			...Object.entries(now)
				.filter(([, o]) => has(o))
				.map(([pattern, o]) => ({ pattern, option, value: o[option] })),
			...Object.entries(was)
				.filter(([k, o]) => has(o) && !has(now[k]))
				.map(([pattern]) => ({ pattern, option, value: undefined }))
		];
	});
	return editAui(current.trim() ? current : '{}', edits);
}

/** Keeps of a comparison's edits those a rules file takes: how it compares, the changes it expects, notes. */
export const ruleEdits = (edits: readonly AuiEdit[]) =>
	edits.filter((e) => (RULE_OPTIONS as readonly string[]).includes(e.option));
