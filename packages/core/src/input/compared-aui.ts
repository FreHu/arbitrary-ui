// Works out what the aui files opened with files compared make of the comparison: each file's own at its place, a
// folder's under every file, the rules and masks all of them set. combine.ts writes the document they are for.
import { t } from '../i18n/language.svelte';
import {
	auiFor,
	canonical,
	comparedPlaces,
	inLanguage,
	intoComparison,
	mergeAui,
	parsePattern,
	readAui,
	settledMasks,
	type AuiFile,
	type AuiOptions,
	type PartPlace
} from '../infer/aui';
import { editAui } from '../infer/aui-edit';
import { clefOptions } from '../infer/formats/clef';
import { isMarkdownName, parseMarkdown } from '../infer/markdown';
import type { Combined, InputFile, Source } from './combine';
import { nameInFolder } from './file-name';
import { parseFile, readPart } from './read-part';
import { sharedColumns, type ComparedTable } from './shared-columns';
import { auiOwner, isAuiFile, isFolderAui, optionsAmong } from './sidecar';
import {
	auiProblems,
	unusedMaskNotes,
	type FileProblem
} from './sidecar-options';

type Row = Record<string, unknown>;

/** Lists the places of the files compared; none where one file is the whole document. */
export const placesOf = (sources: readonly Source[]): PartPlace[] =>
	sources.flatMap((s) => (s.key === undefined ? [] : [s]));

/** Holds a file read for a comparison, and where it is in the document. */
export interface ReadPart {
	/** Counts the file among those given. */
	index: number;
	place: PartPlace;
	/** Holds what the document has at the place. */
	value: unknown;
	/** Holds what it states about how it shows, patterns starting at the file. */
	stated: AuiFile;
}

/** Gives what each compared file states, moved to its place. */
const statedOf = (read: readonly ReadPart[]): AuiFile[] =>
	read.map((r) =>
		intoComparison(
			r.stated,
			// What an Android file states of its texts is by their names already (androidStrings).
			[{ ...r.place, android: undefined }],
			() => r.value
		)
	);

/**
 * Works out what the files compared and the aui files opened with them say of the document, but for its own aui
 * file, `own`: `sources` says which of `files` is where in it, `read` holds those compared as data and `tables`
 * the two that show as one table of changes. `folderAui` holds the texts of the folders' `aui.json`.
 */
export function comparedAui(
	files: InputFile[],
	{
		sources,
		read,
		tables,
		folderAui,
		own
	}: {
		sources: readonly Source[];
		read: readonly ReadPart[];
		tables?: readonly [ReadPart, ReadPart];
		folderAui: readonly string[];
		own?: InputFile;
	}
): Pick<Combined, 'parts' | 'stated' | 'partRules' | 'problems'> {
	const isOption = optionsAmong(files.map((f) => f.name));
	const { file, rules, problems } = partsAui(files, sources);
	const stated = statedOf(read);
	if (tables) {
		const shared = sharedColumns(
			comparedTables(tables, files),
			mergeAuiOptions([
				...folderAui,
				...files
					.filter((f) => isOption(f.name) && isFolderAui(f.name))
					.map((f) => f.text),
				own?.text ?? ''
			])
		);
		stated.push(statedTogether(tables), shared.file);
		problems.push(...shared.problems);
	}
	return {
		...(stated.some((s) => Object.keys(s).length) && {
			stated: mergeAui(stated)
		}),
		...(file && { parts: file }),
		partRules: rules,
		problems
	};
}

/** Reads aui files' texts as one set of options, the farthest first. */
const mergeAuiOptions = (texts: readonly string[]): AuiOptions =>
	inLanguage(mergeAui(texts.map((text) => readAui(text).file)), 'en');

/** Gives the two tables compared as sharedColumns takes them, each with its own aui file among `files`. */
function comparedTables(
	tables: readonly [ReadPart, ReadPart],
	files: InputFile[]
): [ComparedTable, ComparedTable] {
	const both = logsStateTogether(tables);
	const table = (r: ReadPart): ComparedTable => {
		const { name } = files[r.index];
		const own = files.find(
			(f) => isAuiFile(f.name) && auiOwner(f.name, [name])
		);
		return {
			name,
			rows: r.value as unknown[],
			stated: both || r.stated.$?.compute ? (both ?? {}) : r.stated,
			...(own && { own: { name: own.name, file: readAui(own.text).file } })
		};
	};
	return [table(tables[0]), table(tables[1])];
}

/**
 * Gives what two CLEF logs state as one: their formulas (the level an event leaves out, the message its
 * template makes) read the fields either log has. Undefined where not both are CLEF: one's formulas
 * don't fit the other's rows.
 */
function logsStateTogether(
	tables: readonly [ReadPart, ReadPart]
): AuiOptions | undefined {
	const options = clefOptions(tables.flatMap((r) => r.value as Row[]));
	return Object.keys(options).length ? options : undefined;
}

/** Gives the options two logs state of the table itself, its formulas and column order. */
function statedTogether(tables: readonly [ReadPart, ReadPart]): AuiFile {
	const $ = logsStateTogether(tables)?.$;
	return $ ? { $ } : {};
}

/**
 * Finds the aui file that applies to data file `name` opened alone among `files`: its own, else one
 * that names no file there.
 */
export function aloneAuiFile<F extends InputFile>(
	files: readonly F[],
	name: string
): F | undefined {
	const isOption = optionsAmong(files.map((f) => f.name));
	const dataNames = files.flatMap((f) => (isOption(f.name) ? [] : [f.name]));
	return (
		files.find((f) => isOption(f.name) && auiOwner(f.name, [name]))
		?? files.find((f) => isOption(f.name) && !auiOwner(f.name, dataNames))
	);
}

/** Returns the aui file's text, with the view the files' combining asks for where its `$` names none. */
export function withViewOf(
	text: string,
	generated: string | undefined
): string {
	const view = generated
		? (JSON.parse(generated) as AuiOptions).$?.view
		: undefined;
	if (!view || readAui(text).file.$?.view) return text;
	return editAui(text, [
		{
			pattern: '$',
			option: 'view',
			value: view
		}
	]);
}

/**
 * Builds what the aui files opened with the files compared say of the document: each file's own for its part, over
 * a folder's `aui.json` for every part, with its entries that match one of them. A `compare` two files' own set
 * differently applies in neither, and masks that differ hide the value whole, whichever file sets them.
 */
function partsAui(files: InputFile[], sources: readonly Source[]): PartsAui {
	const problems: FileProblem[] = [];
	const rules: PartRule[] = [];
	const layers: AuiFile[] = [];
	for (const { index, ...place } of sources) {
		if (place.key === undefined) continue;
		const data = files[index];
		const own = files.find(
			(f) => isAuiFile(f.name) && auiOwner(f.name, [data.name])
		);
		if (!own) continue;
		const { name } = own;
		const read = readAui(own.text);
		problems.push(...auiProblems(name, read));
		problems.push(...unusedIn(data, place, name, read.file));
		let value: unknown;
		const valueOf = () => {
			try {
				value ??= readPart(data, place);
			} catch {
				value = null;
			}
			return value;
		};
		layers.push(intoComparison(read.file, [place], valueOf));
		for (const [pattern, { compare }] of Object.entries(read.file))
			if (compare !== undefined)
				for (const at of comparedPlaces(pattern, place))
					rules.push({ name, pattern, at, compare });
	}
	const byPlace = [...Map.groupBy(rules, (r) => r.at).values()];
	const agree = (set: PartRule[]) =>
		new Set(set.map((r) => canonical(r.compare))).size === 1;
	for (const { name, pattern, at } of byPlace.filter((s) => !agree(s)).flat()) {
		problems.push({
			name,
			error: t('aui.errorCompareDisagrees', { pattern })
		});
		for (const file of layers)
			if (Object.hasOwn(file, at)) {
				delete file[at].compare;
				if (!Object.keys(file[at]).length) delete file[at];
			}
	}
	const levels = [
		byPlace
			.filter(agree)
			.flat()
			.map(({ name, at }) => ({ name, pattern: at }))
	];
	const isOption = optionsAmong(files.map((f) => f.name));
	const folder = files.find((f) => isOption(f.name) && isFolderAui(f.name));
	if (folder) {
		const read = readAui(folder.text);
		const names = files.flatMap((f) =>
			isAuiFile(f.name) ? [] : [nameInFolder(f)]
		);
		const file = intoComparison(auiFor(read, names), placesOf(sources));
		layers.unshift(file);
		levels.push(compareRulesOf(folder.name, file));
		problems.push(...auiProblems(folder.name, read));
	}
	return {
		...(layers.length && { file: mergeAui([...layers, settledMasks(layers)]) }),
		rules: levels,
		problems
	};
}

/** Says which masks a compared file's own aui file sets hide nothing in it, its paths starting at the file. */
function unusedIn(
	data: InputFile,
	place: PartPlace,
	name: string,
	aui: AuiFile
): FileProblem[] {
	const masks = Object.keys(aui).filter(
		(p) =>
			aui[p].mask
			// An Android file's texts are fields by their names, which its XML doesn't have.
			&& !(place.android && parsePattern(p.trim()) === undefined)
	);
	if (!masks.length) return [];
	let value: unknown;
	try {
		value = isMarkdownName(data.name)
			? parseMarkdown(data.text)
			: parseFile(data).value;
	} catch {
		// Compared as a text: only a mask on the whole reaches it.
		value = data.text;
	}
	return unusedMaskNotes(masks, value, inLanguage(aui, 'en')).map((error) => ({
		name,
		error
	}));
}

/** Holds what the aui files of the files compared make of the comparison (partsAui). */
interface PartsAui {
	file?: AuiFile;
	/** Names each `compare` rule `file` holds by the file that sets it, a list per level (Combined.partRules). */
	rules: RuleSource[][];
	problems: FileProblem[];
}

/** Names an aui file whose `compare` rule applies to a comparison, and the pattern it applies at. */
export interface RuleSource {
	name: string;
	pattern: string;
}

/** Lists the patterns an aui file sets a `compare` rule at, as RuleSources of `name`. */
export const compareRulesOf = (name: string, file: AuiFile): RuleSource[] =>
	Object.entries(file)
		.filter(([, o]) => o.compare !== undefined)
		.map(([pattern]) => ({ name, pattern }));

/** Holds a `compare` one compared file's own aui file sets. */
interface PartRule {
	name: string;
	/** Holds the pattern as the file writes it. */
	pattern: string;
	/** Holds the pattern in the comparison: for a path, under every side. */
	at: string;
	compare: NonNullable<AuiFile[string]['compare']>;
}
