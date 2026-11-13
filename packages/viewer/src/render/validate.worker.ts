// Checks a document against its JSON Schema off the page's main thread: 100k rows take about
// half a second, too long to hold the page; telling which form 100k values under a `oneOf` take,
// about a third of one more. Imports no UI, so the inline bundle stays small.
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { parsedFiles } from '@arbitrary-ui/core/infer/schema-refs';
import { validate, type SchemaError } from '@arbitrary-ui/core/infer/validate';
import { documentOf, type DocSource } from './doc-source';
export type { DocSource };
import {
	matchVariants,
	type Variants
} from '@arbitrary-ui/core/infer/variants';

export interface CheckRequest {
	id: number;
	/** The document itself, when there's no `source` for it. */
	value?: unknown;
	source?: DocSource;
	/** The schema's text, and the files its `$ref`s reach by path from its folder. */
	schema: string;
	files: Record<string, string>;
}

/** Two answers to each request: the errors first, then the forms its values take (variants.ts). */
export type CheckResult =
	| { id: number; kind: 'errors'; errors: SchemaError[]; total: number }
	| ({ id: number; kind: 'variants' } & Variants);

/** The worker's own postMessage: `self` is typed as a window here. */
const post = (r: CheckResult) =>
	(self as unknown as { postMessage(m: CheckResult): void }).postMessage(r);

self.onmessage = (e: MessageEvent<CheckRequest>) => {
	const { id, schema, files } = e.data;
	let parsed: unknown;
	let doc: unknown;
	try {
		parsed = parseJson(schema);
		doc = documentOf(e.data);
	} catch {
		// A schema, or a source, that doesn't parse checks nothing.
		post({
			id,
			kind: 'errors',
			errors: [],
			total: 0
		});
		post({
			id,
			kind: 'variants',
			choices: [],
			matches: []
		});
		return;
	}
	const refs = parsedFiles(files);
	post({
		id,
		kind: 'errors',
		...validate(doc, parsed, refs)
	});
	post({
		id,
		kind: 'variants',
		...matchVariants(doc, parsed, refs)
	});
};
