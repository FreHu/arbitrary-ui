// Indexes the schema errors a check found for the views: by the path of the value each is at,
// and missing required fields by their object's. The forms values under a `oneOf` take, by path.
import { stringify } from '@arbitrary-ui/core/infer/json';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import type { SchemaError } from '@arbitrary-ui/core/infer/schema/validate';
import type {
	Branch,
	Variants
} from '@arbitrary-ui/core/infer/schema/variants';

/** Turns a path into the key the errors are found by: segments as text, so a list index matches either way. */
export const pathKey = (path: Path) => stringify(path.map(String));

export interface SchemaErrors {
	/** Holds the errors at each failing value, by pathKey. */
	at: ReadonlyMap<string, SchemaError[]>;
	/**
	 * Holds the required fields each object leaves out, by the object's pathKey: they have no element
	 * of their own, so the object's title, or its table's header, carries them.
	 */
	missing: ReadonlyMap<string, { parent: Path; keys: string[] }>;
	/** Counts every error, past the ones kept. */
	total: number;
}

/** Describes a value under a `oneOf`: the branches the schema offers there, and which it matches. */
export interface VariantAt {
	branches: Branch[];
	matched: number[];
}

/** Holds the values under a `oneOf`, by pathKey. */
export type SchemaVariants = ReadonlyMap<string, VariantAt>;

export function indexVariants({ choices, matches }: Variants): SchemaVariants {
	return new Map(
		matches.map((m) => [
			pathKey(m.path),
			{ branches: choices[m.choice].branches, matched: m.matched }
		])
	);
}

/** Indexes the errors by the path of the value they're at, and missing fields by their object's. */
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
	return {
		at,
		missing,
		total
	};
}

/**
 * Moves an embedded file's errors under the place it shows at in the document (`under`), and lays
 * them beside the document's own: a file checked on its own is found by the document's paths.
 */
export function errorsUnder(
	own: SchemaErrors,
	under: Path,
	document?: SchemaErrors
): SchemaErrors {
	const at = new Map(document?.at);
	for (const errs of own.at.values())
		for (const err of errs) {
			const moved = { ...err, path: [...under, ...err.path] };
			const k = pathKey(moved.path);
			at.set(k, [...(at.get(k) ?? []), moved]);
		}
	const missing = new Map(document?.missing);
	for (const m of own.missing.values()) {
		const parent = [...under, ...m.parent];
		missing.set(pathKey(parent), { parent, keys: m.keys });
	}
	return { at, missing, total: own.total + (document?.total ?? 0) };
}

/** Moves an embedded file's `oneOf` forms under its place in the document, beside the document's own. */
export function variantsUnder(
	own: SchemaVariants,
	under: Path,
	document?: SchemaVariants
): SchemaVariants {
	const out = new Map(document);
	for (const [k, v] of own)
		out.set(pathKey([...under, ...(JSON.parse(k) as string[])]), v);
	return out;
}
