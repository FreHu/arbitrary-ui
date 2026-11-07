// Masking a document's values as its `mask` hints say, in the value itself rather than in how
// it's drawn: what's masked is then masked everywhere downstream, in search, copies, charts and
// exported pages, which carry the document as JSON.
import { isPlainObject } from './guards';
import { parsePattern, resolveHint, type Hints, type Path } from './hints';

/**
 * What a redacted value becomes: always the same length, so the mask says nothing of the
 * value's own (a 4-digit PIN and a 40-character key look alike).
 */
export const REDACTED = '••••••••';

/**
 * `value` with every value a `mask` hint covers replaced, a list or object whole; an empty value
 * (null, missing, '') stays empty, as it hides nothing. A new value where anything is masked;
 * `value` itself, untouched, where nothing is.
 */
export function maskValue(value: unknown, hints: Hints | undefined): unknown {
	if (!hints) return value;
	const names = new Set<string>();
	let byPath = false;
	for (const [pattern, hint] of Object.entries(hints)) {
		if (!hint.mask) continue;
		const segments = parsePattern(pattern);
		if (segments?.length === 1 && segments[0] !== '$') names.add(segments[0]);
		else byPath = true;
	}
	if (!names.size && !byPath) return value;

	const masked = (path: Path) => {
		const last = path[path.length - 1];
		if (!byPath && !(typeof last === 'string' && names.has(last))) return false;
		return !!resolveHint(hints, path)?.mask;
	};
	const walk = (
		v: unknown,
		path: (string | number)[],
		depth: number
	): unknown => {
		if (depth > 500) return v;
		if (Array.isArray(v)) {
			let changed = false;
			const out = v.map((x, i) => {
				const y = visit(x, [...path, i], depth);
				if (y !== x) changed = true;
				return y;
			});
			return changed ? out : v;
		}
		if (!isPlainObject(v)) return v;
		let changed = false;
		const out: Record<string, unknown> = {};
		for (const [k, x] of Object.entries(v)) {
			const y = visit(x, [...path, k], depth);
			if (y !== x) changed = true;
			out[k] = y;
		}
		return changed ? out : v;
	};
	const visit = (
		v: unknown,
		path: (string | number)[],
		depth: number
	): unknown => {
		if (path.length && masked(path))
			return v === null || v === undefined || v === '' ? v : REDACTED;
		return walk(v, path, depth + 1);
	};
	return walk(value, [], 0);
}
