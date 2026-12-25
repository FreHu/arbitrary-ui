// The schema check's work, shared by its worker and the page it falls back to when a worker
// can't start.
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { parsedFiles } from '@arbitrary-ui/core/infer/schema/schema-refs';
import {
	validate,
	type SchemaError
} from '@arbitrary-ui/core/infer/schema/validate';
import {
	matchVariants,
	type Variants
} from '@arbitrary-ui/core/infer/schema/variants';
import { documentOf, type DocSource } from './doc-source';
import type { Handler } from './worker-channel';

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
			/** Counts the values that break it (Validation.values). */
			values: number;
			/** Says why it couldn't be checked (validate.ts). */
			unchecked?: string;
	  }
	| ({ id: number; kind: 'variants' } & Variants);

export const checkHandler: Handler<CheckRequest, CheckResult> =
	(post) => (request) => {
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
				values: 0,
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
	};
