// Runs `arbitrary-ui options`: the options that apply to a data file, each with the aui file it comes
// from, and the `files` entry when one set it. An agent checks here which file to edit before editing
// one whose option another file overrides.
import { isAbsolute, relative } from 'node:path';
import { readAui } from '@arbitrary-ui/core/infer/aui';
import type { OptionSource } from '@arbitrary-ui/core/input/sidecar-options';
import { SCHEMA_KEY } from '@arbitrary-ui/core/input/schema-in-aui';
import type { DataInput } from './data-input';
import { readDocument, type ReadOptions } from './export-file';

/** Holds one option that applies: where it is set, its value, and where it comes from. */
export interface OptionLine {
	/** Holds the aui file's key it is set on: a field name, a path or `$`. */
	key: string;
	option: string;
	/** Holds the value as it applies, its wording in the language asked for. */
	value: unknown;
	/** Names the aui file it comes from, and the entry (`aui.json files[1]`), or `--options`. */
	from: string;
}

/** Shows a file's path from the current folder, as a command line takes it: `aui.json`, `../q3/aui.json`. */
const shown = (file: string) =>
	isAbsolute(file) ? relative(process.cwd(), file) || file : file;

/** Names where an option comes from in the words `from` uses. */
function sourceName(source: OptionSource | undefined): string {
	if (!source) return 'unknown';
	if (source.kind === 'parts') return "the compared files' own aui files";
	const entry = source.entry === undefined ? '' : ` files[${source.entry}]`;
	return `${shown(source.file ?? '')}${entry}`;
}

/** Lists the options that apply to the data, each with where it comes from. */
export async function optionsOf(
	input: DataInput,
	o: ReadOptions
): Promise<{ options: OptionLine[]; warnings: string[] }> {
	const read = await readDocument(input, o);
	const flag = o.auiText === undefined ? {} : readAui(o.auiText).file;
	const options: OptionLine[] = Object.entries(read.auiOptions).flatMap(
		([key, set]) =>
			Object.entries(set).map(([option, value]) => ({
				key,
				option,
				value,
				from:
					flag[key] && Object.hasOwn(flag[key], option)
						? '--options'
						: sourceName(read.sources[key]?.[option])
			}))
	);
	const { schemaNamed } = read;
	if (schemaNamed)
		options.push({
			key: SCHEMA_KEY,
			option: SCHEMA_KEY,
			value: schemaNamed.path,
			from: sourceName(schemaNamed.from)
		});
	return { options, warnings: read.warnings };
}
