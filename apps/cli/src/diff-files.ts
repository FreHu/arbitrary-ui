// Runs `arbitrary-ui diff`: compares two data files as the app compares files opened together, under
// the rules of an aui file among them, and the differences written as Markdown or a JSON Patch.
import { basename } from 'node:path';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import {
	comparisonOf,
	jsonPatch,
	markdownOf
} from '@arbitrary-ui/core/infer/patch';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { isAuiFile } from '@arbitrary-ui/core/input/sidecar';
import { overFlagOptions, readData } from './export-file';
import { stringify } from '@arbitrary-ui/core/infer/json';

export const DIFF_FORMATS = ['markdown', 'patch'] as const;

export interface DiffOptions {
	/** Lays over the aui file among the paths, as `export --hints` does. */
	auiOptions?: string;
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
	const own = parseAui(c.auiOptions ?? '');
	const auiFile = files.find((f) => isAuiFile(f.name))?.name;
	if (own.invalid)
		throw new Error(`${auiFile}: not JSON. ${own.errors.join(' ')}`);
	for (const e of own.errors) warnings.push(`${auiFile ?? 'hints'}: ${e}`);
	const auiOptions = overFlagOptions(own.auiOptions, o.auiOptions, warnings);
	const compared = comparisonOf(parseResponse(c.text).value, auiOptions);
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
