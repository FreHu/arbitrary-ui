import { untrack } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { stringify } from '@arbitrary-ui/core/infer/json';
import {
	EACH,
	layered,
	pathPattern,
	resolveOptions,
	writtenMeasure,
	type AuiOptions,
	type FieldOptions,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import { withAuiEdits, type AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import { renameColumnInAui } from '@arbitrary-ui/core/infer/aui-rename';
import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
import type { MatchBy } from '@arbitrary-ui/core/infer/compare';
import { auiEdit, everyRowPattern } from '../render/view-edits';

/**
 * Holds an option the reader set in the view: `null` turns it off. Kept for every row's value
 * (`$.orders[*].lines`), or for its exact path with `exact`.
 */
export interface Choice<O extends keyof FieldOptions = keyof FieldOptions> {
	readonly path: Path;
	readonly option: O;
	readonly value: FieldOptions[O] | null;
	readonly exact?: boolean;
	/** Names the aui file's key it goes on as written, a bare field name, in place of a pattern of `path`. */
	readonly key?: string;
}

/** Holds how the reader looks at a comparison where no option says it: kept with their choices, never saved. */
export interface ComparisonView {
	/** Says it is turned round: the second side is before, the first after. */
	readonly reversed?: boolean;
	/** Says what its items match by, where that is no field. */
	readonly match?: MatchBy;
	/** Says the same of the lists inside its sides, by their path there (listPattern). */
	readonly lists?: Readonly<Record<string, MatchBy>>;
}

/** Holds what the reader chose in the view, to keep for later. */
export interface KeptChoices {
	readonly choices: readonly Choice[];
	readonly comparisons?: readonly (readonly [
		pattern: string,
		view: ComparisonView
	])[];
}

/** Tells whether what storage held is choices kept; a version before comparisons were kept wrote the list alone. */
export const isKeptChoices = (v: unknown): v is KeptChoices | Choice[] => {
	const isList = (l: unknown) => Array.isArray(l) && l.every(isPlainObject);
	if (!isPlainObject(v)) return isList(v);
	const { choices, comparisons = [] } = v;
	return (
		isList(choices)
		&& Array.isArray(comparisons)
		&& comparisons.every(
			(c) => Array.isArray(c) && typeof c[0] === 'string' && isPlainObject(c[1])
		)
	);
};

/** Holds the options the reader's choices are laid over: the file's, and the schema's under them. */
export interface ChoiceBase {
	readonly auiOptions: AuiOptions;
	readonly schemaOptions?: AuiOptions;
}

/**
 * Says where a choice goes: `exact` for its own path only; `scope` for a table whose options
 * aren't the file's to write (a grouped table, a comparison), kept apart and never saved.
 */
export interface ChoiceWhere {
	exact?: boolean;
	scope?: string;
	/** Names the aui file's key itself, a bare field name: a rule set by name, wherever the field is. */
	key?: string;
}

const patternOf = (
	at: Path,
	{ exact, key }: Pick<ChoiceWhere, 'exact' | 'key'>
) => key ?? (exact ? pathPattern(at) : everyRowPattern(at));
const keyOf = (pattern: string, option: string) => `${option} ${pattern}`;
const scopedKey = (scope: string, pattern: string) =>
	`${scope}\u0000${pattern}`;

/**
 * Holds what the reader chose in the view of one document, by path and option: a sort, a hidden
 * column, a mask, Show as code. Gives the options as shown (the choices over the file's) and the
 * edits Save view writes, both from the same choices. One per document; Discard starts it again.
 */
export class ViewChoices {
	readonly #saved = new SvelteMap<string, Choice>();
	/** Holds the choices of tables Save view can't write, by scope and pattern. */
	readonly #unsaved = new SvelteMap<string, Partial<FieldOptions>>();

	/** Holds how the reader looks at each comparison, by its pattern. */
	readonly #comparisons = new SvelteMap<string, ComparisonView>();

	/** Remembers the choices `cover` set others over, by the same keys as #saved. Nothing shows them. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	readonly #covered = new Map<string, unknown>();

	/** Holds what opens the heading's field in each view that shows the document, in the order they came. */
	#headingFields = $state.raw<readonly (() => void)[]>([]);

	/** Opens the field for the document's heading, in the first view showing it; undefined where none is. */
	get editHeading(): (() => void) | undefined {
		return this.#headingFields[0];
	}

	/** Takes `open`, which opens a view's heading field, while that view shows. Returns what lets go of it. */
	offerHeadingField(open: () => void): () => void {
		this.#headingFields = [...untrack(() => this.#headingFields), open];
		return () => {
			this.#headingFields = this.#headingFields.filter((o) => o !== open);
		};
	}

	/** Starts with `choices`: what Back to a comparison brings with it. */
	constructor(choices: KeptChoices | readonly Choice[] = []) {
		this.reset(choices);
	}

	/** Sets an option as the reader chose it: `null` turns it off, `undefined` forgets the choice. */
	set<O extends keyof FieldOptions>(
		at: Path,
		option: O,
		value: FieldOptions[O] | null | undefined,
		where: ChoiceWhere = {}
	) {
		const pattern = patternOf(at, where);
		if (where.scope !== undefined) {
			const key = scopedKey(where.scope, pattern);
			const next: Partial<FieldOptions> = { ...this.#unsaved.get(key) };
			if (value === undefined) delete next[option];
			else (next as Record<string, unknown>)[option] = value;
			if (Object.keys(next).length) this.#unsaved.set(key, next);
			else this.#unsaved.delete(key);
			return;
		}
		const key = keyOf(pattern, option);
		if (value === undefined) this.#saved.delete(key);
		else
			this.#saved.set(key, {
				path: $state.snapshot<Path>(at),
				option,
				value: $state.snapshot<unknown>(value) as FieldOptions[O] | null,
				exact: where.exact || undefined,
				key: where.key
			});
	}

	/**
	 * Sets an option for a while (Show as code), over the choice the reader had made of it: putBack gives
	 * that one again.
	 */
	cover<O extends keyof FieldOptions>(
		at: Path,
		option: O,
		value: FieldOptions[O],
		where: ChoiceWhere = {}
	) {
		const under = this.chosen(at, option, where);
		if (under !== undefined && stringify(under) !== stringify(value))
			this.#covered.set(keyOf(patternOf(at, where), option), under);
		this.set(at, option, value, where);
	}

	/** Reads the reader's choice: undefined where they left it alone, `null` where they turned it off. */
	chosen<O extends keyof FieldOptions>(
		at: Path,
		option: O,
		where: ChoiceWhere = {}
	): FieldOptions[O] | null | undefined {
		const pattern = patternOf(at, where);
		if (where.scope !== undefined)
			return this.#unsaved.get(scopedKey(where.scope, pattern))?.[option];
		return this.#saved.get(keyOf(pattern, option))?.value as
			| FieldOptions[O]
			| null
			| undefined;
	}

	/**
	 * Takes the option back where a control undoes what it did (Table after Show as code): the reader's
	 * choice is forgotten, so the one it covered, else the value `base`, the files' options, gives shows
	 * again. Where that value is the one in force already, turns it off.
	 */
	putBack<O extends keyof FieldOptions>(
		at: Path,
		option: O,
		base: ChoiceBase,
		where: ChoiceWhere = {}
	) {
		const key = keyOf(patternOf(at, where), option);
		if (this.#covered.has(key)) {
			this.set(
				at,
				option,
				this.#covered.get(key) as FieldOptions[O] | null,
				where
			);
			this.#covered.delete(key);
			return;
		}
		const mine = this.chosen(at, option, where);
		const written =
			where.key === undefined
				? optionsBefore(base, at)?.[option]
				: base.auiOptions[where.key]?.[option];
		const changed =
			mine !== undefined
			&& mine !== null
			&& (where.scope !== undefined || stringify(mine) !== stringify(written));
		this.set(at, option, changed ? undefined : null, where);
	}

	/** Sets an option as chosen, `isDefault` saying the view does so without it (see choiceUnless). */
	setUnless<O extends keyof FieldOptions>(
		isDefault: boolean,
		at: Path,
		option: O,
		value: NonNullable<FieldOptions[O]>,
		base: ChoiceBase
	) {
		const written = optionsBefore(base, at)?.[option];
		this.set(at, option, choiceUnless(isDefault, value, written));
	}

	/**
	 * Follows columns the text is read with other names for (its first line taken as the header, or no
	 * longer), `names` each old one with its new one: a choice on a column goes to its new name, and a
	 * table's choice that names it (a sort, a grouping, a formula) names it so.
	 */
	renameColumns(names: readonly (readonly [from: string, to: string])[]) {
		const renamed = (name: string) =>
			names.find(([from]) => from === name)?.[1];
		const renamedPath = (path: Path): Path => {
			const row = path.findIndex((k) => k === EACH || typeof k === 'number');
			return path.map((k, i) =>
				row >= 0 && i === row + 1 ? (renamed(String(k)) ?? k) : k
			);
		};
		const next = this.list.map((c): Choice => {
			const path = renamedPath(c.path);
			const ofTable = path.every((k) => k !== EACH && typeof k !== 'number');
			if (!ofTable || c.value === null || c.value === undefined)
				return { ...c, path };
			let text = stringify({ $: { [c.option]: c.value } });
			for (const [from, now] of names)
				text = renameColumnInAui(text, [], from, now);
			const read = JSON.parse(text) as { $: Record<string, unknown> };
			return { ...c, path, value: read.$[c.option] as Choice['value'] };
		});
		this.#replaceAll(next);
	}

	/** Follows a side of a comparison renamed: a choice on its values goes on under the new name. */
	renameSide(from: string, to: string) {
		this.#replaceAll(
			this.list.map((c) =>
				c.path[0] === from ? { ...c, path: [to, ...c.path.slice(1)] } : c
			)
		);
	}

	/** Puts `next` in place of the choices Save view can write. */
	#replaceAll(next: readonly Choice[]) {
		this.#saved.clear();
		for (const c of next)
			this.#saved.set(keyOf(patternOf(c.path, c), c.option), c);
	}

	/** Says how the reader looks at the comparison at `at`. */
	comparisonAt(at: Path): ComparisonView {
		return this.#comparisons.get(pathPattern(at)) ?? {};
	}

	/** Changes how the reader looks at the comparison at `at`; `undefined` puts a part back. */
	lookAt(at: Path, change: ComparisonView) {
		this.#comparisons.set(pathPattern(at), {
			...this.comparisonAt(at),
			...change
		});
	}

	/** Gives all that is kept for later. */
	get kept(): KeptChoices {
		return { choices: this.list, comparisons: [...this.#comparisons] };
	}

	/** Lists the choices Save view can write, in the order they were first made. */
	get list(): Choice[] {
		return [...this.#saved.values()];
	}

	/**
	 * Forgets the choices `base`, the files' options, already make: once Save view wrote them, the aui
	 * file says them, and a later edit of its text takes effect at once instead of being overruled.
	 */
	forgetWritten(base: ChoiceBase) {
		for (const [key, c] of this.#saved)
			if (!choiceEdits([c], base).length) this.#saved.delete(key);
	}

	/** Forgets every choice, or starts again with `choices`. */
	reset(kept: KeptChoices | readonly Choice[] = []) {
		const { choices, comparisons = [] } =
			'choices' in kept ? kept : { choices: kept };
		this.#replaceAll(choices);
		this.#comparisons.clear();
		for (const [pattern, view] of comparisons)
			this.#comparisons.set(pattern, view);
		this.#unsaved.clear();
		this.#covered.clear();
	}

	/**
	 * Lays a scoped table's choices over its options at `at`: what the reader set in a grouped table
	 * or a comparison, which isn't in the document's options.
	 */
	scopedOver(
		scope: string,
		at: Path,
		options: FieldOptions | undefined
	): FieldOptions | undefined {
		const own = this.#unsaved.get(scopedKey(scope, everyRowPattern(at)));
		if (!own) return options;
		const out: Record<string, unknown> = { ...options };
		for (const [k, v] of Object.entries(own))
			if (v === null) delete out[k];
			else out[k] = v;
		return out;
	}
}

/** Finds the option at `path` before any choice: the file's over the schema's, the document root's for `[]`. */
export const optionsBefore = (base: ChoiceBase, path: Path) =>
	path.length
		? layered(
				resolveOptions(base.schemaOptions, path),
				resolveOptions(base.auiOptions, path)
			)
		: layered(base.schemaOptions?.['$'], base.auiOptions['$']);

/** Gives the options a document's choices are laid over: its files', and its schema's under them. */
export const choiceBase = (s: {
	fileOptions?: AuiOptions;
	schemaOptions?: AuiOptions;
}): ChoiceBase => ({
	auiOptions: s.fileOptions ?? {},
	schemaOptions: s.schemaOptions
});

/**
 * Makes the choice for `value` where the view's default needs no option: none at all when the file says
 * the same, else `null` for the default (`isDefault`), so a default the file writes out isn't taken off it.
 */
export const choiceUnless = <T>(
	isDefault: boolean,
	value: T,
	written: T | undefined
): T | null | undefined => {
	if (stringify(value) === stringify(written)) return undefined;
	return isDefault ? null : value;
};

/** Lists the edits that make the file's options say what the choices show: what Save view writes. */
export function choiceEdits(
	choices: readonly Choice[],
	base: ChoiceBase
): AuiEdit[] {
	return choices.flatMap(({ path, option, value, exact, key }) => {
		if (key !== undefined) {
			const written = base.auiOptions[key]?.[option];
			if (value === null)
				return written === undefined
					? []
					: [{ pattern: key, option, value: undefined }];
			return stringify(value) === stringify(written)
				? []
				: [{ pattern: key, option, value }];
		}
		const from = optionsBefore(base, path)?.[option];
		if (!exact || value === null)
			return auiEdit(base.auiOptions, path, option, value, from);
		return stringify(value) === stringify(from)
			? []
			: [{ pattern: pathPattern(path), option, value }];
	});
}

/**
 * Writes edits as they are spelled in the aui file, for Save view: the choices hold options as read (a measure of
 * one currency's amounts is one key), some are written another way in the file (`{ column, currency }`).
 */
export const writtenEdits = (edits: readonly AuiEdit[]): AuiEdit[] =>
	edits.map((e) =>
		e.option === 'measure' && typeof e.value === 'string'
			? { ...e, value: writtenMeasure(e.value) }
			: e
	);

/**
 * Makes a reader of part of the options that gives back the same value while it says the same (as `write`
 * writes it, JSON by default): each choice makes the options shown anew, and what a part feeds (every
 * row filled again) shouldn't run for a choice elsewhere. For a `$derived.by`.
 */
export function sameWhileEqual<T>(
	read: () => T,
	write: (value: T) => string = (v) => stringify(v ?? null)
): () => T {
	let last: T;
	let written: string | undefined;
	return () => {
		const now = read();
		const key = write(now);
		if (key !== written) {
			written = key;
			last = now;
		}
		return last;
	};
}

/** Lays the edits over the file's options: the options as shown. */
export const shownOptions = (
	auiOptions: AuiOptions,
	edits: readonly AuiEdit[]
): AuiOptions => (edits.length ? withAuiEdits(auiOptions, edits) : auiOptions);

/** Lays the masks the reader picked in the view over the file's options: what a view that shows no choices masks by. */
export const withMaskChoices = (
	auiOptions: AuiOptions,
	schemaOptions: AuiOptions | undefined,
	choices: ViewChoices | undefined
): AuiOptions =>
	shownOptions(
		auiOptions,
		choiceEdits(choices?.list ?? [], { auiOptions, schemaOptions }).filter(
			(e) => e.option === 'mask'
		)
	);
