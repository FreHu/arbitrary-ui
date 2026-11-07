// Where the shown document breaks its JSON Schema, found in a worker (validate.worker.ts) so the
// page renders without waiting. Inline, so every host's single-file bundle carries it; a host
// whose CSP refuses workers from blob: URLs shows no errors rather than failing.
import { indexErrors, type SchemaErrors } from './schema-index';
import CheckWorker from './validate.worker?worker&inline';
import type { CheckRequest, CheckResult, DocSource } from './validate.worker';
export type { DocSource };

export class SchemaCheck {
	/** The last finished check; kept while the next runs, so flags don't blink as text is typed. */
	result = $state.raw<SchemaErrors>();
	#worker?: Worker;
	#id = 0;
	#running = false;

	/**
	 * Checks `value` against `schema`; a newer call drops a check still running. `source`: text
	 * that parses to `value`, which the worker is handed instead (see DocSource).
	 */
	run(
		value: unknown,
		schema: string | undefined,
		files: Record<string, string> = {},
		source?: DocSource
	) {
		if (!schema?.trim()) {
			this.stop();
			this.result = undefined;
			return;
		}
		// A check of an older value is wasted work: start over rather than queue behind it.
		if (this.#running) this.stop();
		const worker = this.#start();
		if (!worker) return;
		const id = ++this.#id;
		const post = (r: CheckRequest) => {
			worker.postMessage(r);
			this.#running = true;
		};
		try {
			post(
				source ? { id, source, schema, files } : { id, value, schema, files }
			);
		} catch {
			// A host holding the document in deep $state hands over proxies, which a worker can't
			// receive: a snapshot is plain. Only then, as it copies the whole document here.
			try {
				post({
					id,
					value: $state.snapshot(value),
					schema,
					files: $state.snapshot(files)
				});
			} catch (e) {
				// Still not copyable (a class instance): unchecked, and said so.
				console.error(
					'Arbitrary UI: the document could not be checked against its schema',
					e
				);
				this.result = undefined;
			}
		}
	}

	#start(): Worker | undefined {
		if (this.#worker) return this.#worker;
		try {
			const w = new CheckWorker();
			w.onmessage = (e: MessageEvent<CheckResult>) => {
				if (e.data.id !== this.#id) return;
				this.#running = false;
				this.result = indexErrors(e.data.errors, e.data.total);
			};
			w.onerror = () => {
				this.stop();
				this.result = undefined;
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
