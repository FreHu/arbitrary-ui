// Works out what the files beside the data make of it, the same for every host: the aui files, the
// folders' under the data's own, in the reader's language, and what the data's JSON Schema says beneath.
// What they say wrong comes with them, by file, for every host to show.
import {
	inLanguage,
	intoComparison,
	keyFor,
	layeredOptions,
	mergeAui,
	readAui,
	settledMasks,
	type AuiFile,
	type AuiOptions,
	type PartPlace,
	type ReadAui
} from '../infer/aui';
import { jsonErrorAt, type AuiEdit } from '../infer/aui-edit';
import { messageOf } from '../infer/guards';
import { own, ownOrMade } from '../infer/record';
import { parseJson, stringify } from '../infer/json';
import { withClefColumns } from '../infer/formats/clef';
import { listOf, t } from '../i18n/language.svelte';
import type { OwnKeys } from '../infer/column-names';
import { MarkdownDoc } from '../infer/markdown';
import { unmatchedKeys } from '../infer/unmatched-keys';
import { unusedMasks } from '../infer/unused-masks';
import type { UnknownName } from '../infer/closest-name';
import { baseName } from './file-name';
import { schemaOptionsOf } from '../infer/schema/schema';
import type { FolderAui } from './read-beside';
import { matchesName } from './file-pattern';
import { FOLDER_AUI, sidecarNames } from './sidecar';

/** Describes a file beside the data that says something wrong, or was left out for it. */
export interface FileProblem {
	/** Names the file by the name the reader knows: `orders.aui.json`, `shop/aui.json`. */
	name: string;
	/** Says what's wrong, in English. */
	error: string;
	/** Holds where the file stops reading as JSON, an offset into its text, when that is what's wrong. */
	at?: number;
}

/** Lists what an aui file read says wrong as problems of `name`, with where it stops reading as JSON. */
export const auiProblems = (
	name: string,
	read: Pick<ReadAui, 'errors' | 'invalidAt'>
): FileProblem[] =>
	read.errors.map((error) => ({
		name,
		error,
		...(read.invalidAt !== undefined && { at: read.invalidAt })
	}));

/** Holds the aui files that apply to a document, nearest last. */
export interface AuiLayers {
	/** Holds the `aui.json` in the data's folder, or in each folder of files opened together. */
	folders?: readonly FolderAui[];
	/** Names the data files shown, which the aui files' `files` entries match: one, or each file compared. */
	dataNames?: readonly string[];
	/** Holds each compared file's place: a folder's `aui.json` applies to each, its `"$"` and paths under every one. */
	compared?: readonly PartPlace[];
	/** Holds what the own aui files of the files opened together say, each under its file's key (Combined.parts). */
	parts?: AuiFile;
	/** Holds the data's own aui file's text, or the file already read (the web app keeps the last that parsed). */
	aui?: string | Pick<ReadAui, 'file' | 'entries' | 'schemas'>;
	/** Holds options given for this one time, over every aui file: a command's `--options`. */
	over?: AuiFile;
}

/**
 * Says where an option that applies comes from: a folder's `aui.json` or the data's own aui file, by the
 * name the reader knows, and the `files` entry by its place in the list when one set it; or the own aui
 * files of the files compared.
 */
export interface OptionSource {
	kind: 'folder' | 'own' | 'parts';
	/** Names the aui file, as problems name it: `aui.json`, `2026/aui.json`, `orders.aui.json`. */
	file?: string;
	/** Holds the place in the file's `files` list of the entry that set it. */
	entry?: number;
}

/** Holds where each option that applies comes from, by key, then option (mergedAui). */
export type AuiSources = Record<string, Record<string, OptionSource>>;

/** Holds an aui file whose options apply, and how many of them do. */
export interface AuiFileUsed {
	/** Says whether it is a folder's `aui.json` or the data's own aui file. */
	kind: 'folder' | 'own';
	/** Names the file as problems name it: `aui.json`, `orders.aui.json`. */
	file: string;
	/** Counts the options it sets that apply, its `files` entries' included. */
	options: number;
	/** Holds the `files` entry every one of those options comes from, when one does: where to open it. */
	entry?: number;
}

/**
 * Lists the aui files options come from (`sources`), each once with how many it sets: the folders'
 * first, then the data's own. The compared files' own aui files are each their part's, so none is
 * named here.
 */
export function auiFilesUsed(sources: AuiSources): AuiFileUsed[] {
	const used = new Map<
		string,
		AuiFileUsed & { entries: Set<number | undefined> }
	>();
	for (const options of Object.values(sources))
		for (const { kind, file, entry } of Object.values(options)) {
			if (file === undefined || kind === 'parts') continue;
			const seen = used.get(file) ?? {
				kind,
				file,
				options: 0,
				entries: new Set()
			};
			seen.options++;
			seen.entries.add(entry);
			used.set(file, seen);
		}
	return [...used.values()]
		.sort((a, b) => Number(a.kind === 'own') - Number(b.kind === 'own'))
		.map(({ entries, ...f }) => {
			const [only] = entries;
			return entries.size === 1 && only !== undefined
				? { ...f, entry: only }
				: f;
		});
}

/** Holds Save view's edits by the file they go into: the data's own aui file, or a folder's entries. */
export interface RoutedEdits {
	own: AuiEdit[];
	/** Holds the edits into folders' `files` entries, by the folder file's name (OptionSource.file). */
	folders: Map<string, AuiEdit[]>;
}

/**
 * Sends each of Save view's edits back where its option comes from (`sources`): into the folder
 * file's `files` entry that set it, so the next export that entry matches reads it too. Any other
 * edit goes into the data's own aui file, an option a folder file's top level sets included:
 * writing that there would change every other file in the folder.
 */
export function routedEdits(
	edits: readonly AuiEdit[],
	sources: AuiSources
): RoutedEdits {
	const routed: RoutedEdits = { own: [], folders: new Map() };
	for (const e of edits) {
		const from = own(sources, keyFor(sources, e.pattern))?.[e.option];
		if (from?.kind !== 'folder' || from.entry === undefined || !from.file) {
			routed.own.push(e);
			continue;
		}
		const into = routed.folders.get(from.file) ?? [];
		into.push({ ...e, entry: from.entry });
		routed.folders.set(from.file, into);
	}
	return routed;
}

/** Holds one layer of options and where it comes from. */
interface Layer {
	file: AuiFile;
	source: OptionSource;
}

/**
 * Lists an aui file's layers that apply to data files `names`: its top level, then its matching
 * entries in the order written, each under every compared file's key when `compared`.
 */
function layersOf(
	read: Pick<ReadAui, 'file' | 'entries'>,
	source: OptionSource,
	names: readonly string[],
	compared: readonly PartPlace[] | undefined
): Layer[] {
	const layers: Layer[] = [
		{ file: read.file, source },
		...(read.entries ?? [])
			.filter((e) => names.some((n) => matchesName(e.match, n)))
			.map((e) => ({ file: e.file, source: { ...source, entry: e.at } }))
	];
	return compared
		? layers.map((l) => ({ ...l, file: intoComparison(l.file, compared) }))
		: layers;
}

/** Lists the options the document's own aui file sets, by key: a folder's may be meant for its other files. */
export const ownKeys = (sources: AuiSources): OwnKeys =>
	Object.fromEntries(
		Object.entries(sources).flatMap(([key, by]) => {
			const own = Object.keys(by).filter((o) => by[o].kind === 'own');
			return own.length ? [[key, own]] : [];
		})
	);

/** Lists the keys whose mask the document's own aui file sets. */
export const ownMasks = (own: OwnKeys): string[] =>
	Object.keys(own).filter((key) => own[key].includes('mask'));

/** Holds a mask that hides nothing, with the aui file that sets it and the file it is for where the document shows several. */
export interface UnusedMask extends UnknownName {
	file?: string;
	of?: string;
}

/** Says that a mask hides nothing, in a sentence. */
export function unusedMaskText({ name, suggestion, file, of }: UnusedMask) {
	const about = { pattern: name };
	if (file !== undefined && of !== undefined)
		return suggestion === undefined
			? t('aui.maskUnusedIn', { ...about, file, of })
			: t('aui.maskUnusedInHint', { ...about, file, of, suggestion });
	return suggestion === undefined
		? t('aui.maskUnused', about)
		: t('aui.maskUnusedHint', { ...about, suggestion });
}

/** Says that a key of the aui file matches nothing, in a sentence. */
const unusedKeyText = ({ name, suggestion }: UnknownName) =>
	suggestion === undefined
		? t('aui.keyUnused', { pattern: name })
		: t('aui.keyUnusedHint', { pattern: name, suggestion });

/**
 * Says which of `keys`, an aui file's, match nothing in `value` (unmatchedKeys, which `most` limits), a sentence
 * each. A column the options add counts as a field, and so does one that the file or its schema states
 * (`schemaOptions`: a Serilog log's `level`). A markdown file's keys name its blocks, which this doesn't place:
 * nothing is said of them.
 */
export function unusedKeyNotes(
	keys: readonly string[],
	value: unknown,
	{
		auiOptions,
		schemaOptions
	}: { auiOptions: AuiOptions; schemaOptions: AuiOptions | undefined },
	most?: number
): string[] {
	if (!keys.length || value instanceof MarkdownDoc) return [];
	const options = layeredOptions(schemaOptions ?? {}, auiOptions);
	return unmatchedKeys(keys, value, options, most).map(unusedKeyText);
}

/** Says which masks among `patterns` hide nothing in `value` (unusedMasks), a sentence each. */
export const unusedMaskNotes = (
	patterns: readonly string[],
	value: unknown,
	auiOptions: AuiOptions
): string[] =>
	patterns.length
		? unusedMasks(patterns, value, auiOptions).map(unusedMaskText)
		: [];

/**
 * Says which entries of a folder's `aui.json` that mask something match none of the folder's files, `names`:
 * a file renamed since would show what they hid.
 */
export const unusedEntryNotes = (
	{ path, text }: FolderAui,
	names: readonly string[]
): string[] =>
	(readAui(text).entries ?? []).flatMap(({ match, file }) =>
		Object.values(file).some((o) => o.mask)
		&& !names.some((n) => matchesName(match, n))
			? [
					t('aui.maskEntryUnused', {
						file: baseName(path) || FOLDER_AUI,
						match: listOf([match].flat(), 'disjunction')
					})
				]
			: []
	);

/** Says of each place options name a JSON Schema at (ReadAui.schemas) that it does nothing there. */
export const unusedSchemaNotes = (
	schemas: readonly string[] | undefined
): string[] =>
	(schemas ?? []).map((pattern) => t('aui.errorSchemaHere', { pattern }));

/** Records, layer by layer, the source of each option a layer sets over those below it. */
function recordSources(sources: AuiSources, layers: readonly Layer[]) {
	for (const { file, source } of layers)
		for (const [pattern, options] of Object.entries(file))
			for (const option of Object.keys(options))
				ownOrMade(sources, pattern, () => ({}))[option] = source;
}

/**
 * Merges the aui files that apply to a document into one, the nearest winning: the folders' `aui.json`,
 * the parts' own, then the data's own, each with its entries that match the data's names. Folder files
 * that set one option differently (files compared from two folders) cancel each other. Gives what each
 * says wrong, and where each option that applies comes from.
 */
export function mergedAui(
	layers: AuiLayers,
	/** Names the data's own aui file in what it says wrong. */
	ownName = 'data.aui.json'
): {
	file: AuiFile;
	/** Holds the same without what the folders' files say; unset where there are none. */
	own?: AuiFile;
	problems: FileProblem[];
	sources: AuiSources;
} {
	const problems: FileProblem[] = [];
	const sources: AuiSources = {};
	const names = layers.dataNames ?? [];
	const folders = (layers.folders ?? []).map((f) => {
		const read = readAui(f.text);
		const name = f.path || FOLDER_AUI;
		problems.push(...auiProblems(name, read));
		const own = layersOf(
			read,
			{ kind: 'folder', file: name },
			names,
			layers.compared
		);
		recordSources(sources, own);
		return { name, file: mergeAui(own.map((l) => l.file)) };
	});
	const folderFile = agreed(folders, problems, sources);
	let own: Layer[] = [];
	/** Says that a comparison's own aui file names a schema: files compared are checked against none. */
	const sayUnusedSchema = ({ schemas }: Pick<ReadAui, 'schemas'>) => {
		if (layers.compared)
			for (const error of unusedSchemaNotes(schemas))
				problems.push({ name: ownName, error });
	};
	const ownSource: OptionSource = { kind: 'own', file: ownName };
	if (typeof layers.aui === 'string') {
		const read = readAui(layers.aui);
		problems.push(...auiProblems(ownName, read));
		sayUnusedSchema(read);
		own = layersOf(read, ownSource, names, undefined);
	} else if (layers.aui) {
		sayUnusedSchema(layers.aui);
		own = layersOf(layers.aui, ownSource, names, undefined);
	}
	const parts: Layer[] = layers.parts
		? [{ file: layers.parts, source: { kind: 'parts' } }]
		: [];
	recordSources(sources, [...parts, ...own]);
	const nearer = [...parts, ...own].map((l) => l.file);
	const file = mergeAui([folderFile, ...nearer]);
	// Alone, a file's own mask wins over its folder's; compared, no file may show what another hides.
	const settled = layers.compared
		? mergeAui([
				file,
				settledMasks([
					...folders.map((f) => f.file),
					layers.parts ?? {},
					mergeAui(own.map((l) => l.file))
				])
			])
		: file;
	return {
		file: layers.over ? mergeAui([settled, layers.over]) : settled,
		own: folders.length
			? mergeAui([...nearer, ...(layers.over ? [layers.over] : [])])
			: undefined,
		problems,
		sources
	};
}

/**
 * Lays several folders' aui files together, leaving out each option two of them set differently, and
 * says so in each of those files' problems: no folder wins by the order the files were picked in. An
 * option left out has no source. A `mask` never goes: two that differ hide the value whole.
 */
function agreed(
	folders: readonly { name: string; file: AuiFile }[],
	problems: FileProblem[],
	sources: AuiSources
): AuiFile {
	if (folders.length < 2) return folders[0]?.file ?? {};
	const out = mergeAui(folders.map((f) => f.file));
	for (const [pattern, options] of Object.entries(out))
		for (const option of Object.keys(options) as (keyof typeof options)[]) {
			const setting = folders.filter((f) =>
				Object.hasOwn(own(f.file, pattern) ?? {}, option)
			);
			const values = new Set(
				setting.map((f) => stringify(f.file[pattern][option]))
			);
			if (values.size < 2) continue;
			if (option === 'mask') {
				options.mask = 'redact';
				continue;
			}
			delete options[option];
			delete sources[pattern][option];
			for (const f of setting)
				problems.push({
					name: f.name,
					error: t('aui.errorFoldersDisagree', { pattern, option })
				});
		}
	return out;
}

/**
 * Layers what the file states itself under the schema's options, and the reader's go above them all:
 * at the bottom, what the file itself says (ReadFile.auiOptions), then what the text's comments say
 * (Parsed.comments). Each key's option replaces the one below.
 */
export const withComments = (
	comments: AuiOptions | undefined,
	schemaOptions: AuiOptions | undefined,
	fileOptions?: AuiOptions
): AuiOptions | undefined =>
	comments || fileOptions
		? { ...fileOptions, ...comments, ...schemaOptions }
		: schemaOptions;

/** Holds what a document's options are made of, beside it and in it (documentOptions). */
export interface DocumentLayers extends AuiLayers {
	schema?: string;
	/** Holds the files the schema's `$ref`s reach, by path from its folder (schemaFiles). */
	schemaFiles?: Record<string, string>;
	language: string;
	/** Holds the data file's name, for naming what's beside it; `aui` names an aui file of another name (a comparison's). */
	names?: { data: string; aui?: string; schema?: string };
	/**
	 * Holds what the text's comments say (Parsed.comments). Unset where the host doesn't read the text
	 * itself: the shared Viewer lays its own read's comments in with withComments.
	 */
	comments?: AuiOptions;
	/** Holds what the file states about how it shows, read from its bytes (ReadFile.auiOptions). */
	fileOptions?: AuiOptions;
	/** Holds what files compared state themselves (Combined.stated), under every other option. */
	stated?: AuiFile;
}

/**
 * Works out how a document shows from the files beside it and what it states itself, the same for
 * every host and the CLI. `auiOptions`: the aui files, the folders' under the parts' under the data's
 * own, in the reader's language; a host lays the reader's own options over them. `schemaOptions`
 * goes beneath: what the file states, under its comments, under its JSON Schema. `problems` names
 * what a file says wrong.
 */
export function documentOptions(layers: DocumentLayers): {
	auiOptions: AuiOptions;
	/**
	 * Holds the same without what the folder's `aui.json` says, where it has one: what the document itself asks of
	 * the files it embeds, whose own aui files win over a folder's.
	 */
	ownOptions?: AuiOptions;
	schemaOptions?: AuiOptions;
	problems: FileProblem[];
	/** Says where each aui option comes from, by key, then option (mergedAui). */
	sources: AuiSources;
} {
	const names = sidecarNames(layers.names?.data ?? 'data.json');
	const { file, own, problems, sources } = mergedAui(
		{
			...layers,
			dataNames:
				layers.dataNames
				?? (layers.names?.data === undefined ? [] : [layers.names.data])
		},
		layers.names?.aui ?? names.aui
	);
	const notJson = (name: string, text: string | undefined) => {
		if (!text?.trim()) return;
		try {
			parseJson(text);
		} catch (e) {
			const at = jsonErrorAt(text);
			problems.push({
				name,
				error: `isn't JSON, so it was left out: ${messageOf(e)}`,
				...(at !== undefined && { at })
			});
		}
	};
	notJson(layers.names?.schema ?? names.schema, layers.schema);
	for (const [path, text] of Object.entries(layers.schemaFiles ?? {}))
		notJson(path, text);
	const fileOptions = layers.stated
		? { ...layers.fileOptions, ...inLanguage(layers.stated, layers.language) }
		: layers.fileOptions;
	return {
		auiOptions: withClefColumns(inLanguage(file, layers.language), {
			...fileOptions,
			...layers.comments
		}),
		// Always named: the viewer keeps what a change leaves out.
		ownOptions: own && inLanguage(own, layers.language),
		schemaOptions: withComments(
			layers.comments,
			schemaOptionsOf(layers.schema, layers.schemaFiles),
			fileOptions
		),
		problems,
		sources
	};
}
