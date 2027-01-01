// Follows columns and markdown blocks renamed in data that isn't saved yet: a page shows their options under the new
// name, and the aui file is written once the data is. The chat and VS Code both wait so.
import { sameAui } from './aui';
import { readLoosely } from './aui-edit';
import { addOptions, followRename, type Renamed } from './aui-rename';
import { isPlainObject } from './guards';
import { LINE_BREAK } from './lines';

/** Holds the line of the data a rename changed, a table's heading or a block's fence, as it was and as it became. */
export interface RenamedLine {
	was: string;
	now: string;
}

/** Gives the line that a change starting at `at` made of another. */
export function renamedLine(
	before: string,
	after: string,
	at: number
): RenamedLine {
	const n = before.slice(0, at).split(LINE_BREAK).length - 1;
	return { was: before.split(LINE_BREAK)[n], now: after.split(LINE_BREAK)[n] };
}

/** Holds renames for an aui file to follow in turn; with `every`, its options stay under each name on the way too. */
export interface ToFollow {
	renames: readonly Renamed[];
	every?: boolean;
}

/** Holds a rename an aui file had something for; `kept` where the old key stays in it beside the new one. */
export type Made = Renamed & { kept: boolean };

/** Makes the renames in an aui file's text, where there is one, and lists those it had something for. */
export function followed<T extends string | undefined>(
	text: T,
	{ renames, every = false }: ToFollow
): { text: T | string; renames: Made[] } {
	if (text === undefined) return { text, renames: [] };
	let now: string = text;
	const made: Made[] = [];
	const passed: string[] = [];
	for (const r of renames) {
		const { text: after, kept } = followRename(now, r);
		if (after === now) continue;
		made.push({ ...r, kept: kept || every });
		passed.push(now);
		now = after;
	}
	if (every) {
		now = passed.reduceRight(withOptionsOf, now);
		// Under every name already: only the order would change.
		if (sameAui(now, text)) return { text, renames: [] };
	}
	return { text: now, renames: made };
}

/** Gives the aui text `now` with what the keys of `was` say and its own don't. */
function withOptionsOf(now: string, was: string): string {
	const all = readLoosely(now) as Record<string, unknown>;
	const had = readLoosely(was) as Record<string, object>;
	return addOptions(
		now,
		Object.entries(had).map(([pattern, options]) => ({
			pattern,
			options: isPlainObject(options) ? options : {},
			has: all[pattern]
		}))
	);
}

/** Tells whether `name` stands in `text` as a word of its own, however it is quoted there. */
function holds(text: string, name: string): boolean {
	const bare = (s: string) =>
		s.replaceAll(/["\\]/g, '').replaceAll(/\s+/g, ' ');
	const word = bare(name).replaceAll(/[$()*+.?[\\\]^{|}]/g, '\\$&');
	return new RegExp(`(?<![\\p{L}\\p{N}_])${word}(?![\\p{L}\\p{N}_])`, 'u').test(
		bare(text)
	);
}

/** Gives the lines as they were before a rename changed `line`; undefined where none reads as it left it. */
const taken = (lines: readonly string[], { was, now }: RenamedLine) => {
	const at = lines.indexOf(now);
	return at < 0 ? undefined : lines.map((l, i) => (i === at ? was : l));
};

/** Holds a rename as it was made: what was true of the document then (columnRenamed), and the line it changed. */
interface Step {
	r: Renamed;
	line: RenamedLine;
}

/** Gives the step that takes one back. Where either name may be another table's, its key stays. */
const back = ({ r, line }: Step): Step => ({
	line: { was: line.now, now: line.was },
	r: {
		...r,
		...(r.kind === 'column' && {
			others: r.others || r.taken,
			taken: r.others
		}),
		from: r.to,
		to: r.from
	}
});

/**
 * Remembers the renames made in a data file while it is open, in their order, and how many of them its aui file has.
 * The file's text is asked one thing: how many it has. The lines they changed tell, wherever those are by now, and
 * whatever made them so: a rename, an undo, a revert.
 */
export class RenamesMade {
	readonly #steps: Step[] = [];
	#inAui = 0;
	/** Holds the lines of the text the last rename left. */
	#lines: readonly string[] = [];

	/** Gives a copy that goes on by itself, for the same text held in another place. */
	copy(): RenamesMade {
		const copy = new RenamesMade();
		copy.#steps.push(...this.#steps);
		copy.#inAui = this.#inAui;
		copy.#lines = this.#lines;
		return copy;
	}

	/** Takes note of a rename the page made by changing `line`, which gave the file `text`. */
	add(r: Renamed, line: RenamedLine, text: string) {
		const lines = text.split(LINE_BREAK);
		const before = taken(lines, line) ?? lines;
		const has = this.#had(before);
		const undone =
			has === undefined
				? this.#undoneIn(before.join('\n'))
				: this.#steps.slice(has);
		// Undone before this one: the steps go back first, so that each still follows from the last.
		for (const s of undone.toReversed()) this.#steps.push(back(s));
		this.#steps.push({ r, line });
		this.#lines = lines;
	}

	/** Lists the steps undone by the names in `text`: their new name is nowhere in it, and the old one is, or was undone too. */
	#undoneIn(text: string): Step[] {
		const gone = new Set<string>();
		return this.#steps.filter(({ r }) => {
			const undone =
				!holds(text, r.to) && (gone.has(r.from) || holds(text, r.from));
			if (undone) gone.add(r.to);
			return undone;
		});
	}

	/** Gives what the aui file has to follow to go by the data's `text`: under each name the text has where it can't tell. */
	waiting(text: string): ToFollow {
		const has = this.#steps.length ? this.#had(text.split(LINE_BREAK)) : 0;
		/** Lists the renames from the aui file's step back to the one after `to`. */
		const undone = (to: number) =>
			this.#steps
				.slice(to, this.#inAui)
				.toReversed()
				.map((s) => back(s).r);
		const all = this.#steps.map((s) => s.r);
		if (has === undefined) {
			// A name that is nowhere in the text is no column's: only those it has count, what the aui file has undone too.
			const from = all.findIndex((r) => holds(text, r.from));
			const first = from < 0 ? this.#inAui : Math.min(from, this.#inAui);
			const last = all.findLastIndex((r) => holds(text, r.to)) + 1;
			const renames = [...undone(first), ...all.slice(first, last)];
			const every =
				first < this.#inAui || renames.some((r) => holds(text, r.from));
			return { renames, every };
		}
		return { renames: [...undone(has), ...all.slice(this.#inAui, has)] };
	}

	/** Takes note that the aui file goes by the data's `text` now. */
	saved(text: string) {
		const has = this.#had(text.split(LINE_BREAK));
		// Where the text can't tell and had nothing to follow, the aui file is as it was.
		if (has !== undefined) this.#inAui = has;
		else if (this.waiting(text).renames.length)
			this.#inAui = this.#steps.length;
	}

	/** Tells how many steps the text of `lines` has, the nearest to the aui file's; undefined where it fits none. */
	#had(lines: readonly string[]): number | undefined {
		const changed = new Set(
			this.#steps.flatMap(({ line }) => [line.was, line.now])
		);
		const told = (of: readonly string[]) =>
			of
				.filter((l) => changed.has(l))
				.sort()
				.join('\n');
		const here = told(lines);
		const fits: number[] = [];
		let then: readonly string[] | undefined = this.#lines;
		// Back to a heading changed otherwise since: what it was before that isn't known.
		for (let has = this.#steps.length; then; has--) {
			if (told(then) === here) fits.push(has);
			then = has ? taken(then, this.#steps[has - 1].line) : undefined;
		}
		const far = (n: number) => Math.abs(n - this.#inAui);
		return fits.sort((a, b) => far(a) - far(b))[0];
	}
}
