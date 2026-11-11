// Masking a document's values as its `mask` hints say, in the value itself rather than in how
// it's drawn: what's masked is then masked everywhere downstream, in search, copies, charts and
// exported pages, which carry the document as JSON.
import { isPlainObject } from './guards';
import {
	parsePattern,
	resolveHint,
	type Hints,
	type Mask,
	type Path
} from './hints';

/**
 * What a redacted value becomes: always the same length, so the mask says nothing of the
 * value's own (a 4-digit PIN and a 40-character key look alike).
 */
export const REDACTED = '••••••••';

const ALNUM = /[\p{L}\p{N}]/u;

/** A quarter of the letters and digits, at most 4: a card or IBAN shows 4, a short code next to none. */
const shown = (n: number) => Math.min(4, Math.floor(n / 4));

/**
 * `•••• •••• •••• 4242`: the last letters and digits kept (see shown), the rest bulleted, the
 * separators where they were, so the value is still recognisable by its end and its layout.
 */
function keepEnd(s: string): string {
	const chars = [...s];
	let keep = shown(chars.filter((c) => ALNUM.test(c)).length);
	for (let i = chars.length - 1; i >= 0; i--)
		if (ALNUM.test(chars[i])) {
			if (keep > 0) keep--;
			else chars[i] = '•';
		}
	return chars.join('');
}

/** A secret's kind, as services write it before the secret: `sk_live_`, `ghp_`, `xoxb-`. */
const SECRET_KIND = /^(?:[A-Za-z]{1,12}[_-])+/;

/**
 * `sk_live_51Hx…`: the kind of secret and its first few characters (see shown), then a fixed
 * ending, so which key it is shows and how long it is doesn't. Without a kind, just the first few.
 */
function keepPrefix(s: string): string {
	const kind = SECRET_KIND.exec(s)?.[0] ?? '';
	const body = [...s.slice(kind.length)];
	return `${kind}${body.slice(0, shown(body.length)).join('')}…`;
}

/** `j•••@example.com`: the first letter and the domain; anything else that isn't an email, redacted. */
function keepEmail(s: string): string {
	const at = s.lastIndexOf('@');
	if (at < 1 || at === s.length - 1) return REDACTED;
	return `${[...s][0]}•••${s.slice(at)}`;
}

/** One value as its mask says; not called on an empty one. */
function maskOne(v: unknown, mask: Mask): string {
	const s =
		typeof v === 'string' || typeof v === 'number' || typeof v === 'bigint'
			? String(v)
			: undefined;
	// A list or object, a boolean: there's no end or prefix to keep of it.
	if (s === undefined || mask === 'redact') return REDACTED;
	if (mask === 'ends') return keepEnd(s);
	if (mask === 'prefix') return keepPrefix(s);
	return keepEmail(s);
}

/**
 * `value` with every value a `mask` hint covers replaced, a list or object whole; an empty value
 * (null, missing, '') stays empty, as it hides nothing. A new value where anything is masked;
 * `value` itself, untouched, where nothing is. `path`: where `value` sits in the document the
 * hints name, when it is a part selected from one.
 */
export function maskValue(
	value: unknown,
	hints: Hints | undefined,
	path: Path = []
): unknown {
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

	const maskAt = (path: Path): Mask | undefined => {
		const last = path[path.length - 1];
		if (!byPath && !(typeof last === 'string' && names.has(last)))
			return undefined;
		return resolveHint(hints, path)?.mask;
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
		const mask = path.length ? maskAt(path) : undefined;
		if (mask)
			return v === null || v === undefined || v === '' ? v : maskOne(v, mask);
		return walk(v, path, depth + 1);
	};
	return visit(value, [...path], 0);
}
