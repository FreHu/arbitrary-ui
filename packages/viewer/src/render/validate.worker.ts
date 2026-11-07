// Checks a document against its JSON Schema off the page's main thread: 100k rows take about
// half a second, too long to hold the page. Imports no UI, so the inline bundle stays small.
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { parsedFiles } from '@arbitrary-ui/core/infer/schema-refs';
import { validate, type SchemaError } from '@arbitrary-ui/core/infer/validate';

export interface CheckRequest {
	id: number;
	value: unknown;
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

self.onmessage = (e: MessageEvent<CheckRequest>) => {
	const { id, value, schema, files } = e.data;
	let parsed: unknown;
	try {
		parsed = parseJson(schema);
	} catch {
		// A schema that doesn't parse checks nothing.
		post({ id, errors: [], total: 0 });
		return;
	}
	post({ id, ...validate(value, parsed, parsedFiles(files)) });
};
