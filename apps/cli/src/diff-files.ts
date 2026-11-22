// Runs `arbitrary-ui diff`: compares two data files as the app compares files opened together, under
// the rules of a hints file among them, and the differences written as Markdown or a JSON Patch.
import { basename } from 'node:path';
import { parseHints } from '@arbitrary-ui/core/infer/hints';
import {
	comparisonOf,
	jsonPatch,
	markdownOf
} from '@arbitrary-ui/core/infer/patch';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { isHintsFile } from '@arbitrary-ui/core/input/sidecar';
import { overFlagHints, readData } from './export-file';
import { stringify } from '@arbitrary-ui/core/infer/json';

export const DIFF_FORMATS = ['markdown', 'patch'] as const;

export interface DiffOptions {
	/** Lays over the hints file among the paths, as `export --hints` does. */
	hints?: string;
	format: (typeof DIFF_FORMATS)[number];
}

/**
 * Finds the differences between the two data files among `paths`, from the first to the second (in
 * the order the app puts them: by name for two lists of rows, else as given).
 */
export async function diffFiles(
	paths: string[],
	o: DiffOptions
): Promise<{ text: string; warnings: string[] }> {
	// Read as export reads data: a UTF-16 or Windows-1250 CSV decoded, not taken as UTF-8.
	const files = await Promise.all(
		paths.map(async (p) => ({ name: basename(p), text: await readData(p) }))
	);
	const c = combineFiles(files);
	const warnings = c.skipped.map((s) => `${s.name}: ${s.error}`);
	if (c.sources.length !== 2)
		throw new Error(
			`diff compares two data files; ${c.sources.length} could be read.`
		);
	const own = parseHints(c.hints ?? '');
	const hintsFile = files.find((f) => isHintsFile(f.name))?.name;
	if (own.invalid)
		throw new Error(`${hintsFile}: not JSON. ${own.errors.join(' ')}`);
	for (const e of own.errors) warnings.push(`${hintsFile ?? 'hints'}: ${e}`);
	const hints = overFlagHints(own.hints, o.hints, warnings);
	const compared = comparisonOf(parseResponse(c.text).value, hints);
	if (!compared)
		throw new Error(
			'diff compares two objects, or two lists of rows; these files are neither.'
		);
	const text =
		o.format === 'patch'
			? `${stringify(jsonPatch(compared.changes), 2)}\n`
			: markdownOf(compared.changes, compared, compared.columns);
	return { text, warnings };
}
