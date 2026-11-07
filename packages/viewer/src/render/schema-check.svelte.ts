// Where the shown document breaks its JSON Schema, found in a worker (validate.worker.ts) so the
// page renders without waiting. Inline, so every host's single-file bundle carries it; a host
// whose CSP refuses workers from blob: URLs shows no errors rather than failing.
import type { Path } from '@arbitrary-ui/core/infer/hints';
import type { SchemaError } from '@arbitrary-ui/core/infer/validate';
import CheckWorker from './validate.worker?worker&inline';
import type { CheckRequest, CheckResult } from './validate.worker';

/** A path as the errors are found by: segments as text, so a list index matches either way. */
export const pathKey = (path: Path) => JSON.stringify(path.map(String));

export interface SchemaErrors {
	/** The errors at each failing value, by pathKey. */
	at: ReadonlyMap<string, SchemaError[]>;
	/**
	 * The required fields each object leaves out, by the object's pathKey: they have no element
	 * of their own, so the object's title, or its table's header, carries them.
	 */
	missing: ReadonlyMap<string, { parent: Path; keys: string[] }>;
	/** Every error, past the ones kept. */
	total: number;
}

/** The errors by the path of the value they're at, and missing fields by their object's. */
export function indexErrors(
	errors: SchemaError[],
	total: number
): SchemaErrors {
	const at = new Map<string, SchemaError[]>();
	const missing = new Map<string, { parent: Path; keys: string[] }>();
	for (const err of errors) {
		const k = pathKey(err.path);
		const list = at.get(k);
		if (list) list.push(err);
		else at.set(k, [err]);
		if (err.keyword === 'required' && err.path.length) {
			const parent = err.path.slice(0, -1);
			const pk = pathKey(parent);
			const entry = missing.get(pk) ?? { parent, keys: [] };
			entry.keys.push(String(err.path.at(-1)));
			missing.set(pk, entry);
		}
	}
	return { at, missing, total };
}

export class SchemaCheck {
	/** The last finished check; kept while the next runs, so flags don't blink as text is typed. */
	result = $state.raw<SchemaErrors>();
	#worker?: Worker;
	#id = 0;
	#running = false;

	/** Checks `value` against `schema`; a newer call drops a check still running. */
	run(
		value: unknown,
		schema: string | undefined,
		files: Record<string, string> = {}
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
		try {
			worker.postMessage({ id, value, schema, files } satisfies CheckRequest);
			this.#running = true;
		} catch {
			// A value the browser can't copy to a worker (a class instance) isn't checked.
			this.result = undefined;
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
