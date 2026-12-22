import { isPlainObject, messageOf, NUMBER } from '../infer/guards';
import { setOwn } from '../infer/record';
import { asSpelledJson, parseJson, stringify } from '../infer/json';
import {
	keepingSpellings,
	rememberSpelling
} from '../infer/values/written-digits';
import { isYamlName, parseYaml } from '../infer/formats/yaml';
import {
	isDelimitedName,
	numberRepeats,
	parseDelimited,
	type ReadOptions
} from '../infer/formats/csv';
import { t } from '../i18n/language.svelte';
import { isLogName } from '../infer/formats/logs';
import { editAui } from '../infer/aui-edit';
import { parseResponse, readsAsText } from '../infer/wire';
import { extensionOf } from './file-name';
import { parseXml } from '../infer/formats/xml';
import { readToml } from '../infer/formats/toml';
import { isDataName, readerKindOf } from '../infer/file-names';
import { isMarkdownName } from '../infer/markdown';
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
	underEach,
	mergeAui,
	parseAui,
	parsePattern,
	readAui,
	rootPattern,
	type AuiFile,
	type AuiOptions
} from '../infer/aui';
import { auiProblems, type FileProblem } from './sidecar-options';
import type { TextReading } from '../infer/locate';

export interface InputFile {
	name: string;
	text: string;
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
	 * Names the `compare` rules `parts` holds by the file that sets each, a list per level, nearest
	 * first: the compared files' own aui files, then a folder's `aui.json` opened with them.
	 */
	partRules?: RuleSource[][];
	skipped: SkippedFile[];
	/** Lists what the compared files' own aui files say wrong, by file; their entries that do are left out. */
	problems: FileProblem[];
	/**
	 * Says which input file (its index) is where in `text`: under its `key`, or, keyless, the whole
	 * text, as is. Maps a path in the combined document back to a file.
	 */
	sources: { index: number; key?: string }[];
}
/** Names a file that couldn't be read or was left out of a combined document, and why. */
export interface SkippedFile {
	name: string;
	/** Says why, as the library that read it put it. */
	error: string;
}

const tokens = (s: string) => s.split(/([.\-_ ])/);

const INTEGER_KEY = /^(0|[1-9]\d*)$/;

/**
 * Builds the keys that tell files apart: the parts of their names that differ. `config.prod.json` and
 * `config.test.json` give `prod` and `test`; `en.json`, `fr.json` stay `en`, `fr`. When stripping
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
			.replace(/^[.\-_ ]+|[.\-_ ]+$/g, '')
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

/** Parses a file into a value; `converted` marks one that isn't JSON, so it is written into a combined document as JSON rather than as is. */
function parseFile(
	f: InputFile,
	reading: ReadOptions = {}
): { value: unknown; converted?: boolean } {
	const kind = readerKindOf(f.name);
	if (kind === 'markdown') throw new Error(t('wire.markdownAlone'));
	if (isTextType(f.name)) return { value: f.text, converted: true };
	switch (kind) {
		case 'yaml':
			return { value: parseYaml(f.text), converted: true };
		case 'delimited':
			return {
				value: parseDelimited(f.text, reading).rows,
				converted: true
			};
		case 'xml':
			return { value: parseXml(f.text).value, converted: true };
		case 'log':
			return { value: parseResponse(f.text).value, converted: true };
		case 'toml':
			return { value: readToml(f.text), converted: true };
		case 'json':
		case undefined:
			return { value: parseJson(f.text) };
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
	const c = combineData(data, inOrder, keyed, reading);
	const sources = c.sources.map((s) => ({ ...s, index: data[s.index].index }));
	const alone = sources.length === 1 && sources[0].key === undefined;
	const ownName = comparisonAuiName(files.map((f) => f.name));
	const own = alone
		? aloneAuiFile(files, files[sources[0].index].name)
		: files.find((f) => f.name === ownName);
	const parts = alone
		? { problems: [] }
		: withFolderAui(
				files,
				partsAui(files, sources),
				sources.flatMap((s) => (s.key === undefined ? [] : [s.key]))
			);
	return {
		...c,
		...(own && {
			auiText: withViewOf(own.text, c.auiText),
			auiName: own.name
		}),
		...(header === undefined ? {} : { reading: { header } }),
		sources,
		...('file' in parts && { parts: parts.file }),
		...('rules' in parts && { partRules: parts.rules }),
		problems: parts.problems
	};
}

/**
 * Lays a folder's `aui.json` opened with the compared files under their parts' own aui files, as their
 * folder's, with its entries that match one of them, its `"$"` and paths under each file's `key`. It is
 * never the comparison's own aui file (comparisonAuiName).
 */
function withFolderAui(
	files: InputFile[],
	parts: PartsAui,
	keys: readonly string[]
): PartsAui {
	const folder = files.find((f) => isFolderAui(f.name));
	if (!folder) return parts;
	const read = readAui(folder.text);
	const file = underEach(
		auiFor(
			read,
			files.flatMap((f) => (isAuiFile(f.name) ? [] : [f.name]))
		),
		keys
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
 * side, a field name stays one.
 */
export function partsAui(
	files: InputFile[],
	sources: { index: number; key?: string }[]
): PartsAui {
	const problems: FileProblem[] = [];
	const rooted: AuiFile[] = [];
	const rules: PartRule[] = [];
	for (const { index, key } of sources) {
		if (key === undefined) continue;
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
				value ??= parseFile(data).value;
			} catch {
				value = null;
			}
			return value;
		};
		const part: AuiFile = {};
		for (const [pattern, options] of Object.entries(read.file)) {
			const { compare, ...rest } = options;
			if (compare !== undefined)
				rules.push({ name: own.name, pattern, compare });
			if (Object.keys(rest).length === 0) continue;
			for (const p of rootPattern(pattern, [key], valueOf))
				setOwn(part, p, rest);
		}
		rooted.push(part);
	}
	const agreed = agreedRules(rules, problems);
	if (agreed.file) rooted.push(agreed.file);
	return {
		...(rooted.length && { file: mergeAui(rooted) }),
		rules: [agreed.applied],
		problems
	};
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
	pattern: string;
	compare: NonNullable<AuiFile[string]['compare']>;
}

/**
 * Builds the comparison's rules from the compared files' own aui files: a rule every file that sets
 * it sets alike applies, at each compared side (`$.status` → `$[].status`). Where two set different
 * rules for one pattern, neither applies, and each file that sets one is told. `applied` names every
 * file whose rule applies.
 */
function agreedRules(
	rules: PartRule[],
	problems: FileProblem[]
): { file?: AuiFile; applied: RuleSource[] } {
	const byPattern = Map.groupBy(rules, (r) => r.pattern);
	const out: AuiFile = {};
	const applied: RuleSource[] = [];
	for (const [pattern, set] of byPattern) {
		const one = canonical(set[0].compare);
		if (set.every((r) => canonical(r.compare) === one)) {
			const at =
				parsePattern(pattern) === undefined
					? pattern
					: rootPattern(pattern, [EACH], () => undefined)[0];
			setOwn(out, at, { compare: set[0].compare });
			for (const { name } of set) applied.push({ name, pattern: at });
		} else
			for (const { name } of set)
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
): Omit<Combined, 'parts' | 'problems'> {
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

function combineData(
	files: InputFile[],
	inOrder: boolean,
	keyed: boolean,
	reading: ReadOptions
): Omit<Combined, 'parts' | 'problems'> {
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
			sources: []
		};
	if (ok.length === 1)
		return {
			text: ok[0].text,
			skipped,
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
	const keys = fileKeys(ok.map((f) => f.name));
	// YAML files stay YAML, each indented under its key, so their comments still explain their
	// keys. A file of several documents (---) can't be indented under one key: JSON then.
	const asYaml = ok.every(
		(f) => isYamlName(f.name) && !/^(---|\.\.\.|%)/m.test(f.text)
	);
	const body = asYaml
		? ok
				.map(
					(f, i) =>
						`${stringify(keys[i])}:\n${f.text.replace(/^(?=.*\S)/gm, '  ').trimEnd()}`
				)
				.join('\n')
		: ok
				.map(
					(f, i) =>
						`\t${stringify(keys[i])}: ${indent(f.converted ? stringify(f.value, '\t', asSpelledJson) : f.text, '\t')}`
				)
				.join(',\n');
	const allObjects = ok.every(
		(f) =>
			typeof f.value === 'object' && f.value !== null && !Array.isArray(f.value)
	);
	let view: 'pivot' | 'diff' | undefined;
	if (allObjects) view = 'pivot';
	else if (twoTables) view = 'diff';
	return {
		// The directive says it is YAML: the combined text has no file name to say so.
		text: asYaml ? `%YAML 1.2\n---\n${body}\n` : `{\n${body}\n}\n`,
		auiText: view ? `${stringify({ $: { view } }, '\t')}\n` : undefined,
		skipped,
		sources: ok.map((f, i) => ({ index: f.index, key: keys[i] }))
	};
}
