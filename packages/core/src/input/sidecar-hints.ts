// What the files beside the data make of it, as the web app reads them: the hints, with the labels
// file in the reader's language laid over them, and what the data's JSON Schema says beneath.
import { labelsIn, parseHints, withLabels, type Hints } from '../infer/hints';
import { schemaHintsOf } from '../infer/schema';

export function sidecarHints(beside: {
	hints?: string;
	labels: Record<string, string>;
	schema?: string;
	/** The files the schema's `$ref`s reach, by path from its folder (schemaFiles). */
	schemaFiles?: Record<string, string>;
	language: string;
}): { hints: Hints; schemaHints?: Hints } {
	const hints =
		beside.hints === undefined ? {} : parseHints(beside.hints).hints;
	const labels = labelsIn(beside.labels, beside.language);
	return {
		hints: labels ? withLabels(hints, labels.hints) : hints,
		schemaHints: schemaHintsOf(beside.schema, beside.schemaFiles)
	};
}
