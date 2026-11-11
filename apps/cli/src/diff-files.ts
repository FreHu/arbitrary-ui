// `arbitrary-ui diff`: two data files compared as the app compares files opened together, under
// the rules of a hints file among them, and the differences written as Markdown or a JSON Patch.
import { readFileSync } from 'node:fs';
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
import { overHints } from './export-file';

export const DIFF_FORMATS = ['markdown', 'patch'] as const;

export interface DiffOptions {
	/** Laid over the hints file among the paths, as `export --hints` is. */
	hints?: string;
	format: (typeof DIFF_FORMATS)[number];
}

/**
 * The differences between the two data files among `paths`, from the first to the second (in
 * the order the app puts them: by name for two lists of rows, else as given).
 */
export function diffFiles(
	paths: string[],
	o: DiffOptions
): { text: string; warnings: string[] } {
	const files = paths.map((p) => ({
		name: basename(p),
		text: readFileSync(p, 'utf8')
	}));
	const c = combineFiles(files);
	const warnings = c.skipped.map((s) => `${s.name}: ${s.error}`);
	if (c.sources.length !== 2)
		throw new Error(
			`diff compares two data files; ${c.sources.length} could be read.`
		);
	const own = parseHints(c.hints ?? '');
	const hintsFile = files.find((f) => isHintsFile(f.name))?.name;
	for (const e of own.errors) warnings.push(`${hintsFile ?? 'hints'}: ${e}`);
	let hints = own.hints;
	if (o.hints !== undefined) {
		const agent = parseHints(o.hints);
		if (agent.invalid)
			throw new Error(`--hints: not JSON. ${agent.errors.join(' ')}`);
		for (const e of agent.errors) warnings.push(`--hints: ${e}`);
		hints = overHints(hints, agent.hints);
	}
	const compared = comparisonOf(parseResponse(c.text).value, hints);
	if (!compared)
		throw new Error(
			'diff compares two objects, or two lists of rows; these files are neither.'
		);
	const text =
		o.format === 'patch'
			? `${JSON.stringify(jsonPatch(compared.changes), null, 2)}\n`
			: markdownOf(compared.changes, compared, compared.columns);
	return { text, warnings };
}
