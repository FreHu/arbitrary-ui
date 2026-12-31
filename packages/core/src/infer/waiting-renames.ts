// Follows columns and markdown blocks renamed in data that isn't saved yet: a page shows their options under the new
// name, and the aui file is written once the data is. The chat and VS Code both wait so.
import { readLoosely } from './aui-edit';
import { addOptions, followRename, type Renamed } from './aui-rename';
import { isPlainObject } from './guards';

/** Holds the line of the data a rename changed, a table's heading or a block's fence, as it was and as it became. */
export interface RenamedLine {
	was: string;
	now: string;
}

const linesOf = (text: string) => text.split(/\r\n|\r|\n/);

/** Gives the line that a change starting at `at` made of another. */
export function renamedLine(
	before: string,
	after: string,
	at: number
): RenamedLine {
	const n = linesOf(before.slice(0, at)).length - 1;
	return { was: linesOf(before)[n], now: linesOf(after)[n] };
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
	if (every) now = passed.reduceRight(withOptionsOf, now);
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

/** Gives the lines as they were before a rename changed `line`. */
const taken = (lines: readonly string[], { was, now }: RenamedLine) => {
	const at = lines.indexOf(now);
	return lines.map((l, i) => (i === at ? was : l));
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

	/** Takes note of a rename the page made by changing `line`, which gave the file `text`. */
	add(r: Renamed, line: RenamedLine, text: string) {
		const lines = linesOf(text);
		const has = this.#had(taken(lines, line));
		// Undone before this one: the steps go back first, so that each still follows from the last.
		for (const s of this.#steps.slice(has ?? this.#steps.length).toReversed())
			this.#steps.push(back(s));
		this.#steps.push({ r, line });
		this.#lines = lines;
	}

	/** Gives what the aui file has to follow to go by the data's `text`: under every name where the text can't tell. */
	waiting(text: string): ToFollow {
		const has = this.#steps.length ? this.#had(linesOf(text)) : 0;
		const all = this.#steps.slice(this.#inAui).map((s) => s.r);
		if (has === undefined) return { renames: all, every: true };
		if (has >= this.#inAui) return { renames: all.slice(0, has - this.#inAui) };
		const undone = this.#steps.slice(has, this.#inAui).toReversed();
		return { renames: undone.map((s) => back(s).r) };
	}

	/** Takes note that the aui file goes by the data's `text` now. */
	saved(text: string) {
		this.#inAui = this.#had(linesOf(text)) ?? this.#steps.length;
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
		let then: readonly string[] = this.#lines;
		for (let has = this.#steps.length; has >= 0; has--) {
			if (told(then) === here) fits.push(has);
			if (has) then = taken(then, this.#steps[has - 1].line);
		}
		const far = (n: number) => Math.abs(n - this.#inAui);
		return fits.sort((a, b) => far(a) - far(b))[0];
	}
}
