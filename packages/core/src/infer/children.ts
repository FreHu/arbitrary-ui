import { isPlainObject } from './guards';
import { setOwn } from './record';
import { keepWritten } from './values/written-digits';

/**
 * Returns an array or object with each child replaced by `f(child, key)`; the same one when no child
 * changed, so a walk that changes nothing copies nothing. Anything else as it is. A copy keeps the
 * digits its unchanged numbers were written with (`32.3800`), as the original had them.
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
		if (!changed) return v;
		keepWritten(v, out);
		return out;
	}
	if (!isPlainObject(v)) return v;
	const out: Record<string, unknown> = {};
	for (const [k, x] of Object.entries(v)) setOwn(out, k, each(x, k));
	if (!changed) return v;
	keepWritten(v, out);
	return out;
}
