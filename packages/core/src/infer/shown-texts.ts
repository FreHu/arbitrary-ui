// Writes the text each value of a document shows as, for the search to match beside the value as written
// (value-search.ts): a code by its name, a date and an amount as formatted. Apart from the search, which
// runs in a worker that carries no formatting: the page works the texts out a slice at a time and
// hands them over, in the order the search walks the document.
import type { FieldOptions, Path } from './aui';
import { isBranch, leafText } from './find';
import { isPlainObject } from './guards';
import { sampleSize } from './sample.svelte';
import { columnKey, type Row } from './shape';
import { clockReadingOf, percentScaleOf } from './table';
import { isTwoPartClock } from './values/durations';
import { formatValue, type FormatOptions } from './values';
import { fillTemplate } from './values/message-template';
import { isClefTemplate } from './formats/clef';
import { DocumentWalk } from './value-search';

/** Says how a document's values show: the reader's format, and the options at a path in the value searched. */
export interface ShownBy {
	format: FormatOptions;
	optionsAt: (path: Path) => FieldOptions | undefined;
}

/** Holds what values at one place in the document's shape share (`$[].status`): their options, and texts worked out before. */
interface ShownPlace {
	path: Path;
	/** Names the field the values are under, which their format goes by; a list's items go by the list's. */
	key: string | undefined;
	options: FieldOptions | undefined;
	/** Holds the options of the document it is in, or of the data a markdown file holds or embeds there. */
	root: FieldOptions | undefined;
	/** Marks a place whose values show as written, or not at all: a mask covers them, an option hides them. */
	asWritten: boolean;
	fields: Map<string | number, ShownPlace>;
	items?: ShownPlace;
	/** Remembers, per text as written, what it shows as: a status repeats on every row. */
	texts: Map<string, string | null>;
}

/** Holds a branch of the document as the walk passes it: its place, and the list its fields' column is in. */
interface ShownBranch {
	value: object;
	place: ShownPlace;
	list?: readonly unknown[];
}

/** Limits the texts remembered at a place: past it, its values hardly repeat. */
const REMEMBERED = 5000;
/** Limits the text worth formatting: longer is prose or a blob, shown as written. */
const LONGEST = 1000;
/** Limits how deep values are formatted: deeper, they match as written. A path per level would cost the square of the depth. */
const DEEPEST = 100;
/** Lists the kinds of text that show the same whatever object they sit in. */
const ALONE = new Set(['text', 'chip', 'plain', 'multiline']);

export class ShownTexts {
	readonly #by: ShownBy;
	readonly #walk: DocumentWalk;
	/** Holds, per walked entry, the branch it is; a value has none. */
	readonly #branches: (ShownBranch | undefined)[] = [];
	readonly #root: ShownPlace;
	/** Holds what a list's items settle for a field of theirs (percentScaleOf, clockReadingOf), once asked. */
	readonly #settled = new WeakMap<
		readonly unknown[],
		{ rows: Row[]; options: Map<ShownPlace, FieldOptions | undefined> }
	>();
	#out: (string | null)[] = [];

	constructor(root: unknown, by: ShownBy) {
		this.#by = by;
		this.#walk = new DocumentWalk(root);
		this.#root = this.#place([], undefined);
	}

	get done() {
		return this.#walk.done;
	}

	/**
	 * Works out the texts of the values met until `stop()` says so, in the order ValueList holds them:
	 * null for one that shows as written, or as no text at all.
	 */
	step(stop: () => boolean = () => false): (string | null)[] {
		this.#out = [];
		this.#walk.go(this.#visit, stop, 63);
		return this.#out;
	}

	#place(path: Path, key: string | undefined, up?: ShownPlace): ShownPlace {
		if (up && path.length > DEEPEST) return { ...up, asWritten: true };
		const options = this.#by.optionsAt(path);
		return {
			path,
			key,
			options,
			root: up ? up.root : options,
			asWritten: !!up?.asWritten || !!options?.mask || !!options?.hidden,
			fields: new Map(),
			texts: new Map()
		};
	}

	#visit = (
		at: number,
		value: unknown,
		parent: number,
		key: string | number
	) => {
		const up = parent === -1 ? undefined : this.#branches[parent];
		const place = up ? this.#below(up.place, key, parent) : this.#root;
		if (isBranch(value))
			this.#branches[at] = {
				value,
				place,
				list:
					up && Array.isArray(up.value) && isPlainObject(value)
						? up.value
						: undefined
			};
		else if (this.#walk.textOf(at, value, key) !== undefined)
			this.#out.push(
				place.asWritten
					? null
					: // The value itself, where the walk gives a number's digits as written.
						this.#text(
							up ? (up.value as Record<string | number, unknown>)[key] : value,
							place,
							up
						)
			);
	};

	/** Finds the place `key` below `up`: one for every item of a list, but one for each block of a markdown file. */
	#below(up: ShownPlace, key: string | number, parent: number): ShownPlace {
		const walk = this.#walk;
		// How deep in a markdown file's own structure: its front matter holds the reader's fields.
		const inFile =
			walk.markdown && !walk.inFront[parent] ? walk.depth[parent] : 0;
		if (typeof key === 'number' && inFile !== 1)
			return (up.items ??= this.#place([...up.path, key], up.key, up));
		let below = up.fields.get(key);
		if (!below) {
			below = this.#place(
				[...up.path, key],
				typeof key === 'string' ? key : up.key,
				up
			);
			// A markdown file's own text shows as it reads, not as a value.
			if (inFile === 2 && (key === 'text' || key === 'caption'))
				below.asWritten = true;
			if (inFile === 2 && key === 'value') below.root = below.options;
			up.fields.set(key, below);
		}
		return below;
	}

	#text(
		value: unknown,
		place: ShownPlace,
		up: ShownBranch | undefined
	): string | null {
		// True and false show as icons; nothing shows of what isn't there.
		if (value === null || typeof value === 'boolean') return null;
		const written = leafText(value);
		if (!written || written.length > LONGEST) return null;
		// A CLEF log's template shows filled in, in the message column its log states.
		if (
			typeof value === 'string'
			&& isPlainObject(up?.value)
			&& isClefTemplate(place.key, place.root)
		)
			return fillTemplate(value, up.value, up.value['@r']);
		const known = place.texts.get(written);
		if (known !== undefined) return known;
		const show = (options: FieldOptions | undefined) =>
			formatValue(place.key, value, up?.value, this.#by.format, options);
		let shown = show(place.options);
		// Read as its column does: one value may settle how every item's is read.
		if (
			up?.list
			&& (shown.scale !== undefined
				|| shown.unclearFix?.option === 'sourceUnit'
				|| (typeof value === 'string' && isTwoPartClock(value)))
		)
			shown = show(this.#settle(up.list, place));
		const text =
			shown.kind === 'image' || shown.text === written ? null : shown.text;
		if (
			typeof value === 'string'
			&& ALONE.has(shown.kind)
			&& place.texts.size < REMEMBERED
		)
			place.texts.set(written, text);
		return text;
	}

	/** Gives the options a field of a list's items shows with, as its column in a table has them. */
	#settle(
		list: readonly unknown[],
		place: ShownPlace
	): FieldOptions | undefined {
		let of = this.#settled.get(list);
		if (!of) {
			const rows = list
				.slice(0, sampleSize())
				.flatMap((cells, key) =>
					isPlainObject(cells) ? [{ key, cells }] : []
				);
			this.#settled.set(list, (of = { rows, options: new Map() }));
		}
		if (!of.options.has(place)) {
			const c = columnKey(place.key ?? '');
			of.options.set(
				place,
				clockReadingOf(
					of.rows,
					c,
					percentScaleOf(of.rows, c, this.#by.format, place.options)
				)
			);
		}
		return of.options.get(place);
	}
}
