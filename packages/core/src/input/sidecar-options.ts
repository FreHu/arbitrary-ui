// Works out what the files beside the data make of it, as the web app reads them: the options, with the labels
// in the reader's language laid over them, and what the data's JSON Schema says beneath. What
// they say wrong comes with them, by file, for every host to show.
import {
	labelsFor,
	parseAllLanguages,
	parseAui,
	parseLabels,
	withLabels,
	type AuiOptions
} from '../infer/aui';
import { messageOf } from '../infer/guards';
import { parseJson } from '../infer/json';
import { schemaOptionsOf } from '../infer/schema';
import { sidecarNames } from './sidecar';

/** Describes a file beside the data that says something wrong, or was left out for it. */
export interface FileProblem {
	/** Names the file, as the reader knows it: `orders.cs.labels.json`, `shop/labels.json`. */
	name: string;
	/** Says what's wrong, in English. */
	error: string;
}

export function sidecarOptions(beside: {
	/** Holds the aui file's text, or options already parsed (the web app keeps the last that parsed). */
	auiOptions?: string | AuiOptions;
	/** Holds one language's labels files, by language. */
	labels: Record<string, string>;
	/** Holds the data's own labels file in every language. */
	ownLabels?: string;
	/** Holds the folders' `labels.json`, nearest first. */
	folderLabels?: string[];
	schema?: string;
	/** Holds the files the schema's `$ref`s reach, by path from its folder (schemaFiles). */
	schemaFiles?: Record<string, string>;
	language: string;
	/** Holds the data file's name, for naming what's beside it; and the folders' labels files' paths. */
	names?: { data: string; folderLabels?: string[]; schema?: string };
}): {
	auiOptions: AuiOptions;
	schemaOptions?: AuiOptions;
	problems: FileProblem[];
} {
	const parsed =
		typeof beside.auiOptions === 'string'
			? parseAui(beside.auiOptions)
			: undefined;
	const auiOptions =
		typeof beside.auiOptions === 'string'
			? parsed!.auiOptions
			: (beside.auiOptions ?? {});
	const labels = labelsFor(
		{
			byLanguage: beside.labels,
			own: beside.ownLabels,
			folders: beside.folderLabels
		},
		beside.language
	);
	return {
		auiOptions: withLabels(auiOptions, labels),
		schemaOptions: schemaOptionsOf(beside.schema, beside.schemaFiles),
		problems: problemsOf(beside, parsed?.errors ?? [])
	};
}

function problemsOf(
	beside: Parameters<typeof sidecarOptions>[0],
	auiErrors: string[]
): FileProblem[] {
	const names = sidecarNames(beside.names?.data ?? 'data.json');
	const out: FileProblem[] = [];
	const add = (name: string, errors: string[]) => {
		for (const error of errors) out.push({ name, error });
	};
	add(names.hints, auiErrors);
	for (const [lang, text] of Object.entries(beside.labels))
		add(names.labels(lang), parseLabels(text).errors);
	if (beside.ownLabels !== undefined)
		add(names.ownLabels, parseAllLanguages(beside.ownLabels).errors);
	(beside.folderLabels ?? []).forEach((text, i) =>
		add(
			beside.names?.folderLabels?.[i] ?? 'labels.json',
			parseAllLanguages(text, 'name').errors
		)
	);
	const notJson = (name: string, text: string | undefined) => {
		if (!text?.trim()) return;
		try {
			parseJson(text);
		} catch (e) {
			out.push({
				name,
				error: `isn't JSON, so it was left out: ${messageOf(e)}`
			});
		}
	};
	notJson(beside.names?.schema ?? names.schema, beside.schema);
	for (const [path, text] of Object.entries(beside.schemaFiles ?? {}))
		notJson(path, text);
	return out;
}
