// Works out what the files beside the data make of it, the same for every host: the aui files, the
// folders' under the data's own, in the reader's language, and what the data's JSON Schema says beneath.
// What they say wrong comes with them, by file, for every host to show.
import {
	auiFor,
	underEach,
	inLanguage,
	mergeAui,
	readAui,
	type AuiFile,
	type AuiOptions,
	type ReadAui
} from '../infer/aui';
import { jsonErrorAt } from '../infer/aui-edit';
import { messageOf } from '../infer/guards';
import { parseJson, stringify } from '../infer/json';
import { t } from '../i18n/language.svelte';
import { schemaOptionsOf } from '../infer/schema/schema';
import type { FolderAui } from './read-beside';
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
	/** Holds each compared file's key: a folder's `aui.json` applies to each, its `"$"` and paths under every key. */
	compared?: readonly string[];
	/** Holds what the own aui files of the files opened together say, each under its file's key (Combined.parts). */
	parts?: AuiFile;
	/** Holds the data's own aui file's text, or the file already read (the web app keeps the last that parsed). */
	aui?: string | Pick<ReadAui, 'file' | 'entries'>;
}

/**
 * Merges the aui files that apply to a document into one, the nearest winning: the folders' `aui.json`,
 * the parts' own, then the data's own, each with its entries that match the data's names. Folder files
 * that set one option differently (files compared from two folders) cancel each other. Gives what each
 * says wrong.
 */
export function mergedAui(
	layers: AuiLayers,
	/** Names the data's own aui file in what it says wrong. */
	ownName = 'data.aui.json'
): { file: AuiFile; problems: FileProblem[] } {
	const problems: FileProblem[] = [];
	const names = layers.dataNames ?? [];
	const folders = (layers.folders ?? []).map((f) => {
		const read = readAui(f.text);
		const name = f.path || FOLDER_AUI;
		problems.push(...auiProblems(name, read));
		const file = auiFor(read, names);
		return {
			name,
			file: layers.compared ? underEach(file, layers.compared) : file
		};
	});
	let own: AuiFile = {};
	if (typeof layers.aui === 'string') {
		const read = readAui(layers.aui);
		problems.push(...auiProblems(ownName, read));
		own = auiFor(read, names);
	} else if (layers.aui) own = auiFor(layers.aui, names);
	return {
		file: mergeAui([agreed(folders, problems), layers.parts ?? {}, own]),
		problems
	};
}

/**
 * Lays several folders' aui files together, leaving out each option two of them set differently, and
 * says so in each of those files' problems: no folder wins by the order the files were picked in.
 */
function agreed(
	folders: readonly { name: string; file: AuiFile }[],
	problems: FileProblem[]
): AuiFile {
	if (folders.length < 2) return folders[0]?.file ?? {};
	const out = mergeAui(folders.map((f) => f.file));
	for (const [pattern, options] of Object.entries(out))
		for (const option of Object.keys(options) as (keyof typeof options)[]) {
			const setting = folders.filter((f) =>
				Object.hasOwn(f.file[pattern] ?? {}, option)
			);
			const values = new Set(
				setting.map((f) => stringify(f.file[pattern][option]))
			);
			if (values.size < 2) continue;
			delete options[option];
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
 * at the bottom, what a file read from its bytes says (ReadFile.auiOptions, a workbook's number formats),
 * then what the text's comments say (Parsed.comments). Each key's option replaces the one below.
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
	schemaOptions?: AuiOptions;
	problems: FileProblem[];
} {
	const names = sidecarNames(layers.names?.data ?? 'data.json');
	const { file, problems } = mergedAui(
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
	return {
		auiOptions: inLanguage(file, layers.language),
		schemaOptions: withComments(
			layers.comments,
			schemaOptionsOf(layers.schema, layers.schemaFiles),
			layers.fileOptions
		),
		problems
	};
}
