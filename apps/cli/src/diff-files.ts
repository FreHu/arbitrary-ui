// Runs `arbitrary-ui diff`: compares two data files as the app compares files opened together, under
// the rules of their aui files, and the differences written as Markdown or a JSON Patch.
import { basename, dirname, relative, sep } from 'node:path';
import { masked, maskedText } from '@arbitrary-ui/core/infer/as-shown';
import { isMarkdownName } from '@arbitrary-ui/core/infer/markdown';
import { inLanguage, readAui } from '@arbitrary-ui/core/infer/aui';
import {
	comparisonOf,
	jsonPatch,
	markdownOf
} from '@arbitrary-ui/core/infer/patch';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { textPair } from '@arbitrary-ui/core/infer/diff';
import { unifiedDiff } from '@arbitrary-ui/core/infer/text-diff';
import { combineFiles, type InputFile } from '@arbitrary-ui/core/input/combine';
import {
	comparisonAuiName,
	folderAuiReadAbove,
	isAuiFile,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import { mergedAui } from '@arbitrary-ui/core/input/sidecar-options';
import {
	folderAuiOf,
	fsReader,
	overFlagOptions,
	readData
} from './export-file';
import { stringify } from '@arbitrary-ui/core/infer/json';

export const DIFF_FORMATS = ['markdown', 'patch'] as const;

export interface DiffOptions {
	/** Lays over the aui files, as `export --options` does. */
	auiText?: string;
	format: (typeof DIFF_FORMATS)[number];
	/** Read each data file's own aui file beside it, and the folders' `aui.json` above them. */
	sidecars: boolean;
	/**
	 * Names the folder whose `aui.json`, and its subfolders' down to the data's, apply to the files.
	 * Unset, the deepest folder that holds them all.
	 */
	root?: string;
	/** Holds the language the aui files' labels are read in. */
	language: string;
}

/**
 * Finds the differences between the two data files among `paths`, from the first to the second (in
 * the order the app puts them: by name for two lists of rows, else as given). An aui file among the
 * paths is the comparison's; each data file's own beside it applies to its part.
 */
export async function diffFiles(
	paths: string[],
	o: DiffOptions
): Promise<{ text: string; warnings: string[] }> {
	const dataPaths = paths.filter((p) => !isAuiFile(basename(p)));
	const root = o.root ?? sharedFolder(dataPaths.map((p) => dirname(p)));
	// An aui.json the folders' layers read applies there alone, said wrong once.
	const fromRoot = (p: string) => relative(root!, p).split(sep).join('/');
	const readAbove =
		o.sidecars && root !== undefined
			? folderAuiReadAbove(paths.map(fromRoot))
			: new Set<string>();
	// Read as export reads data: a UTF-16 or Windows-1250 CSV decoded, not taken as UTF-8.
	const files: InputFile[] = await Promise.all(
		paths
			.filter((p) => !readAbove.has(fromRoot(p)))
			.map(async (p) => ({ name: basename(p), text: await readData(p) }))
	);
	const warnings: string[] = [];
	if (o.sidecars)
		for (const p of dataPaths) {
			const name = sidecarNames(basename(p)).aui;
			if (files.some((f) => f.name === name)) continue;
			const text = await fsReader(dirname(p)).read(name);
			if (text !== undefined) files.push({ name, text });
		}
	// Files of one kind that open as a list together (images: a gallery) are compared here.
	const c = combineFiles(files, { keyed: true });
	warnings.push(...c.skipped.map((s) => `${s.name}: ${s.error}`));
	if (c.sources.length !== 2)
		throw new Error(
			`diff compares two data files; ${c.sources.length} could be read.`
		);
	for (const p of c.problems) warnings.push(`${p.name}: ${p.error}`);
	const auiName =
		comparisonAuiName(paths.map((p) => basename(p))) ?? 'the options';
	const own = readAui(c.auiText ?? '');
	if (own.invalid)
		throw new Error(`${auiName}: not JSON. ${own.errors.join(' ')}`);
	const folders =
		o.sidecars && root !== undefined
			? await folderAuiOf(dataPaths, root, warnings)
			: [];
	const merged = mergedAui(
		{ folders, parts: c.parts, aui: c.auiText ?? '' },
		auiName
	);
	for (const p of merged.problems) warnings.push(`${p.name}: ${p.error}`);
	const auiOptions = overFlagOptions(
		inLanguage(merged.file, o.language),
		o.auiText,
		warnings,
		o.language
	);
	const value = parseResponse(c.text).value;
	// Two texts (markdown): each masked as written, then their difference line by line, as `git diff`
	// writes it.
	const texts = textPair(value);
	if (texts) {
		const [a, b] = c.sources.map((s) => files[s.index].name);
		const shown = ([key, text]: [string, string], name: string) =>
			maskedText(text, key, isMarkdownName(name), auiOptions);
		return {
			text: unifiedDiff(a, b, shown(texts.before, a), shown(texts.after, b)),
			warnings
		};
	}
	// Masked as the app shows the comparison; not unwrapped, so a patch's paths stay the files'.
	const compared = comparisonOf(masked(value, auiOptions), auiOptions);
	if (!compared)
		throw new Error(
			'diff compares two objects, or two lists of rows; these files are neither.'
		);
	const text =
		o.format === 'patch'
			? `${stringify(jsonPatch(compared.changes), 2)}\n`
			: markdownOf(
					compared.changes,
					compared,
					compared.columns,
					compared.expected
				);
	return { text, warnings };
}

/** Finds the deepest folder that holds every one of `dirs`; none when they sit on different drives. */
function sharedFolder(dirs: string[]): string | undefined {
	let shared = dirs[0];
	const holds = (d: string) => {
		const r = relative(shared, d);
		return (
			r === ''
			|| (!r.startsWith('..') && !r.includes(':') && !r.startsWith(sep))
		);
	};
	while (!dirs.every(holds)) {
		const up = dirname(shared);
		if (up === shared) return undefined;
		shared = up;
	}
	return shared;
}
