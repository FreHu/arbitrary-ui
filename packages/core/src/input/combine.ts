import { isPlainObject, messageOf } from '../infer/guards';
import { parseJson, stringify } from '../infer/json';
import { isYamlName, parseYaml } from '../infer/yaml';
import {
	isDelimitedName,
	parseDelimited,
	readsAsDelimitedFile
} from '../infer/csv';
import { t } from '../i18n/language.svelte';
import { isLogName } from '../infer/logs';
import { editHints } from '../infer/hints-edit';
import { parseResponse } from '../infer/wire';
import { isXmlName, parseXml } from '../infer/xml';
import { isMarkdownName } from '../infer/markdown';
import { fileTypeOf } from '../plugins';
import {
	FOLDER_LABELS,
	isHintsFile,
	isLabelsFile,
	isOwnLabels,
	labelsLanguage,
	companionName,
	dataStem as stem
} from './sidecar';
import {
	EACH,
	parseAllLanguages,
	parseHints,
	parseLabels,
	parsePattern,
	pathPattern,
	withLabels,
	type Hints,
	type LabelTexts
} from '../infer/hints';

export interface InputFile {
	name: string;
	text: string;
}

export interface Combined {
	/** Holds the data editor's text. */
	text: string;
	/** Holds the hints text to apply, or undefined to leave the Hints tab alone. */
	hints?: string;
	/** Holds the labels files opened with the data, as they word the document. */
	labels: LabelTexts;
	skipped: SkippedFile[];
	/** Lists what the labels files opened with the data say wrong, by file; their wording is left out. */
	problems: SkippedFile[];
	/**
	 * Says which input file (its index) is where in `text`: under its `key`, or, keyless, the whole
	 * text, as is. Maps a path in the combined document back to a file.
	 */
	sources: { index: number; key?: string }[];
}

/** Records a file left out of a combined document because it isn't JSON, with the reason. */
export interface SkippedFile {
	name: string;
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
	return usable ? keys : uniqueStems(stems);
}

function uniqueStems(stems: string[]): string[] {
	const seen = new Map<string, number>();
	return stems.map((s) => {
		const n = (seen.get(s) ?? 0) + 1;
		seen.set(s, n);
		return n === 1 ? s : `${s} (${n})`;
	});
}

const indent = (text: string, by: string) =>
	text.trim().replace(/\n/g, `\n${by}`);

/** Tells whether a plugin's text file (lyrics) is read as its text, for the plugin's value kinds to recognise. */
function isTextType(name: string) {
	const type = fileTypeOf(name);
	return !!type && !type.document;
}

/** Parses a file into a value; `converted` marks one that isn't JSON, so it is written into a combined document as JSON rather than as is. */
function parseFile(f: InputFile): { value: unknown; converted?: boolean } {
	if (isMarkdownName(f.name)) throw new Error(t('wire.markdownAlone'));
	if (isTextType(f.name)) return { value: f.text, converted: true };
	if (isYamlName(f.name)) return { value: parseYaml(f.text), converted: true };
	if (isDelimitedName(f.name))
		return { value: parseDelimited(f.text).rows, converted: true };
	if (isXmlName(f.name))
		return { value: parseXml(f.text).value, converted: true };
	if (isLogName(f.name))
		return { value: parseResponse(f.text).value, converted: true };
	return { value: parseJson(f.text) };
}

/**
 * One file loads as is. Several become one document keyed by what tells their names apart,
 * pasting each file's text verbatim (so exact big integers survive), with a pivot hint when
 * they're all objects: opening files together means "compare these". Labels files among them
 * aren't data: they word it (see labelsAmong). Nor is a hints file: it is the document's hints,
 * how the files compare among them, given the view it doesn't name.
 */
export function combineFiles(files: InputFile[]): Combined {
	const data = files.flatMap((f, index) =>
		isLabelsFile(f.name) || isHintsFile(f.name) ? [] : [{ ...f, index }]
	);
	const c = combineData(data);
	const sources = c.sources.map((s) => ({ ...s, index: data[s.index].index }));
	const hints = files.find((f) => isHintsFile(f.name))?.text;
	return {
		...c,
		...(hints !== undefined && { hints: withViewOf(hints, c.hints) }),
		sources,
		labels: labelsAmong(files, sources),
		problems: labelProblems(files)
	};
}

/** Reads each labels file among `files` as what it is, and returns what it says wrong. */
function labelProblems(files: InputFile[]): SkippedFile[] {
	const data = files.filter((f) => !isLabelsFile(f.name));
	return files.flatMap((f) => {
		if (!isLabelsFile(f.name)) return [];
		let { errors } = parseLabels(f.text);
		if (f.name.toLowerCase() === FOLDER_LABELS)
			errors = parseAllLanguages(f.text, 'name').errors;
		else if (data.some((d) => isOwnLabels(d.name, f.name)))
			errors = parseAllLanguages(f.text).errors;
		return errors.map((error) => ({ name: f.name, error }));
	});
}

/** Returns the hints file's text, with the view the files' combining asks for where its `$` names none. */
function withViewOf(text: string, generated: string | undefined): string {
	const view = generated ? (JSON.parse(generated) as Hints).$?.view : undefined;
	if (!view || parseHints(text).hints.$?.view) return text;
	return editHints(text, [
		{
			pattern: '$',
			option: 'view',
			value: view
		}
	]);
}

/**
 * Builds the labels the files opened together give their document: a folder's `labels.json` among them,
 * and one data file's own, as they are. In a comparison each file's own labels word its part:
 * a path moves under the file's key, a field name becomes the paths it has in that file.
 */
export function labelsAmong(
	files: InputFile[],
	sources: { index: number; key?: string }[]
): LabelTexts {
	const folders = files
		.filter((f) => f.name.toLowerCase() === FOLDER_LABELS)
		.map((f) => f.text);
	const ownOf = (dataName: string) => ({
		own: files.find((f) => isOwnLabels(dataName, f.name))?.text,
		byLanguage: Object.fromEntries(
			files.flatMap((f) => {
				const lang = labelsLanguage(dataName, f.name);
				return lang ? [[lang, f.text]] : [];
			})
		)
	});
	if (sources.length === 1 && sources[0].key === undefined) {
		const { own, byLanguage } = ownOf(files[sources[0].index].name);
		return {
			...(Object.keys(byLanguage).length && { byLanguage }),
			...(own !== undefined && { own }),
			...(folders.length && { folders })
		};
	}
	const rooted: Record<string, Record<string, Hints[string]>> = {};
	for (const { index, key } of sources) {
		if (key === undefined) continue;
		const file = files[index];
		const { own, byLanguage } = ownOf(file.name);
		const langs: Record<string, Hints> = own
			? parseAllLanguages(own).byLanguage
			: {};
		for (const [l, text] of Object.entries(byLanguage))
			langs[l] = withLabels(langs[l] ?? {}, parseLabels(text).hints);
		if (!Object.keys(langs).length) continue;
		let value: unknown;
		const valueOf = () => {
			try {
				value ??= parseFile(file).value;
			} catch {
				value = null;
			}
			return value;
		};
		for (const [l, hints] of Object.entries(langs))
			for (const [pattern, hint] of Object.entries(hints))
				for (const p of rootPattern(pattern, key, valueOf))
					(rooted[p] ??= {})[l] = hint;
	}
	return {
		...(Object.keys(rooted).length && { own: JSON.stringify(rooted) }),
		...(folders.length && { folders })
	};
}

/** Moves a file's pattern to its part of a comparison, under `key`: `$.status` → `$.orders.status`. */
function rootPattern(
	pattern: string,
	key: string,
	value: () => unknown
): string[] {
	const under = pathPattern([key]);
	const s = pattern.trim();
	if (parsePattern(s) !== undefined) {
		// `$.status` and `$[0]` follow the key as they are; `orders[0]` is `$.orders[0]`.
		const rooted = s.startsWith('$') || s.startsWith('[');
		return [under + (rooted ? s.replace(/^\$/, '') : `.${s}`)];
	}
	const found = new Set<string>();
	const walk = (v: unknown, path: (string | number)[]) => {
		if (Array.isArray(v)) for (const item of v) walk(item, [...path, EACH]);
		else if (isPlainObject(v))
			for (const [k, child] of Object.entries(v)) {
				if (k === s) found.add(pathPattern([key, ...path, k]));
				walk(child, [...path, k]);
			}
	};
	walk(value(), []);
	return [...found];
}

function combineData(
	files: InputFile[]
): Omit<Combined, 'labels' | 'problems'> {
	// A lone CSV goes in as it is and the page parses it once: a full parse here only to check
	// it doubled the wait on a large file. Its shape is check enough.
	if (files.length === 1 && isDelimitedName(files[0].name)) {
		const [f] = files;
		return readsAsDelimitedFile(f.text)
			? {
					text: f.text,
					skipped: [],
					sources: [{ index: 0 }]
				}
			: {
					text: '',
					skipped: [{ name: f.name, error: t('wire.notDelimited') }],
					sources: []
				};
	}
	// A lone log too: the page reads it, and says so if it can't.
	// A lone markdown file or plugin text file too: the page reads it by its name.
	if (
		files.length === 1
		&& (isMarkdownName(files[0].name) || isTextType(files[0].name))
	)
		return {
			text: files[0].text,
			skipped: [],
			sources: [{ index: 0 }]
		};
	if (files.length === 1 && isLogName(files[0].name))
		return {
			text: files[0].text,
			skipped: [],
			sources: [{ index: 0 }]
		};
	const skipped: Combined['skipped'] = [];
	const ok: (InputFile & ReturnType<typeof parseFile> & { index: number })[] =
		[];
	for (const [index, f] of files.entries()) {
		try {
			ok.push({
				...f,
				...parseFile(f),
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
	if (type?.together && ok.every((f) => fileTypeOf(f.name) === type)) {
		ok.sort((a, b) =>
			a.name.localeCompare(b.name, undefined, { numeric: true })
		);
		return {
			text: `[\n${ok.map((f) => `\t${indent(f.text, '\t')}`).join(',\n')}\n]\n`,
			hints: `${JSON.stringify({ $: type.together.hints }, null, '\t')}\n`,
			skipped,
			sources: ok.map((f, i) => ({ index: f.index, key: String(i) }))
		};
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
	if (twoTables)
		ok.sort((a, b) =>
			a.name.localeCompare(b.name, undefined, { numeric: true })
		);
	// A base file (`appsettings.json` beside `appsettings.Production.json`) comes first.
	const isBase = (f: InputFile) =>
		ok.some((g) => g !== f && stem(g.name).startsWith(`${stem(f.name)}.`));
	ok.sort((a, b) => Number(isBase(b)) - Number(isBase(a)));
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
						`${JSON.stringify(keys[i])}:\n${f.text.replace(/^(?=.*\S)/gm, '  ').trimEnd()}`
				)
				.join('\n')
		: ok
				.map(
					(f, i) =>
						`\t${JSON.stringify(keys[i])}: ${indent(f.converted ? stringify(f.value, '\t') : f.text, '\t')}`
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
		text: asYaml ? `${body}\n` : `{\n${body}\n}\n`,
		hints: view
			? `${JSON.stringify({ $: { view } }, null, '\t')}\n`
			: undefined,
		skipped,
		sources: ok.map((f, i) => ({ index: f.index, key: keys[i] }))
	};
}
