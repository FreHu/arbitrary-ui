import { isPlainObject } from './guards';

/**
 * Returns an array or object with each child replaced by `f(child, key)`; the same one when no child
 * changed, so a walk that changes nothing copies nothing. Anything else as it is.
 */
export function mapChildren(
	v: unknown,
	f: (child: unknown, key: string | number) => unknown
): unknown {
	let changed = false;
	const each = (x: unknown, k: string | number) => {
		const y = f(x, k);
		if (y !== x) changed = true;
		return y;
	};
	if (Array.isArray(v)) {
		const out = v.map(each);
		return changed ? out : v;
	}
	if (!isPlainObject(v)) return v;
	const out: Record<string, unknown> = {};
	for (const [k, x] of Object.entries(v)) out[k] = each(x, k);
	return changed ? out : v;
}
