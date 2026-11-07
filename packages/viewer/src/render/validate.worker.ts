// Checks a document against its JSON Schema off the page's main thread: 100k rows take about
// half a second, too long to hold the page. Imports no UI, so the inline bundle stays small.
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { parsedFiles } from '@arbitrary-ui/core/infer/schema-refs';
import { validate, type SchemaError } from '@arbitrary-ui/core/infer/validate';

/**
 * JSON text that parses to the document, so the page hands the worker a string instead of the
 * value: a string copies in a tenth of the time (1M rows: 100 ms against 1.1 s). `key`: the
 * document is that field of what the text parses to (an exported page's embedded JSON).
 */
export interface DocSource {
	text: string;
	key?: string;
}

export interface CheckRequest {
	id: number;
	/** The document itself, when there's no `source` for it. */
	value?: unknown;
	source?: DocSource;
	/** The schema's text, and the files its `$ref`s reach by path from its folder. */
	schema: string;
	files: Record<string, string>;
}

export interface CheckResult {
	id: number;
	errors: SchemaError[];
	total: number;
}

/** The worker's own postMessage: `self` is typed as a window here. */
const post = (r: CheckResult) =>
	(self as unknown as { postMessage(m: CheckResult): void }).postMessage(r);

function documentOf({ value, source }: CheckRequest): unknown {
	if (!source) return value;
	const parsed = parseJson(source.text);
	return source.key === undefined
		? parsed
		: (parsed as Record<string, unknown>)[source.key];
}

self.onmessage = (e: MessageEvent<CheckRequest>) => {
	const { id, schema, files } = e.data;
	let parsed: unknown;
	let doc: unknown;
	try {
		parsed = parseJson(schema);
		doc = documentOf(e.data);
	} catch {
		// A schema, or a source, that doesn't parse checks nothing.
		post({ id, errors: [], total: 0 });
		return;
	}
	post({ id, ...validate(doc, parsed, parsedFiles(files)) });
};
