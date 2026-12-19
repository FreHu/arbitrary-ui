// Runs the select option's query in a worker (select.worker.ts): a hostile filter regex there
// can't freeze the page, and a newer query or document stops it. Inline, so every host's
// single-file bundle carries it. A host whose CSP refuses workers from blob: URLs (a Chromium
// extension's pages) runs it on the page.
import { queried } from '@arbitrary-ui/core/infer/as-shown';
import { valueAt } from '@arbitrary-ui/core/infer/guards';
import type { QueryResult } from '@arbitrary-ui/core/infer/jsonpath';
import type { DocSource } from '../doc-source';
import {
	selectWork,
	type SelectRequest,
	type SelectResult
} from './select-work';
import SelectWorker from './select.worker?worker&inline';
import { WorkerChannel } from '../worker-channel';

/**
 * Swaps each match's value, the structured clone a worker posts back, for the page's own at its path:
 * the clone has new objects, so it would lose what the page keeps beside them (a long decimal's
 * written digits).
 */
function onPage(result: QueryResult, value: unknown): QueryResult {
	if ('error' in result) return result;
	const doc = queried(value);
	return {
		matches: result.matches.map((m) => ({
			path: m.path,
			value: valueAt(doc, m.path) ?? m.value
		}))
	};
}

/**
 * Runs `query` over `value` once, in a worker as QuerySelect does, for what needs its matches outside
 * a page (an export). The worker ends with the answer.
 */
export function selectOnce(
	value: unknown,
	query: string
): Promise<QueryResult> {
	return new Promise((resolve) => {
		const channel: WorkerChannel<SelectRequest, SelectResult> =
			new WorkerChannel<SelectRequest, SelectResult>({
				worker: () => new SelectWorker(),
				handler: selectWork,
				onReply: (r) => {
					channel.destroy();
					resolve(onPage(r.result, value));
				},
				onLost: () => {
					channel.toPage();
					channel.send(request);
				}
			});
		const request: SelectRequest = { id: 1, query, value };
		channel.send(request);
	});
}

export class QuerySelect {
	/** Holds the last finished query and what it found, kept while the next runs on a newer document. */
	result = $state.raw<{ query: string; result: QueryResult }>();
	#id = 0;
	#last?: SelectRequest;
	#running = false;
	/** Holds the document the last query runs over, whose own values its matches show. */
	#value: unknown;
	#channel = new WorkerChannel<SelectRequest, SelectResult>({
		worker: () => new SelectWorker(),
		handler: selectWork,
		onReply: (r) => {
			if (r.id !== this.#id) return;
			this.#running = false;
			// The aui file drops a query that doesn't compile, and a worker reads the text the page
			// read: an error other than a document too deep for the query is a bug.
			if ('error' in r.result && r.result.error.deeperThan === undefined)
				console.error('The select option failed:', r.result.error.message);
			this.result = {
				query: this.#last!.query,
				result: onPage(r.result, this.#value)
			};
		},
		// The worker failed while running: on the page from now on.
		onLost: () => {
			this.#channel.toPage();
			if (this.#last) this.#channel.send(this.#last);
		},
		// Deep $state proxies can't be posted; a snapshot is plain.
		plain: (r) => ({
			id: r.id,
			query: r.query,
			value: $state.snapshot(r.value)
		})
	});

	/** Runs `query` over `value`; a newer call stops one still running. */
	run(value: unknown, query: string | undefined, source?: DocSource) {
		if (!query) {
			this.stop();
			this.result = undefined;
			return;
		}
		if (this.#running) this.stop();
		const id = ++this.#id;
		const request: SelectRequest = source
			? {
					id,
					query,
					source
				}
			: {
					id,
					query,
					value
				};
		this.#last = request;
		this.#value = value;
		this.#running = true;
		try {
			this.#channel.send(request);
		} catch {
			// Not copyable even as a snapshot: the page has it as it is.
			this.#channel.toPage();
			this.#channel.send(request);
		}
	}

	stop() {
		this.#channel.restart();
		this.#running = false;
	}
}
