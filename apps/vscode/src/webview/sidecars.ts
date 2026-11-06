// What the files beside the data make of it, as the web app reads them: the hints, with the labels
// file in the reader's language laid over them, and what the data's JSON Schema says beneath.
import {
	labelsIn,
	parseHints,
	withLabels,
	type Hints
} from '@arbitrary-ui/core/infer/hints';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { schemaHints } from '@arbitrary-ui/core/infer/schema';

export function sidecarHints(beside: {
	hints?: string;
	labels: Record<string, string>;
	schema?: string;
	language: string;
}): { hints: Hints; schemaHints?: Hints } {
	const hints =
		beside.hints === undefined ? {} : parseHints(beside.hints).hints;
	const labels = labelsIn(beside.labels, beside.language);
	return {
		hints: labels ? withLabels(hints, labels.hints) : hints,
		schemaHints: schemaOf(beside.schema)
	};
}

/** Nothing from a schema that doesn't parse. */
function schemaOf(text: string | undefined): Hints | undefined {
	if (!text?.trim()) return undefined;
	try {
		return schemaHints(parseJson(text));
	} catch {
		return undefined;
	}
}
