import { isPlainObject, messageOf, NUMBER } from '../infer/guards';
import { setOwn } from '../infer/record';
import { asSpelledJson, stringify } from '../infer/json';
import {
	keepingSpellings,
	rememberSpelling
} from '../infer/values/written-digits';
import { isYamlName } from '../infer/formats/yaml';
import type { DuplicateKey } from '../infer/duplicates';
import { namedLeftOut } from '../infer/left-out';
import {
	isDelimitedName,
	numberRepeats,
	type ReadOptions
} from '../infer/formats/csv';
import { isUnread } from '../infer/values/numerals';
import { t } from '../i18n/language.svelte';
import { isLogName } from '../infer/formats/logs';
import { readsAsText } from '../infer/wire';
import { extensionOf, nameInFolder } from './file-name';
import { languageParts, type LanguagePart } from './language-files';
import { isDataName, readerKindOf } from '../infer/file-names';
import { isMarkdownName } from '../infer/markdown';
import { UNNAMED_SOURCE } from '../infer/shape';
import { fileTypeOf } from '../plugins';
import {
	auiOwner,
	canBeComparisonAui,
	comparisonAuiName,
	isFolderAui,
	optionsAmong,
	companionName,
	dataStem as stem
} from './sidecar';
import {
	cellReading,
	EACH,
	resolveOptions,
	mergeAui,
	placePath,
	auiFor,
	inLanguage,
	parseAui,
	readAui,
	type AuiFile,
	type AuiOptions,
	type PartPlace
} from '../infer/aui';
import type { FileProblem } from './sidecar-options';
import type { TextReading } from '../infer/locate';
import {
	aloneAuiFile,
	comparedAui,
	withViewOf,
	type ReadPart,
	type RuleSource
} from './compared-aui';
import type { NamedToken } from './token-note';
import { fileWarnings } from './file-warnings';
import type { NotShown } from '../plugins';
import { isTextType, parseFile, type ParsedFile } from './read-part';

export interface InputFile {
	name: string;
	/** Holds its path, where the host knows it (TogetherFile). */
	path?: string;
	text: string;
	/** Holds what a file read from its bytes states about how it shows (ReadFile.auiOptions). */
	auiOptions?: AuiOptions;
	/** Says what of it isn't shown, and what its sender hid (ReadFile.leftOut). */
	notShown?: NotShown;
	/** Marks a file read from its bytes: `text` is its document as JSON, whatever its name says. */
	fromBytes?: boolean;
	/**
	 * Names its side of a comparison as written: a name the reader gave it, not one made from the files'.
	 * Where every file has one they also keep their order, and aren't taken for languages.
	 */
	key?: string;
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
	/** Lists the files compared that are tokens, by their keys: their signatures aren't checked, which every host says. */
	tokens?: NamedToken[];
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

/** Tells whether each file's side is named already (InputFile.key). */
const areNamed = (files: readonly InputFile[]) =>
	files.every((f) => f.key !== undefined);

/**
 * Keeps sides in their order: JavaScript puts a key of digits first, so where that would turn them round,
 * such a name (a file named `2024`) gets a `#`, or as many as make a name no other side has.
 */
export function keptInOrder(keys: string[]): string[] {
	const listed = Object.keys(Object.fromEntries(keys.map((k) => [k, 0])));
	if (listed.every((k, i) => k === keys[i])) return keys;
	const taken = new Set(keys);
	return keys.map((key) => {
		if (!INTEGER_KEY.test(key)) return key;
		let marked = `#${key}`;
		while (taken.has(marked)) marked = `#${marked}`;
		taken.add(marked);
		return marked;
	});
}

/** Names each file's side: as it is named already, else by what tells the files' names apart. */
const sideKeys = (files: readonly InputFile[]) =>
	keptInOrder(
		areNamed(files)
			? numberRepeats(files.map((f) => f.key!))
			: fileKeys(files.map((f) => f.name))
	);

const indent = (text: string, by: string) =>
	text.trim().replace(/\n/g, `\n${by}`);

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
	const isOption = optionsAmong(files.map((f) => f.name));
	const data = files.flatMap((f, index) =>
		isOption(f.name) ? [] : [{ ...f, index }]
	);
	// Columns any aui file among them reads as versions stay as written in every CSV, and the ones
	// it reads as lists split in every CSV.
	const readings = [
		...files.filter((f) => isOption(f.name)).map((f) => f.text),
		...folderAui
	].map((text) => cellReading(parseAui(text).auiOptions));
	// Whether a CSV's first line is its header: as the first aui file that says so says.
	const header = readings.find((r) => r.header !== undefined)?.header;
	const reading: ReadOptions = {
		versions: [...new Set(readings.flatMap((r) => r.versions))],
		lists: Object.assign({}, ...readings.map((r) => r.lists)),
		...(header === undefined ? {} : { header })
	};
	/** Gives how one file is read: how it writes numbers and dates is its own to state, else its folder's or the comparison's. */
	const readingOf = ({ name, path }: InputFile): ReadOptions => {
		const auiFiles = files.filter((f) => isOption(f.name));
		const own = auiFiles.find((f) => auiOwner(f.name, [name]));
		const shared = auiFiles.filter((f) =>
			canBeComparisonAui(
				f.name,
				data.map((d) => d.name)
			)
		);
		const folder = [
			...folderAui,
			...auiFiles.filter((f) => isFolderAui(f.name)).map((f) => f.text)
		].map((text) => auiFor(readAui(text), [nameInFolder({ name, path })]));
		const said = [
			...shared.map((f) => readAui(f.text).file),
			...folder,
			...(own ? [readAui(own.text).file] : [])
		].map((file) => cellReading(inLanguage(file, 'en')));
		const sourceLocale = said.findLast(
			(r) => r.sourceLocale !== undefined
		)?.sourceLocale;
		return {
			...reading,
			...(sourceLocale !== undefined && { sourceLocale }),
			decimalMarks: Object.assign({}, ...said.map((r) => r.decimalMarks))
		};
	};
	const { read, tables, ...c } = combineData(
		data,
		inOrder || areNamed(data),
		keyed,
		readingOf
	);
	const lone = c.sources.length === 1 && c.sources[0].key === undefined;
	const ownName = comparisonAuiName(files.map((f) => f.name));
	const own = lone
		? aloneAuiFile(files, files[c.sources[0].index].name)
		: files.find((f) => f.name === ownName);
	return {
		...c,
		...(lone
			? { problems: [] }
			: comparedAui(files, {
					sources: c.sources,
					read,
					tables,
					folderAui,
					own
				})),
		...(own && {
			auiText: withViewOf(own.text, c.auiText),
			auiName: own.name
		}),
		...(header === undefined ? {} : { reading: { header } })
	};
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
	files: (InputFile & { index: number })[],
	inOrder: boolean,
	language: string | undefined
): Omit<Combined, 'parts' | 'problems'> & { read: [] } {
	const order = [...files];
	if (!inOrder)
		order.sort((a, b) =>
			a.name.localeCompare(b.name, undefined, { numeric: true })
		);
	const keys = sideKeys(order);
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
 * count as changed from the other file's number. A JSON file's text stays text: its types are the file's. So does
 * a number the file isn't stated to write so (FieldOptions.unread), as each file's `comments` say.
 */
function numbersAlike(
	[a, inA]: [Row[], AuiOptions | undefined],
	[b, inB]: [Row[], AuiOptions | undefined]
) {
	const keys = new Set([...a, ...b].flatMap((r) => Object.keys(r)));
	for (const key of keys)
		for (const [typed, text, comments] of [
			[a, b, inB],
			[b, a, inA]
		] as const) {
			const filled = typed.filter(
				(r) => r[key] !== undefined && r[key] !== null
			);
			if (!filled.length || !filled.every((r) => typeof r[key] === 'number'))
				continue;
			const written = resolveOptions(comments, [EACH, key]);
			for (const r of text) {
				const v = r[key];
				if (typeof v !== 'string' || !NUMBER.test(v)) continue;
				if (isUnread(v, written)) continue;
				r[key] = Number(v);
				rememberSpelling(r, key, v, r[key]);
			}
		}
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
	/** Holds the data files, each with its place among those given. */
	files: (InputFile & { index: number })[],
	inOrder: boolean,
	keyed: boolean,
	readingOf: (f: InputFile) => ReadOptions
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
			sources: [{ index: files[0].index }]
		};
	// Two texts (markdown, code, notes): side by side, line by line, the earlier name first.
	if (
		files.length === 2
		&& files.every((f) => !f.fromBytes && readsAsText(f.name, f.text))
	)
		return compareTexts(files, inOrder, sharedLanguage(files));
	const skipped: Combined['skipped'] = [];
	const ok: ((typeof files)[number] & ReturnType<typeof parseFile>)[] = [];
	for (const f of files) {
		try {
			ok.push({
				...f,
				// Its numbers keep their spelling in the combined text: `16.90`, not `16.9`.
				...keepingSpellings(() => parseFile(f, readingOf(f)))
			});
		} catch (e) {
			skipped.push({
				name: f.name,
				error: f.text.trim() ? messageOf(e) : t('files.empty')
			});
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
		numbersAlike(
			[ok[0].value as Row[], ok[0].comments],
			[ok[1].value as Row[], ok[1].comments]
		);
	// A before ahead of its after (`pipeline.before.yaml`, `pipeline.after.yaml`), whatever the
	// alphabet says; then a base file (`appsettings.json` beside `appsettings.Production.json`) first.
	if (!inOrder) byStage(ok);
	const isBase = (f: InputFile) =>
		ok.some((g) => g !== f && stem(g.name).startsWith(`${stem(f.name)}.`));
	if (!inOrder) ok.sort((a, b) => Number(isBase(b)) - Number(isBase(a)));
	const named = sideKeys(ok);
	const languages = areNamed(ok) ? undefined : languageParts(ok, named);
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
	const leftOut = [
		...leftOutNotes(parts, repeated),
		...ok.flatMap((f) =>
			f.notShown ? fileWarnings(f.name, { leftOut: f.notShown }) : []
		)
	];
	const tokens = parts.flatMap(({ place, token }) =>
		token ? [{ name: place.key, token }] : []
	);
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
		...(tokens.length && { tokens }),
		...(view === 'diff' && { tables: [read[0], read[1]] }),
		text,
		auiText: view ? `${stringify({ $: { view } }, '\t')}\n` : undefined,
		skipped,
		sources: parts.map((f) => ({ index: f.index, ...f.place }))
	};
}
