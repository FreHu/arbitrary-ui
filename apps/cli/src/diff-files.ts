// Runs `arbitrary-ui diff`: compares two data files as the app compares files opened together, under
// the rules of their aui files, and the differences written as Markdown or a JSON Patch.
import { masked, maskedPair } from '@arbitrary-ui/core/infer/as-shown';
import { isMarkdownName } from '@arbitrary-ui/core/infer/markdown';
import {
	comparisonOf,
	markdownOf,
	patchText
} from '@arbitrary-ui/core/infer/patch';
import { placeCellLooks } from '@arbitrary-ui/core/infer/place-cell-looks';
import { translationsFound } from '@arbitrary-ui/core/infer/placeholders';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { textPair } from '@arbitrary-ui/core/infer/diff';
import { unifiedDiff } from '@arbitrary-ui/core/infer/text-diff';
import { flagOptions } from './export-file';
import { filesTogether, ownMaskWarnings } from './files-together';
import type { DIFF_FORMATS } from './command-options';
import { keepingSpellings } from '@arbitrary-ui/core/infer/values/written-digits';

export interface DiffOptions {
	/** Lays over the aui files, as `export --options` does. */
	auiText?: string;
	format: (typeof DIFF_FORMATS)[number];
	/** Read each data file's own aui file beside it, and the `aui.json` in each file's folder. */
	sidecars: boolean;
	/** Holds the language the aui files' labels are read in. */
	language: string;
}

/**
 * Finds the differences between the two data files among `paths`, from the first given to the second,
 * whatever their names. An aui file among the paths is the comparison's; each data file's own beside
 * it applies to its part.
 */
export async function diffFiles(
	paths: string[],
	o: DiffOptions
): Promise<{ text: string; warnings: string[] }> {
	const { files, together: c, warnings } = await filesTogether(paths, o);
	if (c.sources.length !== 2)
		throw new Error(
			`diff compares two data files; ${c.sources.length} could be read.`
		);
	const auiOptions = c.optionsIn(o.language, flagOptions(o.auiText, warnings));
	// A workbook's formulas without results are compared too, and its options hold them.
	const value = placeCellLooks(
		keepingSpellings(() => parseResponse(c.text).value),
		[],
		c.statedIn(o.language)
	);
	warnings.push(...ownMaskWarnings(c, o.auiText, value, auiOptions));
	// Two texts (markdown): each masked as written, then their difference line by line, as `git diff`
	// writes it.
	const texts = textPair(value);
	if (texts) {
		const [a, b] = c.sources.map((s) => files[s.index].name);
		const [before, after] = maskedPair(
			[texts.before, texts.after].map(([key, text], i) => ({
				key,
				text,
				markdown: isMarkdownName([a, b][i])
			})),
			auiOptions
		);
		return { text: unifiedDiff(a, b, before, after), warnings };
	}
	// Masked as the app shows the comparison; not unwrapped, so a patch's paths stay the files'.
	const compared = comparisonOf(
		masked(value, auiOptions),
		auiOptions,
		c.statedIn(o.language)
	);
	const whole = auiOptions.$?.mask ?? auiOptions['$[]']?.mask;
	if (!compared && whole)
		throw new Error(
			'A mask on "$" hides these files whole, so there is nothing to compare.'
		);
	if (!compared)
		throw new Error(
			'diff compares two objects, or two lists of rows; these files are neither.'
		);
	compared.leftOut = [...(compared.leftOut ?? []), ...(c.rules?.leftOut ?? [])];
	for (const { key, hint } of compared.unmatched ?? [])
		warnings.push(
			`"${key}": its compare rule matches nothing in the files compared, so it leaves nothing out.${hint ? ` Write it as "${hint}": paths here start at the comparison, not at a file.` : ''}`
		);
	warnings.push(...(compared.keyNotes ?? []));
	const translations = translationsFound(
		masked(value, auiOptions),
		auiOptions.$
	);
	const found =
		compared.changes.length
		|| compared.columns?.some((c) => c.side !== 'both')
		|| compared.expected?.length;
	if (!found && !compared.leftOut.length && c.rules?.textsDiffer)
		compared.leftOut.push(t('compare.sameData'));
	// A patch holds changes alone, so what it can't say goes beside it.
	if (o.format === 'patch') {
		warnings.push(...compared.leftOut);
		const { missed = [] } = compared;
		if (missed.length)
			warnings.push(
				t('compare.missed', {
					count: missed.length,
					n: String(missed.length),
					items: missed.map((m) => m.label.join('.')).join(', ')
				})
			);
		for (const w of translations?.wrong ?? [])
			warnings.push(`${w.key} (${w.language}): ${w.problems.join(' ')}`);
	}
	const text =
		o.format === 'patch'
			? patchText(compared.changes)
			: markdownOf(
					compared.changes,
					compared,
					compared.columns,
					compared.expected,
					translations
				);
	return { text, warnings };
}
