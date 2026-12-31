// Follows columns and markdown blocks renamed in data that isn't saved yet: a page shows their options under the new
// name, and the aui file is written once the data is. The chat and VS Code both wait so.
import { cellReading, parseAui, samePath } from './aui';
import { editAui, readLoosely, type AuiEdit } from './aui-edit';
import { followRename, type Renamed } from './aui-rename';
import { queried } from './as-shown';
import { columnRenamed } from './column-renamed';
import { isPlainObject, valueAt } from './guards';
import { MarkdownDoc } from './markdown';
import { blockNamed } from './markdown/markdown-options';
import { parseResponse } from './wire';

/** Holds a rename for the aui file to follow; with `keepOld`, the data has the old name too, whose key stays. */
export type Waiting = Renamed & { keepOld?: boolean };

/** Holds a rename an aui file had something for; `kept` where the old key stays in it beside the new one. */
export type Made = Renamed & { kept: boolean };

/** Makes the renames in an aui file's text, where there is one, and lists those it had something for. */
export function followed<T extends string | undefined>(
	text: T,
	renames: readonly Waiting[]
): { text: T | string; renames: Made[] } {
	if (text === undefined) return { text, renames: [] };
	let now: string = text;
	const made: Made[] = [];
	for (const r of renames) {
		const { text: after, kept } = followRename(now, r);
		if (after === now) continue;
		made.push({ ...r, kept: kept || !!r.keepOld });
		now = r.keepOld ? withKeysOf(now, after) : after;
	}
	return { text: now, renames: made };
}

/** Gives the aui text `now` with the keys of `before` it lacks, each with its options. */
function withKeysOf(before: string, now: string): string {
	const [was, is] = [readLoosely(before), readLoosely(now)];
	if (!isPlainObject(was) || !isPlainObject(is)) return now;
	const edits = Object.entries(was).flatMap(([pattern, options]) =>
		Object.hasOwn(is, pattern) || !isPlainObject(options)
			? []
			: Object.entries(options).map(
					([option, value]) => ({ pattern, option, value }) as AuiEdit
				)
	);
	return editAui(now, edits);
}

/** Holds the names one column or block has had, the last given last, and the one its aui file knows it by. */
interface Named {
	of: Renamed;
	names: string[];
	inAui: string;
}

/**
 * Remembers the names columns and blocks were given while a file is open, and has its text say which of them each
 * goes by: undone, reverted or renamed again, the text has the name, whatever gave it.
 */
export class NamesGiven {
	readonly #all: Named[] = [];

	/**
	 * Lists the renames the data file's `text` has and its aui file, which reads `auiText`, doesn't. None for a text
	 * that doesn't read, as one half typed: it has no columns to go by.
	 */
	waitingIn(
		text: string,
		name: string,
		auiText: string | undefined
	): Waiting[] {
		const value = this.#read(text, name, auiText);
		return value === undefined ? [] : this.#waiting(value);
	}

	/** Takes note that the aui file, which reads `auiText`, has the names the data file's `text` has. */
	savedIn(text: string, name: string, auiText: string | undefined) {
		const value = this.#read(text, name, auiText);
		if (value === undefined) return;
		for (const n of this.#all)
			n.inAui =
				n.names.findLast((given) => hasName(value, n.of, given)) ?? n.inAui;
	}

	/** Reads the data as its aui file says its cells read; not at all where nothing was renamed. */
	#read(text: string, name: string, auiText: string | undefined): unknown {
		if (!this.#all.length) return undefined;
		try {
			const reading = cellReading(parseAui(auiText ?? '').auiOptions);
			return parseResponse(text, name, reading).value;
		} catch {
			return undefined;
		}
	}

	/** Takes note of a rename the page made. */
	add(r: Renamed) {
		const same = ({ of, names }: Named) =>
			names.includes(r.from)
			&& (r.kind === 'column'
				? of.kind === 'column' && samePath(of.table, r.table)
				: of.kind === 'block');
		const named = this.#all.find(same);
		if (!named) this.#all.push({ of: r, names: [r.from, r.to], inAui: r.from });
		else if (!named.names.includes(r.to)) named.names.push(r.to);
	}

	#waiting(value: unknown): Waiting[] {
		return this.#all.flatMap(({ of, names, inAui }) => {
			const to = names.findLast((n) => hasName(value, of, n));
			if (to === undefined || to === inAui) return [];
			const keepOld = hasName(value, of, inAui);
			const r: Renamed =
				of.kind === 'column'
					? columnRenamed(value, of.table, inAui, to)
					: { ...of, from: inAui, to };
			return [{ ...r, ...(keepOld && { keepOld }) }];
		});
	}
}

/** Tells whether the table or the markdown file `of` is about has a column or block called `name` in `value`. */
function hasName(value: unknown, of: Renamed, name: string): boolean {
	if (of.kind === 'block')
		return (
			value instanceof MarkdownDoc && blockNamed(value, name) !== undefined
		);
	const rows = valueAt(queried(value), of.table);
	return (
		Array.isArray(rows)
		&& rows.some((row) => isPlainObject(row) && Object.hasOwn(row, name))
	);
}
