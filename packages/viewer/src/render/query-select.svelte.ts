// The select hint's query, run in a worker (select.worker.ts): a hostile filter regex there
// can't freeze the page, and a newer query or document stops it. Inline, so every host's
// single-file bundle carries it. A host whose CSP refuses workers from blob: URLs (a Chromium
// extension's pages) runs it on the page.
import { runQuery, type QueryResult } from '@arbitrary-ui/core/infer/jsonpath';
import type { DocSource } from './doc-source';
import SelectWorker from './select.worker?worker&inline';
import type { SelectRequest, SelectResult } from './select.worker';

export class QuerySelect {
	/** The last finished query and what it found; kept while the next runs on a newer document. */
	result = $state.raw<{ query: string; result: QueryResult }>();
	#worker?: Worker;
	#id = 0;
	#query = '';
	#value: unknown;
	#running = false;
	#noWorker = false;

	/** Runs `query` over `value`; a newer call stops one still running. */
	run(value: unknown, query: string | undefined, source?: DocSource) {
		if (!query) {
			this.stop();
			this.result = undefined;
			return;
		}
		if (this.#running) this.stop();
		const id = ++this.#id;
		this.#query = query;
		this.#value = value;
		const worker = this.#start();
		if (!worker) {
			this.result = { query, result: runQuery(value, query) };
			return;
		}
		const post = (r: SelectRequest) => {
			worker.postMessage(r);
			this.#running = true;
		};
		try {
			post(
				source
					? {
							id,
							query,
							source
						}
					: {
							id,
							query,
							value
						}
			);
		} catch {
			// Deep $state proxies can't be posted; a snapshot is plain.
			try {
				post({
					id,
					query,
					value: $state.snapshot(value)
				});
			} catch {
				this.result = { query, result: runQuery(value, query) };
			}
		}
	}

	#start(): Worker | undefined {
		if (this.#worker || this.#noWorker) return this.#worker;
		try {
			const w = new SelectWorker();
			w.onmessage = (e: MessageEvent<SelectResult>) => {
				if (e.data.id !== this.#id) return;
				this.#running = false;
				this.result = { query: this.#query, result: e.data.result };
			};
			// The worker didn't load: run on the page from now on.
			w.onerror = () => {
				this.stop();
				this.#noWorker = true;
				this.result = {
					query: this.#query,
					result: runQuery(this.#value, this.#query)
				};
			};
			this.#worker = w;
			return w;
		} catch {
			return undefined;
		}
	}

	stop() {
		this.#worker?.terminate();
		this.#worker = undefined;
		this.#running = false;
	}
}
