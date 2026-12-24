// Runs the select option's query in a worker (select.worker.ts): a hostile filter regex there
// can't freeze the page, and a newer query or document stops it. Inline, so every host's
// single-file bundle carries it. A host whose CSP refuses workers from blob: URLs (a Chromium
// extension's pages) runs it on the page.
import {
	masked,
	matchesAsRead,
	queried
} from '@arbitrary-ui/core/infer/as-shown';
import type { AuiOptions, Path } from '@arbitrary-ui/core/infer/aui';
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
 * Runs `query` over `value` as masked (selectMatches) once, in a worker as QuerySelect does, for what needs
 * its matches outside a page (an export). The worker ends with the answer.
 */
export function selectOnce(
	value: unknown,
	query: string,
	auiOptions: AuiOptions
): Promise<QueryResult> {
	return new Promise((resolve) => {
		const channel: WorkerChannel<SelectRequest, SelectResult> =
			new WorkerChannel<SelectRequest, SelectResult>({
				worker: () => new SelectWorker(),
				handler: selectWork,
				onReply: (r) => {
					channel.destroy();
					// The page's own values, not the clone the worker posts back, which loses what the page
					// keeps beside them (a long decimal's written digits).
					resolve(matchesAsRead(r.result, value));
				},
				onLost: () => {
					channel.toPage();
					channel.send(request);
				}
			});
		const request: SelectRequest = {
			id: 1,
			query,
			value: queried(masked(value, auiOptions))
		};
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
				result: matchesAsRead(r.result, this.#value)
			};
		},
		// The worker failed while running: on the page from now on.
		onLost: () => {
			this.#channel.toPage();
			if (this.#last) this.#channel.send(this.#last);
		},
		// Deep $state proxies can't be posted; a snapshot is plain.
		// The message whole, never field by field: one left out would reach the worker as undefined.
		plain: (r) => $state.snapshot(r)
	});

	/**
	 * Runs `query` over `value` as masked (selectMatches), `path` as in masked; a newer call stops one
	 * still running. `source` is `value` as text, sent in its place where no mask changes it.
	 */
	run(
		value: unknown,
		query: string | undefined,
		auiOptions: AuiOptions,
		path: Path,
		source?: DocSource
	) {
		if (!query) {
			this.stop();
			this.result = undefined;
			return;
		}
		if (this.#running) this.stop();
		const id = ++this.#id;
		const over = masked(value, auiOptions, path);
		const request: SelectRequest =
			source && over === value
				? { id, query, source }
				: { id, query, value: queried(over) };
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
