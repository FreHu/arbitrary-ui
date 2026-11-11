// Runs the select hint's JSONPath query off the page's main thread: a filter's regex runs on
// JavaScript's backtracking engine, so a hostile one can run forever, and the page stops this
// worker rather than freeze. Imports no UI, so the inline bundle stays small.
import { runQuery, type QueryResult } from '@arbitrary-ui/core/infer/jsonpath';
import { documentOf, type DocSource } from './doc-source';

export interface SelectRequest {
	id: number;
	query: string;
	/** The document itself, when there's no `source` for it. */
	value?: unknown;
	source?: DocSource;
}

export interface SelectResult {
	id: number;
	result: QueryResult;
}

/** The worker's own postMessage: `self` is typed as a window here. */
const post = (r: SelectResult) =>
	(self as unknown as { postMessage(m: SelectResult): void }).postMessage(r);

self.onmessage = (e: MessageEvent<SelectRequest>) => {
	const { id, query } = e.data;
	let doc: unknown;
	try {
		doc = documentOf(e.data);
	} catch (err) {
		post({ id, result: { error: { message: String(err) } } });
		return;
	}
	post({ id, result: runQuery(doc, query) });
};
