// Opens files together the same way in every host: the document they make, the way back from it to
// each file, the comparison's own aui file and its rules, the options all their aui files make, and
// one list of what those say wrong. Hosts read the files and show the problems; this decides the rest.
import {
	inLanguage,
	mergeAui,
	readAui,
	type AuiFile,
	type AuiOptions,
	type Path,
	type ReadAui
} from '../infer/aui';
import {
	combineFiles,
	type Combined,
	type InputFile,
	type SkippedFile,
	type Source
} from './combine';
import { compareRulesOf, placesOf, type RuleSource } from './compared-aui';
import { documentPath, sourceAt, type SourceHit } from './combined-source';
import type { FolderAui } from './read-beside';
import { baseName, nameInFolder } from './file-name';
import { fileTypeOf } from '../plugins';
import {
	auiOwner,
	isFolderAui,
	loneDataFile,
	optionsAmong,
	sidecarNames
} from './sidecar';
import {
	auiProblems,
	mergedAui,
	type AuiLayers,
	type AuiSources,
	type DocumentLayers,
	type FileProblem
} from './sidecar-options';

/** Holds a file opened with others, and where it sits when the host knows. */
export interface TogetherFile extends InputFile {
	/**
	 * Holds the file's path, from the folder the folders' `aui.json` are read from (FolderAui.path) where
	 * there is one. Two files of one name are told apart by their folders, which may name their languages.
	 * A folder's `aui.json` at a path `folders` holds already is left out: it applies, and is said
	 * wrong, once.
	 */
	path?: string;
}

/**
 * Names the aui files a comparison's `compare` rules come from, nearest first, and counts the rules:
 * they hide differences, so the comparison says so. `leftOut` says what else it leaves out of the
 * files (Combined.leftOut), a sentence each; `textsDiffer` that the files compared aren't the same letter by
 * letter, which a comparison of their data that finds nothing says.
 */
export interface RulesFrom {
	names: string[];
	count: number;
	leftOut?: string[];
	textsDiffer?: true;
}

/** Says how to open files together. */
export interface TogetherOptions {
	/** Holds the `aui.json` of the files' folders (readFolderAui). */
	folders?: readonly FolderAui[];
	/** Keeps the files in the order given instead of by name: a diff's old side, then its new one. */
	inOrder?: boolean;
	/** Compares files of one plugin type that would open as a list (combineFiles). */
	keyed?: boolean;
}

/** Holds what files opened together show, and how it maps back to them. */
export interface Together {
	/** Holds the document's text. */
	text: string;
	/**
	 * Names the one data file among them, its aui file and schema left out: its name says how to read
	 * the text (`notes.md` is markdown). Unset for several.
	 */
	name?: string;
	/** Holds the aui text the options editor starts with: the comparison's own, or a lone file's. */
	auiText?: string;
	/** Names the aui file among the files that `auiText` came from. */
	auiName?: string;
	/** Tells whether that file isn't JSON. */
	auiInvalid: boolean;
	/** Names the aui files the comparison's `compare` rules come from and counts them, and says what it leaves out; unset without either. */
	rules?: RulesFrom;
	/** Holds the aui files that apply, as documentOptions takes them: a host that edits the options lays its own text in. */
	layers: Omit<AuiLayers, 'aui'>
		& Pick<DocumentLayers, 'stated'> & {
			aui: Pick<ReadAui, 'file' | 'entries'>;
		};
	/** Says where each option that applies comes from (mergedAui). */
	optionSources: AuiSources;
	/** Lists what the aui files say wrong, by file, each once. */
	problems: FileProblem[];
	/** Lists the files left out because they couldn't be read as data. */
	skipped: SkippedFile[];
	/** Lists the files compared that are tokens (Combined.tokens), for the host to say what they are worth (tokensNote). */
	tokens?: Combined['tokens'];
	/** Says which file (its index among those given) is where in `text` (Combined.sources). */
	sources: Combined['sources'];
	/** Gives the options of every aui file, nearest winning, in `language`; `over` lies over them all (AuiLayers.over). */
	optionsIn(language: string, over?: AuiFile): AuiOptions;
	/** Gives what the files compared state themselves (Combined.stated), in `language`: under every aui file. */
	statedIn(language: string): AuiOptions | undefined;
	/** Gives the options without what the folders' `aui.json` say, where they have one (documentOptions' `ownOptions`). */
	ownIn(language: string): AuiOptions | undefined;
	/** Finds the file a path of the document leads into (sourceAt). */
	sourceAt(path: Path): SourceHit | undefined;
	/** Turns a file's name and a path in it into the document's path (documentPath). */
	documentPath(name: string | undefined, path: Path): Path;
}

/**
 * Names files opened together so that they differ: by their names, or where two data files share one, by
 * their paths from the folder that holds them all (`en/common.json`, `cs/common.json`). They keep their names
 * where a path isn't known or is the same, as for a file and its version in Git, and where a type
 * reads them (an image's document names its own file).
 */
export function namesApart(
	files: readonly { name: string; path?: string }[]
): string[] {
	const own = files.map((f) => f.name);
	const paths = files.map((f) => f.path?.replaceAll('\\', '/'));
	const isOption = optionsAmong(own);
	const data = paths.filter((_, i) => !isOption(own[i]));
	const known = data.filter((p) => p !== undefined);
	if (
		known.length < data.length
		|| new Set(known).size < known.length
		|| new Set(known.map(baseName)).size === known.length
		|| own.some((n) => fileTypeOf(n))
	)
		return own;
	const steps = known.map((p) => p.split('/').slice(0, -1));
	let shared = 0;
	while (
		steps.every((s) => shared < s.length && s[shared] === steps[0][shared])
	)
		shared++;
	const below = (p: string) => p.split('/').slice(shared).join('/');
	const names = known.map(below);
	return own.map((name, i) => {
		const path = paths[i];
		if (path === undefined) return name;
		const apart = below(path);
		return !isOption(name) || auiOwner(apart, names) ? apart : name;
	});
}

/**
 * Opens `files` together: one data file as itself with the aui file that applies to it, several as a
 * comparison (combineFiles). The folders' `aui.json` lie under the files' own; a folder's `aui.json`
 * among the files that `folders` already holds is left out.
 */
export function openTogether(
	files: readonly TogetherFile[],
	o: TogetherOptions = {}
): Together {
	const readAbove = new Set(o.folders?.map((f) => f.path));
	const names = namesApart(files);
	const isOption = optionsAmong(names);
	const kept = files.flatMap((f, index) =>
		isOption(names[index])
		&& isFolderAui(names[index])
		&& f.path !== undefined
		&& readAbove.has(f.path)
			? []
			: [{ ...f, name: names[index], index }]
	);
	const c = combineFiles(kept, {
		inOrder: o.inOrder,
		keyed: o.keyed,
		folderAui: o.folders?.map((f) => f.text)
	});
	const sources = c.sources.map((s) => ({ ...s, index: kept[s.index].index }));
	const own = readAui(c.auiText ?? '');
	const dataNames = files.flatMap((f, i) =>
		isOption(names[i]) ? [] : [nameInFolder(f)]
	);
	const [dataName = 'data.json'] = dataNames;
	const layers = {
		...(o.folders?.length && { folders: o.folders }),
		dataNames,
		...(placesOf(sources).length && { compared: placesOf(sources) }),
		...(c.parts && { parts: c.parts }),
		...(c.stated && { stated: c.stated }),
		aui: own
	};
	const merged = mergedAui(layers);
	const problems = dedupe([
		...c.problems,
		...merged.problems,
		...auiProblems(c.auiName ?? sidecarNames(dataName).aui, own)
	]);
	const applying =
		sources.length > 1
			? rulesApplying([
					c.auiName ? compareRulesOf(c.auiName, own.file) : [],
					...(c.partRules ?? [])
				])
			: undefined;
	const [firstText, ...otherTexts] = placed(sources).map(
		(s) => files[s.index].text
	);
	const textsDiffer = otherTexts.some((text) => text !== firstText);
	const rules: RulesFrom | undefined =
		c.leftOut || textsDiffer
			? {
					...(applying ?? { names: [], count: 0 }),
					...(c.leftOut && { leftOut: c.leftOut }),
					...(textsDiffer && { textsDiffer })
				}
			: applying;
	const at = { sources };
	const lone = loneDataFile(files);
	return {
		text: c.text,
		...(lone && { name: lone.name }),
		...(c.auiText !== undefined && { auiText: c.auiText }),
		...(c.auiName !== undefined && { auiName: c.auiName }),
		auiInvalid: !!own.invalid,
		...(rules && { rules }),
		...(c.tokens && { tokens: c.tokens }),
		layers,
		optionSources: merged.sources,
		problems,
		skipped: c.skipped,
		sources,
		optionsIn: (language, over) =>
			inLanguage(over ? mergeAui([merged.file, over]) : merged.file, language),
		ownIn: (language) => merged.own && inLanguage(merged.own, language),
		statedIn: (language) => c.stated && inLanguage(c.stated, language),
		sourceAt: (path) => sourceAt(at, files, path),
		documentPath: (name, path) => documentPath(at, files, name, path)
	};
}

/** Lists the sources that are compared: those with a key in the document. */
const placed = (sources: readonly Source[]) =>
	sources.filter((s) => s.key !== undefined);

/**
 * Counts the `compare` rules that apply to a comparison and names the files they come from, given a
 * list per level, nearest first: a pattern counts once, named by the files of the nearest level that
 * sets it (several compared files can set one alike). Gives nothing without a rule.
 */
function rulesApplying(
	levels: readonly (readonly RuleSource[])[]
): RulesFrom | undefined {
	const seen = new Set<string>();
	const names = new Set<string>();
	for (const level of levels) {
		const here = level.filter((r) => !seen.has(r.pattern));
		for (const { name, pattern } of here) {
			names.add(name);
			seen.add(pattern);
		}
	}
	return seen.size ? { names: [...names], count: seen.size } : undefined;
}

/** Keeps the first of problems that name the same file and say the same. */
function dedupe(problems: FileProblem[]): FileProblem[] {
	const seen = new Set<string>();
	return problems.filter((p) => {
		const key = `${p.name}\n${p.error}`;
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}
