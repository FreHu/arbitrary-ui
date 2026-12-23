// Runs a list's keys over texts written with their cursor as `|`, or their selection as `«`…`»`.
import { expect, it } from 'vitest';
import type { ListKey } from './list-keys';
import type { Selected } from './list-text';

/** Reads a text with its cursor or selection marked. */
export function marked(s: string): Selected {
	const one = s.indexOf('|');
	if (one >= 0) return { text: s.replace('|', ''), anchor: one, head: one };
	const anchor = s.indexOf('«');
	const text = s.replace('«', '');
	return { text: text.replace('»', ''), anchor, head: text.indexOf('»') };
}
/** Writes a text with its cursor or selection marked. */
export function shown({ text, anchor, head }: Selected) {
	if (anchor === head) return `${text.slice(0, head)}|${text.slice(head)}`;
	return `${text.slice(0, anchor)}«${text.slice(anchor, head)}»${text.slice(head)}`;
}
/** Presses a key `times` over; undefined where it isn’t the list’s. */
export const press = (key: ListKey, s: string, times = 1) => {
	let now = marked(s);
	for (let i = 0; i < times; i++) {
		const next = key(now);
		if (!next) return undefined;
		now = next;
	}
	return shown(now);
};
/** Checks rows of what is pressed on and what it leaves; `undefined` where the key isn't the list's. */
export const table = (
	key: ListKey,
	rows: [string, string, string | undefined][]
) =>
	it.each(rows)('%s', (_, before, after) =>
		expect(press(key, before)).toBe(after)
	);
