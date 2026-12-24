// Runs `arbitrary-ui report` over several files: what the page counts of the comparison they make.
import { masked } from '@arbitrary-ui/core/infer/as-shown';
import { keepingSpellings } from '@arbitrary-ui/core/infer/values/written-digits';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { documentReport } from '@arbitrary-ui/viewer/report';
import { overFlagOptions, type ReadOptions } from './export-file';
import { filesTogether, ownMaskWarnings } from './files-together';

/** Counts what the page counts of the files compared, in the order given, with their names. */
export async function reportFiles(
	paths: readonly string[],
	o: Pick<ReadOptions, 'auiText' | 'sidecars' | 'language'>,
	format: FormatOptions
): Promise<{
	files: string[];
	report: ReturnType<typeof documentReport>;
	warnings: string[];
	/** Lists what is wrong with the files themselves, said already. */
	fileWarnings: string[];
}> {
	const { files, together, warnings, fileWarnings } = await filesTogether(
		paths,
		o
	);
	if (together.sources.length < 2)
		throw new Error(
			`report compares the data files it is given; ${together.sources.length} of them could be read.`
		);
	const auiOptions = overFlagOptions(
		together.optionsIn(o.language),
		o.auiText,
		warnings,
		o.language
	);
	const value = keepingSpellings(() => parseResponse(together.text).value);
	warnings.push(...ownMaskWarnings(together, o.auiText, value, auiOptions));
	return {
		files: together.sources.map((s) => files[s.index].name),
		report: documentReport(
			masked(value, auiOptions),
			auiOptions,
			format,
			together.statedIn(o.language)
		),
		warnings: [...warnings, ...(together.rules?.leftOut ?? [])],
		fileWarnings
	};
}
