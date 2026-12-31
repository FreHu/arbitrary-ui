// Follows columns and markdown blocks renamed in the data through the text of its aui file: the page to show their
// options under the new name, the server to write them.
import {
	followRename,
	type Renamed
} from '@arbitrary-ui/core/infer/aui-rename';
import { samePath } from '@arbitrary-ui/core/infer/aui';

/** Tells whether `b` takes `a` back. */
const undoes = (a: Renamed, b: Renamed) =>
	a.from === b.to
	&& a.to === b.from
	&& (a.kind === 'column'
		? b.kind === 'column' && samePath(a.table, b.table)
		: b.kind === 'block');

/** Leaves out the renames that were taken back. */
export function netRenames(renames: readonly Renamed[]): Renamed[] {
	const net: Renamed[] = [];
	for (const r of renames) {
		const last = net.at(-1);
		if (last && undoes(last, r)) net.pop();
		else net.push(r);
	}
	return net;
}

/** Holds a rename an aui file had something for; `kept` where the old key stays in it beside the new one. */
export type Made = Renamed & { kept: boolean };

/** Makes the renames in an aui file's text, where there is one, and lists those it had something for. */
export function followed<T extends string | undefined>(
	text: T,
	renames: readonly Renamed[]
): { text: T | string; renames: Made[] } {
	if (text === undefined) return { text, renames: [] };
	let now: string = text;
	const made: Made[] = [];
	for (const r of renames) {
		const { text: after, kept } = followRename(now, r);
		if (after !== now) made.push({ ...r, kept });
		now = after;
	}
	return { text: now, renames: made };
}
