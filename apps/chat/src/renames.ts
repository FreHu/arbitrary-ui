// Follows columns and markdown blocks renamed in the data through the text of its aui file: the page to show their
// options under the new name, the server to write them.
import {
	renamedInAui,
	type Renamed
} from '@arbitrary-ui/core/infer/aui-rename';

/** Tells whether `b` takes `a` back. */
const undoes = (a: Renamed, b: Renamed) =>
	a.from === b.to
	&& a.to === b.from
	&& (a.kind === 'column'
		? b.kind === 'column' && String(a.table) === String(b.table)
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

/** Makes the renames in an aui file's text, where there is one, and lists those it had something for. */
export function followed<T extends string | undefined>(
	text: T,
	renames: readonly Renamed[]
): { text: T | string; renames: Renamed[] } {
	if (text === undefined) return { text, renames: [] };
	let now: string = text;
	const made = renames.filter((r) => {
		const before = now;
		now = renamedInAui(before, r);
		return now !== before;
	});
	return { text: now, renames: made };
}
