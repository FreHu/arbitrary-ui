// Says what typing a bracket or a quote writes in a formula, as an editor does: the closing one with
// the opening one, a step over one already there, a selection wrapped; and Backspace in an empty pair.
import { colorTokens, type TextFix } from './syntax';

/** Gives the closing character of each pair completed as it is opened. */
const CLOSER: Record<string, string> = {
	'(': ')',
	'[': ']',
	"'": "'",
	'"': '"',
	'`': '`'
};

/** Tells whether `at` is inside a text in quotes, where a quote typed is text, not a new pair. */
const inText = (text: string, at: number) =>
	colorTokens(text).some(
		(p) =>
			p.color === 'text'
			&& p.start < at
			&& (at < p.end
				|| p.end - p.start < 2
				|| text[p.end - 1] !== text[p.start])
	);

/** Holds what a key writes in place of what was typed, and where it leaves the cursor. */
export interface PairEdit {
	change: TextFix;
	caret: number;
	/** Tells that a new pair opened, so what fits inside it can be offered. */
	opened?: true;
}

/**
 * Says what typing `key` writes with `start`–`end` selected, or undefined where the key is typed as
 * any other.
 */
export function pairTyped(
	text: string,
	start: number,
	end: number,
	key: string
): PairEdit | undefined {
	const next = text[end] ?? '';
	const closes = Object.values(CLOSER).includes(key);
	if (closes && start === end && next === key)
		return { change: { start, end, insert: '' }, caret: start + 1 };
	const close = CLOSER[key];
	if (!close) return undefined;
	const quote = close === key;
	if (quote && inText(text, start)) return undefined;
	if (start !== end)
		return {
			change: { start, end, insert: key + text.slice(start, end) + close },
			caret: end + 1
		};
	if (next && !/[\s)\],]/.test(next)) return undefined;
	if (quote && /[\p{L}\p{N}_]/u.test(text[start - 1] ?? '')) return undefined;
	return {
		change: { start, end, insert: key + close },
		caret: start + 1,
		opened: true
	};
}

/** Says what Backspace takes where the cursor is between the halves of an empty pair: both of them. */
export function pairErased(
	text: string,
	start: number,
	end: number
): PairEdit | undefined {
	if (start !== end || !start || CLOSER[text[start - 1]] !== text[start])
		return undefined;
	return {
		change: { start: start - 1, end: start + 1, insert: '' },
		caret: start - 1
	};
}
