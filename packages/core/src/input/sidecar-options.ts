// Works out what the files beside the data make of it, the same for every host: the aui files, the
// folders' under the data's own, in the reader's language, and what the data's JSON Schema says beneath.
// What they say wrong comes with them, by file, for every host to show.
import {
	inLanguage,
	mergeAui,
	readAui,
	type AuiFile,
	type AuiOptions
} from '../infer/aui';
import { messageOf } from '../infer/guards';
import { parseJson } from '../infer/json';
import { schemaOptionsOf } from '../infer/schema/schema';
import type { FolderAui } from './read-beside';
import { FOLDER_AUI, sidecarNames } from './sidecar';

/** Describes a file beside the data that says something wrong, or was left out for it. */
export interface FileProblem {
	/** Names the file by the name the reader knows: `orders.aui.json`, `shop/aui.json`. */
	name: string;
	/** Says what's wrong, in English. */
	error: string;
}

/** Holds the aui files that apply to a document, nearest last. */
export interface AuiLayers {
	/** Holds the folders' `aui.json` above the data, nearest first. */
	folders?: readonly FolderAui[];
	/** Holds what the own aui files of the files opened together say, each under its file's key (Combined.parts). */
	parts?: AuiFile;
	/** Holds the data's own aui file's text, or the file already read (the web app keeps the last that parsed). */
	aui?: string | AuiFile;
}

/**
 * Merges the aui files that apply to a document into one, the nearest winning: the farthest folder's
 * `aui.json`, nearer folders', the parts' own, then the data's own. Gives what each says wrong.
 */
export function mergedAui(
	layers: AuiLayers,
	/** Names the data's own aui file in what it says wrong. */
	ownName = 'data.aui.json'
): { file: AuiFile; problems: FileProblem[] } {
	const problems: FileProblem[] = [];
	const add = (name: string, errors: string[]) => {
		for (const error of errors) problems.push({ name, error });
	};
	const folders = [...(layers.folders ?? [])].reverse().map((f) => {
		const read = readAui(f.text, 'name');
		add(f.path || FOLDER_AUI, read.errors);
		return read.file;
	});
	let own: AuiFile = {};
	if (typeof layers.aui === 'string') {
		const read = readAui(layers.aui);
		add(ownName, read.errors);
		own = read.file;
	} else if (layers.aui) own = layers.aui;
	return {
		file: mergeAui([...folders, layers.parts ?? {}, own]),
		problems
	};
}

export function sidecarOptions(
	beside: AuiLayers & {
		schema?: string;
		/** Holds the files the schema's `$ref`s reach, by path from its folder (schemaFiles). */
		schemaFiles?: Record<string, string>;
		language: string;
		/** Holds the data file's name, for naming what's beside it; `aui` names an aui file of another name (a comparison's). */
		names?: { data: string; aui?: string; schema?: string };
	}
): {
	auiOptions: AuiOptions;
	schemaOptions?: AuiOptions;
	problems: FileProblem[];
} {
	const names = sidecarNames(beside.names?.data ?? 'data.json');
	const { file, problems } = mergedAui(beside, beside.names?.aui ?? names.aui);
	const notJson = (name: string, text: string | undefined) => {
		if (!text?.trim()) return;
		try {
			parseJson(text);
		} catch (e) {
			problems.push({
				name,
				error: `isn't JSON, so it was left out: ${messageOf(e)}`
			});
		}
	};
	notJson(beside.names?.schema ?? names.schema, beside.schema);
	for (const [path, text] of Object.entries(beside.schemaFiles ?? {}))
		notJson(path, text);
	return {
		auiOptions: inLanguage(file, beside.language),
		schemaOptions: schemaOptionsOf(beside.schema, beside.schemaFiles),
		problems
	};
}
