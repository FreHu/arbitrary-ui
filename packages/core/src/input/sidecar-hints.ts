// What the files beside the data make of it, as the web app reads them: the hints, with the labels
// in the reader's language laid over them, and what the data's JSON Schema says beneath.
import { labelsFor, parseHints, withLabels, type Hints } from '../infer/hints';
import { schemaHintsOf } from '../infer/schema';

export function sidecarHints(beside: {
	/** The hints file's text, or hints already parsed (the web app keeps the last that parsed). */
	hints?: string | Hints;
	/** One language's labels files, by language. */
	labels: Record<string, string>;
	/** The data's own labels file in every language. */
	ownLabels?: string;
	/** The folders' `labels.json`, nearest first. */
	folderLabels?: string[];
	schema?: string;
	/** The files the schema's `$ref`s reach, by path from its folder (schemaFiles). */
	schemaFiles?: Record<string, string>;
	language: string;
}): { hints: Hints; schemaHints?: Hints } {
	const hints =
		typeof beside.hints === 'string'
			? parseHints(beside.hints).hints
			: (beside.hints ?? {});
	const labels = labelsFor(
		{
			byLanguage: beside.labels,
			own: beside.ownLabels,
			folders: beside.folderLabels
		},
		beside.language
	);
	return {
		hints: withLabels(hints, labels),
		schemaHints: schemaHintsOf(beside.schema, beside.schemaFiles)
	};
}
