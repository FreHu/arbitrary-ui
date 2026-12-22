// Masks one value as its `mask` option says. Apart from what finds the values to mask in a document (mask.ts),
// for the columns a table works out: they are in no document.
import type { Mask } from '../aui';

/**
 * Holds what a redacted value becomes: always the same length, so the mask says nothing of the
 * value's own (a 4-digit PIN and a 40-character key look alike).
 */
export const REDACTED = '••••••••';

const ALNUM = /[\p{L}\p{N}]/u;

/** Gives a quarter of the letters and digits, at most 4: a card or IBAN shows 4, a short code next to none. */
const shown = (n: number) => Math.min(4, Math.floor(n / 4));

/**
 * Turns a value into `•••• •••• •••• 4242`: the last letters and digits kept (see shown), the rest bulleted, the
 * separators where they were, so the value is still recognizable by its end and its layout. Bullets count
 * as characters, so masking the result again changes nothing (an export masks what the app masked).
 */
function keepEnd(s: string): string {
	const chars = [...s];
	let keep = shown(chars.filter((c) => c === '•' || ALNUM.test(c)).length);
	for (let i = chars.length - 1; i >= 0; i--)
		if (ALNUM.test(chars[i])) {
			if (keep > 0) keep--;
			else chars[i] = '•';
		}
	return chars.join('');
}

/** Matches a secret's kind, as services write it before the secret: `sk_live_`, `ghp_`, `xoxb-`. */
const SECRET_KIND = /^(?:[A-Za-z]{1,12}[_-])+/;

/**
 * Turns a secret into `sk_live_51Hx…`: the kind of secret and its first few characters (see shown), then a fixed
 * ending, so which key it is shows and how long it is doesn't. Without a kind, just the first few. A value
 * already ending so is one masked before, and stays as it is.
 */
function keepPrefix(s: string): string {
	if (s.endsWith('…')) return s;
	const kind = SECRET_KIND.exec(s)?.[0] ?? '';
	const body = [...s.slice(kind.length)];
	return `${kind}${body.slice(0, shown(body.length)).join('')}…`;
}

/** Turns an email into `j•••@example.com`: the first letter and the domain; anything else that isn't an email is redacted. */
function keepEmail(s: string): string {
	const at = s.lastIndexOf('@');
	if (at < 1 || at === s.length - 1) return REDACTED;
	return `${[...s][0]}•••${s.slice(at)}`;
}

/** Tells whether a value is empty: a mask hides nothing of it. */
export const isEmpty = (v: unknown) =>
	v === null || v === undefined || v === '';

/** Matches a mask with the number that tells it from another value's that looks the same (Scope). */
const NUMBERED = /^(.*[•…].*) \((\d+)\)$/su;

/** Masks one value as its mask says; not for an empty one, which hides nothing. */
export function maskOne(v: unknown, mask: Mask): string {
	// Hidden whole before: nothing of it is left to keep.
	if (v === REDACTED) return REDACTED;
	// Masked before, with its number: it keeps both, as an exported page masks what the app masked.
	const before = typeof v === 'string' ? NUMBERED.exec(v)?.[1] : undefined;
	if (before !== undefined && maskAnew(before, mask) === before)
		return v as string;
	return maskAnew(v, mask);
}

function maskAnew(v: unknown, mask: Mask): string {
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
