// Runs the select option's JSONPath query, the same in its worker (select.worker.ts) and on the page
// when there is none. Imports no UI, so the inline bundle stays small.
import { runQuery, type QueryResult } from '@arbitrary-ui/core/infer/jsonpath';
import { documentOf, type DocSource } from '../doc-source';
import type { Handler } from '../worker-channel';

export interface SelectRequest {
	id: number;
	query: string;
	/** Holds the document itself, when there's no `source` for it. */
	value?: unknown;
	source?: DocSource;
}

export interface SelectResult {
	id: number;
	result: QueryResult;
}

export const selectWork: Handler<SelectRequest, SelectResult> =
	(reply) => (request) => {
		const { id, query } = request;
		let doc: unknown;
		try {
			doc = documentOf(request);
		} catch (err) {
			reply({ id, result: { error: { message: String(err) } } });
			return;
		}
		reply({ id, result: runQuery(doc, query) });
	};
