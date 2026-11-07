// The schema errors a check found, indexed for the views: by the path of the value each is at,
// and missing required fields by their object's.
import type { Path } from '@arbitrary-ui/core/infer/hints';
import type { SchemaError } from '@arbitrary-ui/core/infer/validate';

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
