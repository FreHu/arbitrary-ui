// Opens files together the same way in every host: the document they make, the way back from it to
// each file, the comparison's own aui file and its rules, the options all their aui files make, and
// one list of what those say wrong. Hosts read the files and show the problems; this decides the rest.
import {
	inLanguage,
	readAui,
	type AuiOptions,
	type Path,
	type ReadAui
} from '../infer/aui';
import {
	combineFiles,
	compareRulesOf,
	type Combined,
	type InputFile,
	type RuleSource,
	type SkippedFile
} from './combine';
import { documentPath, sourceAt, type SourceHit } from './combined-source';
import type { FolderAui } from './read-beside';
import { isAuiFile, isFolderAui, loneDataFile, sidecarNames } from './sidecar';
import {
	auiProblems,
	mergedAui,
	type AuiLayers,
	type AuiSources,
	type FileProblem
} from './sidecar-options';

/** Holds a file opened with others, and where it sits when the host knows. */
export interface TogetherFile extends InputFile {
	/**
	 * Holds the file's path from the folder the folders' `aui.json` are read from (FolderAui.path).
	 * A folder's `aui.json` at a path `folders` holds already is left out: it applies, and is said
	 * wrong, once.
	 */
	path?: string;
}

/**
 * Names the aui files a comparison's `compare` rules come from, nearest first, and counts the rules:
 * they hide differences, so the comparison says so.
 */
export interface RulesFrom {
	names: string[];
	count: number;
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
	/** Names the aui files the comparison's `compare` rules come from, and counts them; unset without any. */
	rules?: RulesFrom;
	/** Holds the aui files that apply, as documentOptions takes them: a host that edits the options lays its own text in. */
	layers: Omit<AuiLayers, 'aui'> & { aui: Pick<ReadAui, 'file' | 'entries'> };
	/** Says where each option that applies comes from (mergedAui). */
	optionSources: AuiSources;
	/** Lists what the aui files say wrong, by file, each once. */
	problems: FileProblem[];
	/** Lists the files left out because they couldn't be read as data. */
	skipped: SkippedFile[];
	/** Says which file (its index among those given) is where in `text` (Combined.sources). */
	sources: Combined['sources'];
	/** Gives the options of every aui file, nearest winning, in `language`. */
	optionsIn(language: string): AuiOptions;
	/** Finds the file a path of the document leads into (sourceAt). */
	sourceAt(path: Path): SourceHit | undefined;
	/** Turns a file's name and a path in it into the document's path (documentPath). */
	documentPath(name: string | undefined, path: Path): Path;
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
	const kept = files.flatMap((f, index) =>
		isFolderAui(f.name) && f.path !== undefined && readAbove.has(f.path)
			? []
			: [{ ...f, index }]
	);
	const c = combineFiles(kept, {
		inOrder: o.inOrder,
		keyed: o.keyed,
		folderAui: o.folders?.map((f) => f.text)
	});
	const sources = c.sources.map((s) => ({ ...s, index: kept[s.index].index }));
	const own = readAui(c.auiText ?? '');
	const dataName = files.find((f) => !isAuiFile(f.name))?.name ?? 'data.json';
	const layers = {
		...(o.folders?.length && { folders: o.folders }),
		dataNames: files.flatMap((f) => (isAuiFile(f.name) ? [] : [f.name])),
		...(sources.some((s) => s.key !== undefined) && {
			compared: sources.flatMap((s) => (s.key === undefined ? [] : [s.key]))
		}),
		...(c.parts && { parts: c.parts }),
		aui: own
	};
	const merged = mergedAui(layers);
	const problems = dedupe([
		...c.problems,
		...merged.problems,
		...auiProblems(c.auiName ?? sidecarNames(dataName).aui, own)
	]);
	const rules =
		sources.length > 1
			? rulesApplying([
					c.auiName ? compareRulesOf(c.auiName, own.file) : [],
					...(c.partRules ?? [])
				])
			: undefined;
	const at = { sources };
	const lone = loneDataFile(files);
	return {
		text: c.text,
		...(lone && { name: lone.name }),
		...(c.auiText !== undefined && { auiText: c.auiText }),
		...(c.auiName !== undefined && { auiName: c.auiName }),
		auiInvalid: !!own.invalid,
		...(rules && { rules }),
		layers,
		optionSources: merged.sources,
		problems,
		skipped: c.skipped,
		sources,
		optionsIn: (language) => inLanguage(merged.file, language),
		sourceAt: (path) => sourceAt(at, files, path),
		documentPath: (name, path) => documentPath(at, files, name, path)
	};
}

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
