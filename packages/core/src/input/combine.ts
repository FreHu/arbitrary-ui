import { isPlainObject, messageOf, NUMBER } from '../infer/guards';
import { setOwn } from '../infer/record';
import { asSpelledJson, parseJson, stringify } from '../infer/json';
import {
	keepingSpellings,
	rememberSpelling
} from '../infer/values/written-digits';
import { isYamlName, readYaml, yamlComments } from '../infer/formats/yaml';
import { jsonDuplicates, type DuplicateKey } from '../infer/duplicates';
import { namedLeftOut } from '../infer/left-out';
import {
	isDelimitedName,
	numberRepeats,
	parseDelimited,
	readsAsProse,
	tableOptions,
	type ReadOptions
} from '../infer/formats/csv';
import { t } from '../i18n/language.svelte';
import { isLogName } from '../infer/formats/logs';
import { editAui } from '../infer/aui-edit';
import {
	parseResponse,
	readsAsText,
	readTomlText,
	readXml,
	type Parsed
} from '../infer/wire';
import { baseName, extensionOf } from './file-name';
import { languageParts, type LanguagePart } from './language-files';
import { clefOptions } from '../infer/formats/clef';
import { isDataName, readerKindOf } from '../infer/file-names';
import { androidStrings } from '../infer/formats/android-strings';
import { isMarkdownName, parseMarkdown } from '../infer/markdown';
import { keySteps } from '../infer/plural-forms';
import { UNNAMED_SOURCE } from '../infer/shape';
import { fileTypeOf } from '../plugins';
import {
	auiOwner,
	comparisonAuiName,
	isFolderAui,
	isAuiFile,
	companionName,
	dataStem as stem
} from './sidecar';
import {
	canonical,
	cellReading,
	EACH,
	auiFor,
	inLanguage,
	underEach,
	mergeAui,
	partPatterns,
	pathPattern,
	placePath,
	parseAui,
	parsePattern,
	readAui,
	type AuiFile,
	type AuiOptions,
	type Mask,
	type PartPlace
} from '../infer/aui';
import {
	auiProblems,
	unusedMaskNotes,
	type FileProblem
} from './sidecar-options';
import { sharedColumns, type ComparedTable } from './shared-columns';
import type { TextReading } from '../infer/locate';

export interface InputFile {
	name: string;
	text: string;
	/** Holds what a file read from its bytes states about how it shows (ReadFile.auiOptions). */
	auiOptions?: AuiOptions;
}

export interface Combined {
	/** Holds the data editor's text. */
	text: string;
	/**
	 * Says how the files' text was read where a format leaves a choice: an aui file's `header` among
	 * them. Each file's places are found by it (sourceAt).
	 */
	reading?: TextReading;
	/** Holds the aui text to apply, or undefined to leave the aui file's tab alone. */
	auiText?: string;
	/**
	 * Names the aui file among the files whose text `auiText` holds: the comparison's own
	 * (comparisonAuiName), or the one that applies to a data file alone (aloneAuiFile).
	 */
	auiName?: string;
	/**
	 * Holds what the own aui files of the files compared say, each under its file's key: a path moves
	 * under the key, a field name becomes the paths it has in that file. A folder's `aui.json` opened
	 * with them lies beneath, its `"$"` and paths under each file's key.
	 */
	parts?: AuiFile;
	/**
	 * Holds what the files compared state themselves, under every aui file: a CSV's headings and decimals, a
	 * log's level names, comments, a workbook's number formats, each under its file's key. For two tables
	 * compared, also the options of the columns they share (sharedColumns), their own aui files' among them.
	 */
	stated?: AuiFile;
	/**
	 * Names the `compare` rules `parts` holds by the file that sets each, a list per level, nearest
	 * first: the compared files' own aui files, then a folder's `aui.json` opened with them.
	 */
	partRules?: RuleSource[][];
	/** Says what the files hold that the comparison leaves out, a sentence each. */
	leftOut?: string[];
	skipped: SkippedFile[];
	/** Lists what the compared files' own aui files say wrong, by file; their entries that do are left out. */
	problems: FileProblem[];
	/**
	 * Says which input file (its index) is where in `text`: at its place, or, keyless, the whole
	 * text, as is. Maps a path in the combined document back to a file.
	 */
	sources: Source[];
}
/** Says where in a combined document a file (its index among those given) is; keyless, it is the whole of it. */
export type Source = { index: number } & (PartPlace | { key?: undefined });

/** Lists the places of the files compared; none where one file is the whole document. */
export const placesOf = (sources: readonly Source[]): PartPlace[] =>
	sources.flatMap((s) => (s.key === undefined ? [] : [s]));

/** Names a file that couldn't be read or was left out of a combined document, and why. */
export interface SkippedFile {
	name: string;
	/** Says why, as the library that read it put it. */
	error: string;
}

const tokens = (s: string) => s.split(/([.\-_ /])/);

const INTEGER_KEY = /^(0|[1-9]\d*)$/;

/**
 * Builds the keys that tell files apart: the parts of their names that differ. `config.prod.json` and
 * `config.test.json` give `prod` and `test`; `en.json`, `fr.json` stay `en`, `fr`, and so do
 * `en/app.json`, `fr/app.json`. When stripping
 * would leave a name empty or two names equal, the whole stem is used instead.
 */
export function fileKeys(names: string[]): string[] {
	const stems = names.map(stem);
	if (stems.length < 2) return stems;
	const parts = stems.map(tokens);
	let pre = 0;
	while (parts.every((p) => p.length > pre + 1 && p[pre] === parts[0][pre]))
		pre++;
	let suf = 0;
	while (
		parts.every(
			(p) =>
				p.length - suf - 1 > pre
				&& p[p.length - 1 - suf] === parts[0][parts[0].length - 1 - suf]
		)
	)
		suf++;
	const keys = parts.map((p) =>
		p
			.slice(pre, p.length - suf)
			.join('')
			.replace(/^[.\-_ /]+|[.\-_ /]+$/g, '')
	);
	const usable =
		keys.every(Boolean)
		&& new Set(keys).size === keys.length
		// JavaScript puts integer-like keys first: `10` would come before `09`, swapping two
		// files compared as before and after.
		&& !keys.some((k) => INTEGER_KEY.test(k));
	return usable ? keys : numberRepeats(stems);
}

const indent = (text: string, by: string) =>
	text.trim().replace(/\n/g, `\n${by}`);

/** Tells whether a plugin's text file is read as text for its value kinds to recognize. */
function isTextType(name: string) {
	const type = fileTypeOf(name);
	return !!type && !type.document;
}

/** Holds a file parsed. */
interface ParsedFile {
	value: unknown;
	/** Marks one that isn't JSON, so it is written into a combined document as JSON rather than as is. */
	converted?: boolean;
	/** Holds the options its text states (Parsed.comments). */
	comments?: AuiOptions;
	/** Lists the keys its text writes more than once in one object: only the last is in `value`. */
	duplicates?: DuplicateKey[];
}

const pickRead = ({ value, comments }: Parsed) => ({ value, comments });

/** Parses a file into a value, with what its text states about how it shows. */
function parseFile(f: InputFile, reading: ReadOptions = {}): ParsedFile {
	const kind = readerKindOf(f.name);
	if (kind === 'markdown') throw new Error(t('wire.markdownAlone'));
	if (isTextType(f.name)) return { value: f.text, converted: true };
	switch (kind) {
		case 'yaml':
			return {
				...readYaml(f.text),
				converted: true,
				comments: f.text.includes('#') ? yamlComments(f.text) : undefined
			};
		case 'delimited': {
			const read = parseDelimited(f.text, reading);
			return {
				value: read.rows,
				converted: true,
				comments: tableOptions([], read, readsAsProse)
			};
		}
		case 'xml':
			return { ...pickRead(readXml(f.text)), converted: true };
		case 'log':
			return { ...pickRead(parseResponse(f.text)), converted: true };
		case 'toml':
			return { ...pickRead(readTomlText(f.text)), converted: true };
		case 'json':
		case undefined: {
			const value = parseJson(f.text);
			return { value, duplicates: jsonDuplicates(f.text, value) };
		}
		default:
			// Every reader has its case: a kind added without one is a type error here, not a file
			// read as JSON and skipped with JSON's error.
			return kind satisfies never;
	}
}

/** Lists the words in a file's name that make it the earlier of two versions. */
const EARLIER = new Set([
	'before',
	'old',
	'orig',
	'original',
	'prev',
	'previous',
	'baseline'
]);
/** Lists the words in a file's name that make it the later of two versions. */
const LATER = new Set(['after', 'new', 'next', 'updated', 'latest']);

/** Ranks a file's name by the version a word in it names: 0 earlier, 2 later, 1 neither. */
function stageOf(name: string): number {
	const words = stem(name)
		.toLowerCase()
		.split(/[^\p{L}\p{N}]+/u);
	if (words.some((w) => EARLIER.has(w))) return 0;
	if (words.some((w) => LATER.has(w))) return 2;
	return 1;
}

/** Puts files named as an earlier version ahead of those named as a later one, the rest in their order. */
function byStage(files: { name: string }[]) {
	const stages = files.map((f) => stageOf(f.name));
	if (!stages.includes(0) || !stages.includes(2)) return;
	const ranked = files.map((f, i) => ({ f, s: stages[i] }));
	ranked.sort((a, b) => a.s - b.s);
	ranked.forEach(({ f }, i) => (files[i] = f));
}

/**
 * One file loads as is. Several become one document keyed by what tells their names apart,
 * pasting each file's text verbatim (so exact big integers survive), with a pivot option when
 * they're all objects: opening files together means "compare these". Aui files among them aren't
 * data: a data file's own words its part (see partsAui), any other is the document's options, how
 * the files compare among them, given the view it doesn't name. One data file's own is the
 * document's options too. The files are ordered by their names, a before ahead of its after (byStage),
 * the base file first, unless `inOrder` keeps the order given (a diff's old side, then its new one).
 * Files of one plugin type
 * that open together as a list (a gallery, a playlist) are compared instead when `keyed`, each under
 * its key, without the field that names its own file (an image's): that always differs.
 */
export function combineFiles(
	files: InputFile[],
	{
		inOrder = false,
		keyed = false,
		folderAui = []
	}: {
		inOrder?: boolean;
		keyed?: boolean;
		/** Holds the texts of the files' folders' `aui.json`, whose `version` columns apply too. */
		folderAui?: readonly string[];
	} = {}
): Combined {
	const data = files.flatMap((f, index) =>
		isAuiFile(f.name) ? [] : [{ ...f, index }]
	);
	// Columns any aui file among them reads as versions stay as written in every CSV, and the ones
	// it reads as lists split in every CSV.
	const readings = [
		...files.filter((f) => isAuiFile(f.name)).map((f) => f.text),
		...folderAui
	].map((text) => cellReading(parseAui(text).auiOptions));
	// Whether a CSV's first line is its header: as the first aui file that says so says.
	const header = readings.find((r) => r.header !== undefined)?.header;
	const reading: ReadOptions = {
		versions: [...new Set(readings.flatMap((r) => r.versions))],
		lists: Object.assign({}, ...readings.map((r) => r.lists)),
		...(header === undefined ? {} : { header })
	};
	const { read, tables, ...c } = combineData(data, inOrder, keyed, reading);
	const sources = c.sources.map((s) => ({ ...s, index: data[s.index].index }));
	const alone = sources.length === 1 && sources[0].key === undefined;
	const ownName = comparisonAuiName(files.map((f) => f.name));
	const own = alone
		? aloneAuiFile(files, files[sources[0].index].name)
		: files.find((f) => f.name === ownName);
	const parts = alone
		? { problems: [] }
		: withFolderAui(files, partsAui(files, sources), placesOf(sources));
	const stated = statedOf(read);
	const shared = tables && {
		...sharedColumns(
			comparedTables(tables, files, data),
			mergeAuiOptions([
				...folderAui,
				...files.filter((f) => isFolderAui(f.name)).map((f) => f.text),
				own?.text ?? ''
			])
		)
	};
	if (shared) stated.push(statedTogether(tables), shared.file);
	return {
		...c,
		...(stated.some((s) => Object.keys(s).length) && {
			stated: mergeAui(stated)
		}),
		...(own && {
			auiText: withViewOf(own.text, c.auiText),
			auiName: own.name
		}),
		...(header === undefined ? {} : { reading: { header } }),
		sources,
		...('file' in parts && { parts: parts.file }),
		...('rules' in parts && { partRules: parts.rules }),
		problems: [...parts.problems, ...(shared?.problems ?? [])]
	};
}

/** Holds a file read for a comparison, and where it is in the document. */
interface ReadPart {
	/** Counts the file among the data files given. */
	index: number;
	place: PartPlace;
	/** Holds what the document has at the place. */
	value: unknown;
	/** Holds what it states about how it shows, patterns starting at the file. */
	stated: AuiFile;
}

/** Gives what each compared file states, moved to its place: a field name becomes the paths it has in that file. */
const statedOf = (read: readonly ReadPart[]): AuiFile[] =>
	read.map((r) => {
		const out: AuiFile = {};
		// What an Android file states of its texts is by their names already (androidStrings).
		const place = { ...r.place, android: undefined };
		for (const [pattern, options] of Object.entries(r.stated))
			for (const p of partPatterns(pattern, place, () => r.value))
				setOwn(out, p, options);
		return out;
	});

/** Reads aui files' texts as one set of options, the farthest first. */
const mergeAuiOptions = (texts: readonly string[]): AuiOptions =>
	inLanguage(mergeAui(texts.map((text) => readAui(text).file)), 'en');

/** Gives the two tables compared as sharedColumns takes them, each with its own aui file among `files`. */
function comparedTables(
	tables: readonly [ReadPart, ReadPart],
	files: InputFile[],
	data: readonly InputFile[]
): [ComparedTable, ComparedTable] {
	const both = logsStateTogether(tables);
	const table = (r: ReadPart): ComparedTable => {
		const { name } = data[r.index];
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
 * Lays a folder's `aui.json` opened with the compared files under their parts' own aui files, as their
 * folder's, with its entries that match one of them, its `"$"` and paths under each file's place. It is
 * never the comparison's own aui file (comparisonAuiName).
 */
function withFolderAui(
	files: InputFile[],
	parts: PartsAui,
	places: readonly PartPlace[]
): PartsAui {
	const folder = files.find((f) => isFolderAui(f.name));
	if (!folder) return parts;
	const read = readAui(folder.text);
	const file = underEach(
		auiFor(
			read,
			files.flatMap((f) => (isAuiFile(f.name) ? [] : [baseName(f.name)]))
		),
		places
	);
	return {
		file: mergeAui([file, parts.file ?? {}]),
		rules: [...parts.rules, compareRulesOf(folder.name, file)],
		problems: [...parts.problems, ...auiProblems(folder.name, read)]
	};
}

/**
 * Finds the aui file that applies to data file `name` opened alone among `files`: its own, else one
 * that names no file there.
 */
export function aloneAuiFile<F extends InputFile>(
	files: readonly F[],
	name: string
): F | undefined {
	const dataNames = files.flatMap((f) => (isAuiFile(f.name) ? [] : [f.name]));
	return (
		files.find((f) => isAuiFile(f.name) && auiOwner(f.name, [name]))
		?? files.find((f) => isAuiFile(f.name) && !auiOwner(f.name, dataNames))
	);
}

/** Returns the aui file's text, with the view the files' combining asks for where its `$` names none. */
function withViewOf(text: string, generated: string | undefined): string {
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
 * Builds what the own aui files of the files compared say of the document: each file's options for its
 * part, a path moved under the file's key, a field name become the paths it has in that file. A
 * `compare` there applies to every file compared (agreedRules): a path moves under each compared
 * side, a field name stays one. So does a `mask` (sharedMasks).
 */
export function partsAui(
	files: InputFile[],
	sources: readonly Source[]
): PartsAui {
	const problems: FileProblem[] = [];
	const rooted: AuiFile[] = [];
	const rules: PartRule[] = [];
	const masks: PartMask[] = [];
	for (const { index, ...place } of sources) {
		if (place.key === undefined) continue;
		const data = files[index];
		const own = files.find(
			(f) => isAuiFile(f.name) && auiOwner(f.name, [data.name])
		);
		if (!own) continue;
		const read = readAui(own.text);
		problems.push(...auiProblems(own.name, read));
		let value: unknown;
		const valueOf = () => {
			try {
				value ??= readPart(data, place);
			} catch {
				value = null;
			}
			return value;
		};
		problems.push(...unusedIn(data, place, own.name, read.file));
		const part: AuiFile = {};
		for (const [pattern, options] of Object.entries(read.file)) {
			const { compare, mask, ...rest } = options;
			if (mask)
				for (const at of maskedPlaces(pattern, place, data.text))
					masks.push({ name: own.name, at, mask });
			if (compare !== undefined) {
				const at =
					parsePattern(pattern) === undefined
						? pattern
						: partPatterns(pattern, place, () => undefined, EACH)[0];
				if (at !== undefined)
					rules.push({ name: own.name, pattern, at, compare });
			}
			if (Object.keys(rest).length === 0) continue;
			for (const p of partPatterns(pattern, place, valueOf))
				setOwn(part, p, rest);
		}
		rooted.push(part);
	}
	if (masks.length) rooted.push(sharedMasks(masks));
	const agreed = agreedRules(rules, problems);
	if (agreed.file) rooted.push(agreed.file);
	return {
		...(rooted.length && { file: mergeAui(rooted) }),
		rules: [agreed.applied],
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

/** Holds a `mask` one compared file's own aui file sets, at a pattern in the comparison: for a path, under every side. */
interface PartMask {
	name: string;
	at: string;
	mask: Mask;
}

/**
 * Finds where a compared file's mask on `pattern` applies in the comparison: a path under every side, an
 * item's place as every item, since its match may stand elsewhere in another file. A path into an Android
 * file's XML goes to the names of the texts there.
 */
function maskedPlaces(
	pattern: string,
	place: PartPlace,
	text: string
): string[] {
	const steps = parsePattern(pattern.trim());
	if (!steps) return [pattern.trim()];
	if (place.android && steps.length)
		return [...(androidStrings(text)?.places ?? [])].flatMap(([key, at]) =>
			at.length === 3
			&& at.every((s, i) => [undefined, '*', String(s)].includes(steps[i]))
				? [pathPattern([EACH, ...keySteps(key)])]
				: []
		);
	return partPatterns(pattern, place, () => undefined, EACH).map((p) =>
		p.replace(/\[\d+\]/g, '[]')
	);
}

/** Tells whether two patterns can name one field: a field name does wherever a path ends in it. */
function mayMeet(a: string, b: string): boolean {
	const [x, y] = [parsePattern(a), parsePattern(b)];
	if (!x || !y) {
		const [name, path] = x ? [b, x] : [a, y];
		return path ? [name, '*'].includes(path.at(-1)!) : a === b;
	}
	return (
		x.length === y.length
		&& x.every((s, i) => s === y[i] || s === '*' || y[i] === '*')
	);
}

/**
 * Builds the masks of a comparison from the compared files' own aui files: what one file masks is masked
 * in every file, or the other file's column would show it. Where two files mask one field differently, it is
 * hidden whole: of two masks that each show a part, neither may show the other's.
 */
function sharedMasks(masks: readonly PartMask[]): AuiFile {
	const out: AuiFile = {};
	for (const { name, at, mask } of masks) {
		const apart = masks.some(
			(m) => m.name !== name && m.mask !== mask && mayMeet(m.at, at)
		);
		setOwn(out, at, { mask: apart ? 'redact' : mask });
	}
	return out;
}

/** Holds a `compare` one compared file's own aui file sets. */
interface PartRule {
	name: string;
	/** Holds the pattern as the file writes it. */
	pattern: string;
	/** Holds the pattern in the comparison: for a path, under every side. */
	at: string;
	compare: NonNullable<AuiFile[string]['compare']>;
}

/**
 * Builds the comparison's rules from the compared files' own aui files: a rule every file that sets
 * it sets alike applies (PartRule.at). Where two set different rules for one pattern, neither applies, and each file that sets one is told. `applied` names every
 * file whose rule applies.
 */
function agreedRules(
	rules: PartRule[],
	problems: FileProblem[]
): { file?: AuiFile; applied: RuleSource[] } {
	const byPattern = Map.groupBy(rules, (r) => r.at);
	const out: AuiFile = {};
	const applied: RuleSource[] = [];
	for (const [at, set] of byPattern) {
		const one = canonical(set[0].compare);
		if (set.every((r) => canonical(r.compare) === one)) {
			setOwn(out, at, { compare: set[0].compare });
			for (const { name } of set) applied.push({ name, pattern: at });
		} else
			for (const { name, pattern } of set)
				problems.push({
					name,
					error: t('aui.errorCompareDisagrees', { pattern })
				});
	}
	return { ...(Object.keys(out).length && { file: out }), applied };
}
/**
 * Names the language two texts share by their extension (`md`, `ts`), to color them as; none when
 * their extensions differ. One without a grammar (`txt`) shows plain.
 */
function sharedLanguage(files: InputFile[]): string | undefined {
	const [a, b] = files.map((f) =>
		isMarkdownName(f.name) ? 'md' : extensionOf(f.name)
	);
	return a && a === b ? a : undefined;
}

/**
 * Compares two texts as texts: each under its file's key as a string, shown as a text diff (`view:
 * "diff"` over texts), colored as `language` when it names one.
 */
function compareTexts(
	files: InputFile[],
	inOrder: boolean,
	language: string | undefined
): Omit<Combined, 'parts' | 'problems'> & { read: [] } {
	const order = files.map((f, index) => ({ ...f, index }));
	if (!inOrder)
		order.sort((a, b) =>
			a.name.localeCompare(b.name, undefined, { numeric: true })
		);
	const keys = fileKeys(order.map((f) => f.name));
	return {
		text: `${stringify(Object.fromEntries(order.map((f, i) => [keys[i], f.text])), '\t')}\n`,
		auiText: `${stringify({ $: { view: 'diff', ...(language && { language }) } }, '\t')}\n`,
		skipped: [],
		read: [],
		sources: order.map((f, i) => ({ index: f.index, key: keys[i] }))
	};
}

type Row = Record<string, unknown>;

/**
 * Reads a column that one of two CSV tables holds as numbers as numbers in the other too, cell by
 * cell. A CSV's types are our guess, made per file: one `tbd` among the amounts, or `2.30` beside
 * `1.5` (read as versions), keeps that file's whole column as text, and every equal amount would
 * count as changed from the other file's number. A JSON file's text stays text: its types are the file's.
 */
function numbersAlike(a: Row[], b: Row[]) {
	const keys = new Set([...a, ...b].flatMap((r) => Object.keys(r)));
	for (const key of keys)
		for (const [typed, text] of [
			[a, b],
			[b, a]
		]) {
			const filled = typed.filter(
				(r) => r[key] !== undefined && r[key] !== null
			);
			if (!filled.length || !filled.every((r) => typeof r[key] === 'number'))
				continue;
			for (const r of text) {
				const v = r[key];
				if (typeof v !== 'string' || !NUMBER.test(v)) continue;
				r[key] = Number(v);
				rememberSpelling(r, key, v, r[key]);
			}
		}
}

/** Reads what a file holds for its place in the document: all of it, what is under its language's key, or its texts. */
export function readPart(f: InputFile, place: PartPlace): unknown {
	if (place.android) return androidStrings(f.text)?.texts ?? {};
	const { value } = parseFile(f);
	return place.root === undefined
		? value
		: ((value as Record<string, unknown>)[place.root] ?? {});
}

/** Gives the path of the object a repeated key is in, below the key of its file the document leaves out. */
const belowTop = ({ path }: DuplicateKey, place: PartPlace) =>
	path.slice(place.root === undefined ? 0 : 1);

/** Says what the compared files hold that the comparison leaves out, by why. */
function leftOutNotes(
	parts: readonly (Pick<LanguagePart, 'leftOut' | 'place'>
		& Pick<ParsedFile, 'duplicates'>)[],
	repeated: ReadonlySet<string>
): string[] {
	const say = (
		key:
			| 'compare.leftOutOthers'
			| 'compare.leftOutLone'
			| 'compare.leftOutRepeated'
			| 'compare.leftOutTwice',
		all: readonly string[]
	) => (all.length ? [t(key, { names: namedLeftOut(all) })] : []);
	return [
		...say(
			'compare.leftOutOthers',
			parts.flatMap((p) => p.leftOut?.others ?? [])
		),
		...say(
			'compare.leftOutLone',
			parts.flatMap((p) => p.leftOut?.untranslated ?? [])
		),
		...say('compare.leftOutRepeated', [...repeated]),
		...say(
			'compare.leftOutTwice',
			parts.flatMap(({ place, duplicates = [] }) =>
				duplicates.map((d) =>
					[...placePath(place), ...belowTop(d, place), d.key].join('.')
				)
			)
		)
	];
}

/**
 * Lays files of one language together: under it side by side, or as one tree, a later text winning. Adds to
 * `repeated` where one says another text than a file before it.
 */
function joinedParts(
	parts: readonly { place: PartPlace; value: unknown }[],
	repeated: Set<string>
): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	for (const [key, files] of Map.groupBy(parts, (p) => p.place.key)) {
		const first = files[0];
		if (first.place.within !== undefined) {
			const inside: Record<string, unknown> = {};
			for (const f of files) setOwn(inside, f.place.within!, f.value);
			setOwn(out, key, inside);
		} else
			setOwn(
				out,
				key,
				files
					.slice(1)
					.reduce((all, f) => merged(all, f.value, repeated, key), first.value)
			);
	}
	return out;
}

/** Lays `over` on `under`, key by key where both are objects; another value than the one before goes into `repeated`, by its path `at`. */
function merged(
	under: unknown,
	over: unknown,
	repeated: Set<string>,
	at: string
): unknown {
	if (!isPlainObject(under) || !isPlainObject(over)) {
		if (stringify(under) !== stringify(over)) repeated.add(at);
		return over;
	}
	const out = { ...under };
	for (const [k, v] of Object.entries(over))
		setOwn(
			out,
			k,
			Object.hasOwn(out, k) ? merged(out[k], v, repeated, `${at}.${k}`) : v
		);
	return out;
}

function combineData(
	files: InputFile[],
	inOrder: boolean,
	keyed: boolean,
	reading: ReadOptions
): Omit<Combined, 'parts' | 'problems'> & {
	/** Lists the files compared as read; none where they aren't compared as data. */
	read: ReadPart[];
	/** Holds the two files' tables, where they show as one table of changes. */
	tables?: [ReadPart, ReadPart];
} {
	// A lone file the page reads by itself goes in as it is:
	// - a CSV: the page parses it once, as a table or, when it doesn't read as one, as its text with
	//   why. A full parse here only to check it doubled the wait on a large file.
	// - a log: the page reads it, and says so if it can't.
	// - a markdown file, a plugin's text file, or one whose name says no data the app reads by
	//   itself (`notes.txt`, `app.ts`, `formula.svg`): the page reads it by its name.
	const lone = files.length === 1 ? files[0].name : undefined;
	if (
		lone !== undefined
		&& (isDelimitedName(lone)
			|| isLogName(lone)
			|| isMarkdownName(lone)
			|| isTextType(lone)
			|| (!isDataName(lone) && !fileTypeOf(lone)))
	)
		return {
			text: files[0].text,
			skipped: [],
			read: [],
			sources: [{ index: 0 }]
		};
	// Two texts (markdown, code, notes): side by side, line by line, the earlier name first.
	if (files.length === 2 && files.every((f) => readsAsText(f.name, f.text)))
		return compareTexts(files, inOrder, sharedLanguage(files));
	const skipped: Combined['skipped'] = [];
	const ok: (InputFile & ReturnType<typeof parseFile> & { index: number })[] =
		[];
	for (const [index, f] of files.entries()) {
		try {
			ok.push({
				...f,
				// Its numbers keep their spelling in the combined text: `16.90`, not `16.9`.
				...keepingSpellings(() => parseFile(f, reading)),
				index
			});
		} catch (e) {
			skipped.push({ name: f.name, error: messageOf(e) });
		}
	}
	// A file's companion beside it (`song.lrc` with `song.mp3`) joins its document.
	for (const main of [...ok]) {
		const companion = fileTypeOf(main.name)?.companion;
		const name = companionName(main.name)?.toLowerCase();
		if (!companion || !name || !isPlainObject(main.value)) continue;
		const beside = ok.find((f) => f.name.toLowerCase() === name);
		if (!beside) continue;
		main.value = companion.join(main.value, beside.text);
		main.text = `${stringify(main.value, '\t')}\n`;
		ok.splice(ok.indexOf(beside), 1);
	}
	if (ok.length === 0)
		return {
			text: '',
			skipped,
			read: [],
			sources: []
		};
	if (ok.length === 1)
		return {
			text: ok[0].text,
			skipped,
			read: [],
			sources: [{ index: ok[0].index }]
		};

	// All of one plugin's type, opened together: a list, in the order their names give
	// (`01 Intro`, `02 …`, `10 …`), as the type says.
	const type = fileTypeOf(ok[0].name);
	const oneType = ok.every((f) => fileTypeOf(f.name) === type);
	if (!keyed && type?.together && oneType) {
		if (!inOrder)
			ok.sort((a, b) =>
				a.name.localeCompare(b.name, undefined, { numeric: true })
			);
		return {
			text: `[\n${ok.map((f) => `\t${indent(f.text, '\t')}`).join(',\n')}\n]\n`,
			auiText: `${stringify({ $: type.together.rootOptions }, '\t')}\n`,
			skipped,
			read: [],
			sources: ok.map((f, i) => ({ index: f.index, key: String(i) }))
		};
	}
	// Compared, a document read from its bytes leaves out the field naming its own file.
	if (keyed && type?.document && oneType)
		for (const f of ok)
			if (isPlainObject(f.value)) {
				const own = f.name;
				f.value = Object.fromEntries(
					Object.entries(f.value).filter(([, v]) => v !== own)
				);
				f.converted = true;
			}

	// Two files of rows (two exports of a table): compared row by row, the earlier name as
	// before, so `prices.2026-09` comes ahead of `prices.2026-10` however they were picked.
	const twoTables =
		ok.length === 2
		&& ok.every(
			(f) =>
				Array.isArray(f.value)
				&& f.value.length > 0
				&& f.value.every(isPlainObject)
		);
	if (twoTables && !inOrder)
		ok.sort((a, b) =>
			a.name.localeCompare(b.name, undefined, { numeric: true })
		);
	if (twoTables && ok.every((f) => readerKindOf(f.name) === 'delimited'))
		numbersAlike(ok[0].value as Row[], ok[1].value as Row[]);
	// A before ahead of its after (`pipeline.before.yaml`, `pipeline.after.yaml`), whatever the
	// alphabet says; then a base file (`appsettings.json` beside `appsettings.Production.json`) first.
	if (!inOrder) byStage(ok);
	const isBase = (f: InputFile) =>
		ok.some((g) => g !== f && stem(g.name).startsWith(`${stem(f.name)}.`));
	if (!inOrder) ok.sort((a, b) => Number(isBase(b)) - Number(isBase(a)));
	const named = fileKeys(ok.map((f) => f.name));
	const languages = languageParts(ok, named);
	const partOf = (
		i: number
	): Partial<LanguagePart> & Pick<LanguagePart, 'place'> =>
		languages?.[i] ?? { place: { key: named[i] } };
	const parts = ok.map((f, i) => ({ ...f, ...partOf(i) }));
	// The language an Android app is written in comes ahead of its translations.
	const isSource = (f: { place: PartPlace }) =>
		f.place.android && f.place.key === UNNAMED_SOURCE;
	if (!inOrder)
		parts.sort(
			(a, b) => Number(isSource(b) ?? false) - Number(isSource(a) ?? false)
		);
	// What isn't a file's whole content under one key is written anew.
	const rebuilt = parts.some(
		({ place }) =>
			place.within !== undefined || place.root !== undefined || place.android
	);
	// YAML files stay YAML, each indented under its key, so their comments still explain their
	// keys. A file of several documents (---) can't be indented under one key: JSON then.
	const asYaml =
		!rebuilt
		&& ok.every((f) => isYamlName(f.name) && !/^(---|\.\.\.|%)/m.test(f.text));
	let text: string;
	const repeated = new Set<string>();
	if (rebuilt)
		text = `${stringify(joinedParts(parts, repeated), '\t', asSpelledJson)}\n`;
	else if (asYaml) {
		const body = parts.map(
			(f) =>
				`${stringify(f.place.key)}:\n${f.text.replace(/^(?=.*\S)/gm, '  ').trimEnd()}`
		);
		// The directive says it is YAML: the combined text has no file name to say so.
		text = `%YAML 1.2\n---\n${body.join('\n')}\n`;
	} else {
		const body = parts.map(
			(f) =>
				`\t${stringify(f.place.key)}: ${indent(f.converted ? stringify(f.value, '\t', asSpelledJson) : f.text, '\t')}`
		);
		text = `{\n${body.join(',\n')}\n}\n`;
	}
	const allObjects = ok.every(
		(f) =>
			typeof f.value === 'object' && f.value !== null && !Array.isArray(f.value)
	);
	let view: 'pivot' | 'diff' | undefined;
	if (allObjects) view = 'pivot';
	else if (twoTables) view = 'diff';
	const leftOut = leftOutNotes(parts, repeated);
	const read = parts.map((f): ReadPart => ({
		index: f.index,
		place: f.place,
		value: f.value,
		// YAML that stays YAML says it again when the combined text is read.
		stated: mergeAui([f.auiOptions ?? {}, (!asYaml && f.comments) || {}])
	}));
	return {
		read,
		...(leftOut.length && { leftOut }),
		...(view === 'diff' && { tables: [read[0], read[1]] }),
		text,
		auiText: view ? `${stringify({ $: { view } }, '\t')}\n` : undefined,
		skipped,
		sources: parts.map((f) => ({ index: f.index, ...f.place }))
	};
}
