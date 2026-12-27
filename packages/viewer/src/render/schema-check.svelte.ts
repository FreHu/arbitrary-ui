// Finds where the shown document breaks its JSON Schema, in a worker (validate.worker.ts) so the
// page renders without waiting. Inline, so every host's single-file bundle carries it; a host
// whose CSP refuses workers from blob: URLs gets `unchecked`, not a clean result.
import {
	indexErrors,
	indexVariants,
	type SchemaErrors,
	type SchemaVariants
} from './schema-index';
import { textsAsWritten } from '@arbitrary-ui/core/infer/texts-as-written';
import CheckWorker from './validate.worker?worker&inline';
import type { DocSource } from './doc-source';
import type { CheckRequest, CheckResult } from './validate.worker';
import { checkHandler } from './validate-work';
import { WorkerChannel } from './worker-channel';
import type { SchemaChecked } from '@arbitrary-ui/core/infer/schema/schema-file';

/**
 * Counts, once, the values of `value` that break `schema`, in a worker as SchemaCheck does: for what needs the
 * number about this very value, where a page's check may still be at an older one (an export).
 */
export function checkOnce(
	value: unknown,
	schema: string,
	files: Record<string, string> = {}
): Promise<SchemaChecked> {
	return new Promise((resolve) => {
		const done = (checked: SchemaChecked) => {
			channel.destroy();
			resolve(checked);
		};
		const channel = new WorkerChannel<CheckRequest, CheckResult>({
			worker: () => new CheckWorker(),
			handler: checkHandler,
			onReply: (r) => {
				if (r.kind !== 'errors') return;
				done(
					r.unchecked === undefined
						? { broken: r.values }
						: { unchecked: r.unchecked }
				);
			},
			onLost: () => done({}),
			plain: (r) => $state.snapshot(r)
		});
		try {
			channel.send({ id: 1, value, schema, files: $state.snapshot(files) });
		} catch (e) {
			console.error(
				'Arbitrary UI: the document could not be checked against its schema',
				e
			);
			done({});
		}
	});
}

export class SchemaCheck {
	/** Holds the last finished check, kept while the next runs, so flags don't blink as text is typed. */
	result = $state.raw<SchemaErrors>();
	/** Holds the forms its values under a `oneOf` take, from the same check; kept the same way. */
	variants = $state.raw<SchemaVariants>();
	/**
	 * Says why the last check said nothing about the data: the schema or the library's reason, or
	 * `lost` where the check couldn't run (no worker in this host, or it died).
	 */
	unchecked = $state.raw<{ reason: string } | 'lost'>();
	#id = 0;
	#running = false;
	#channel = new WorkerChannel<CheckRequest, CheckResult>({
		worker: () => new CheckWorker(),
		// A page that refuses blob: workers checks here instead: half a second for 100k rows, and
		// only where the worker couldn't start at all.
		handler: checkHandler,
		onReply: (r) => {
			if (r.id !== this.#id) return;
			if (r.kind === 'errors') {
				this.result = indexErrors(r.errors, r.total);
				this.unchecked =
					r.unchecked === undefined ? undefined : { reason: r.unchecked };
			} else {
				this.#running = false;
				this.variants = indexVariants(r);
			}
		},
		onLost: () => {
			this.stop();
			this.#clear();
			this.unchecked = 'lost';
		},
		// A host holding the document in deep $state hands over proxies, which a worker can't
		// receive: a snapshot is plain. Only then, as it copies the whole document here.
		// The message whole, never field by field: one left out would reach the worker as undefined.
		plain: (r) => $state.snapshot(r)
	});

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
			this.#clear();
			return;
		}
		value = textsAsWritten(value);
		// A check of an older value is wasted work: start over rather than queue behind it.
		if (this.#running) this.stop();
		const id = ++this.#id;
		// Copied here, being small: left as proxies, they would have the whole document copied with them.
		const plainFiles = $state.snapshot(files);
		try {
			this.#running = true;
			this.#channel.send(
				source
					? {
							id,
							source,
							schema,
							files: plainFiles
						}
					: {
							id,
							value,
							schema,
							files: plainFiles
						}
			);
		} catch (e) {
			// Still not copyable (a class instance): unchecked, and said so.
			console.error(
				'Arbitrary UI: the document could not be checked against its schema',
				e
			);
			this.#running = false;
			this.#clear();
			this.unchecked = 'lost';
		}
	}

	#clear() {
		this.result = undefined;
		this.unchecked = undefined;
		this.variants = undefined;
	}

	stop() {
		this.#channel.restart();
		this.#running = false;
	}
}
