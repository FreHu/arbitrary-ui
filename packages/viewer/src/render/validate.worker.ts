// Checks a document against its JSON Schema off the page's main thread: 100k rows take about
// half a second, too long to hold the page; telling which form 100k values under a `oneOf` take,
// about a third of one more. Imports no UI, so the inline bundle stays small.
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { parsedFiles } from '@arbitrary-ui/core/infer/schema/schema-refs';
import {
	validate,
	type SchemaError
} from '@arbitrary-ui/core/infer/schema/validate';
import { documentOf, type DocSource } from './doc-source';
import { serve } from './worker-channel';
import {
	matchVariants,
	type Variants
} from '@arbitrary-ui/core/infer/schema/variants';

export interface CheckRequest {
	id: number;
	/** Holds the document itself, when there's no `source` for it. */
	value?: unknown;
	source?: DocSource;
	/** Holds the schema's text, and the files its `$ref`s reach by path from its folder. */
	schema: string;
	files: Record<string, string>;
}

/** Gives two answers to each request: the errors first, then the forms its values take (variants.ts). */
export type CheckResult =
	| {
			id: number;
			kind: 'errors';
			errors: SchemaError[];
			total: number;
			/** Says why it couldn't be checked (validate.ts). */
			unchecked?: string;
	  }
	| ({ id: number; kind: 'variants' } & Variants);

serve<CheckRequest, CheckResult>((post) => (request) => {
	const { id, schema, files } = request;
	let parsed: unknown;
	let doc: unknown;
	try {
		parsed = parseJson(schema);
		doc = documentOf(request);
	} catch (e) {
		post({
			id,
			kind: 'errors',
			errors: [],
			total: 0,
			unchecked: messageOf(e)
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
});
