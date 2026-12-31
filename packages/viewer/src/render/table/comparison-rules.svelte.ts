import { stringify } from '@arbitrary-ui/core/infer/json';
import {
	compareRules,
	listPattern,
	type MatchBy,
	unmatchedRules,
	type CompareRules
} from '@arbitrary-ui/core/infer/compare';
import {
	pathPattern,
	type AuiOptions,
	type CompareOption,
	type ExpectedChange,
	type ExpectedChanges,
	type FieldOptions,
	type Path,
	type Tolerance,
	bareName
} from '@arbitrary-ui/core/infer/aui';
import {
	choiceBase,
	ViewChoices,
	type ComparisonView
} from '../../document/view-choices.svelte';
import type { RenderSettings } from '../context';

/** Names the rules the reader can turn on and off from a comparison's menu. */
export type Toggle = 'ignoreCase' | 'trim' | 'unordered';
export const TOGGLES: readonly Toggle[] = ['ignoreCase', 'trim', 'unordered'];

export interface ComparisonHost {
	settings: RenderSettings;
	/** Holds where the comparison is, and its option. */
	path: () => Path;
	fieldOptions: () => FieldOptions | undefined;
	/** Holds how far below the comparison each compared side's values sit (see compareRules). */
	sides: 1 | 2;
	/** Lists what the sides hold, `sides` levels below the comparison: for a diff, every row of both lists. */
	values: () => readonly unknown[];
}

/**
 * Holds a comparison's rules, as the options shown say them: the `compare` on it and on single fields,
 * and its expected changes. What the reader changes from its menu is a choice in the document's
 * ViewChoices, until Save view writes it.
 */
export class ComparisonRules {
	#o: ComparisonHost;
	/** Holds the comparison's own choices, for one shown outside a document. */
	readonly #own = new ViewChoices();
	/** Gives the reader's choices: those of the document shown now, or the comparison's own where it shows outside one. */
	get #choices(): ViewChoices {
		return this.#o.settings.choices ?? this.#own;
	}

	constructor(o: ComparisonHost) {
		this.#o = o;
	}

	/** Says how the reader looks at the comparison, where no option says it. */
	get view(): ComparisonView {
		return this.#choices.comparisonAt(this.#o.path());
	}

	/** Changes how the reader looks at the comparison; `undefined` puts a part back. */
	look(change: ComparisonView) {
		this.#choices.lookAt(this.#o.path(), change);
	}

	/** Holds the rules on the comparison itself, as the options shown say. */
	readonly current = $derived.by((): CompareOption => {
		const c = this.#o.fieldOptions()?.compare;
		return c ? c : {};
	});

	/** Holds the options the rules are read from: the options shown, the reader's field rules among them. */
	get auiOptions(): AuiOptions {
		return this.#o.settings.auiOptions;
	}

	/** Finds the key the options have a field's rule under, by the key as written. */
	#keyOf = (key: string) =>
		Object.hasOwn(this.auiOptions, key)
			? key
			: (Object.keys(this.auiOptions).find((k) => bareName(k)?.name === key)
				?? key);

	/** Gives the rule in force on the field `name`, by the key it is set on (a field name or a path). */
	fieldRule(name: string): false | CompareOption | undefined {
		return this.auiOptions[this.#keyOf(name)]?.compare;
	}

	/** Holds the expected changes, as the options shown say. */
	readonly expected = $derived.by(() => this.#o.fieldOptions()?.expected);

	/** Sets the change the item `key`'s `field` is expected to make; `undefined` takes it away. */
	expect(key: string, field: string, change: ExpectedChange | undefined) {
		const out: ExpectedChanges = { ...this.expected };
		const fields = { ...out[key] };
		if (change) fields[field] = change;
		else delete fields[field];
		if (Object.keys(fields).length) out[key] = fields;
		else delete out[key];
		this.#choices.set(
			this.#o.path(),
			'expected',
			Object.keys(out).length ? out : null,
			{ exact: true }
		);
	}

	/** Holds, per field name, whether its rules go on the name (anywhere) or on the path the reader is at. */
	scopes = $state<Record<string, 'anywhere' | 'here'>>({});

	/** Holds what the reader picked for lists that is no field, by the lists' path inside a side. */
	readonly #matchedBy: ReadonlyMap<string, MatchBy> = $derived(
		// Made anew with each change, never changed itself.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		new Map<string, MatchBy>(Object.entries(this.view.lists ?? {}))
	);

	/** Tells whether some list's items match by something the reader picked that is no field. */
	get matchesOtherwise(): boolean {
		return this.#matchedBy.size > 0;
	}

	/**
	 * Matches the items of the lists at `path` inside a side by `by`, a field, which Save view writes on
	 * `key` (on the comparison itself without one); or by what is no field, for this view. Undefined: by the
	 * key guessed.
	 */
	matchItems(
		path: Path,
		key: string | undefined,
		by: { field: string } | MatchBy | undefined
	) {
		const lists = listPattern(path);
		if (typeof by === 'string') {
			this.look({ lists: { ...this.view.lists, [lists]: by } });
			return;
		}
		if (this.#matchedBy.has(lists))
			this.look({
				lists: Object.fromEntries(
					[...this.#matchedBy].filter(([at]) => at !== lists)
				)
			});
		if (key === undefined) {
			this.set('by', by?.field);
			return;
		}
		const rule: CompareOption = { ...(this.fieldRule(key) || {}) };
		delete rule.by;
		if (by) rule.by = by.field;
		this.setField(key, Object.keys(rule).length ? rule : undefined);
	}

	/** Leaves each of `names` out of the comparison, by its name. */
	leaveOut(names: readonly string[]) {
		for (const n of names) this.setField(n, false);
	}

	/** Sets the rule on the field `name`, by the key it goes on; `undefined` takes it away. */
	setField(name: string, compare: false | CompareOption | undefined) {
		this.#choices.set(
			[],
			'compare',
			compare === undefined ? null : sortedRule(compare),
			{
				key: this.#keyOf(name)
			}
		);
	}

	/** Compares the field `name` again after Don't compare: by the file's own rule, where that is another. */
	compareAgain(name: string) {
		this.#choices.putBack([], 'compare', choiceBase(this.#o.settings), {
			key: name
		});
	}

	readonly rules: CompareRules | undefined = $derived.by(() => {
		const fieldOptions = this.#o.fieldOptions();
		return compareRules(
			this.auiOptions,
			this.#o.path(),
			{
				...fieldOptions,
				compare: fieldOptions?.compare === false ? false : this.current
			},
			this.#o.sides,
			this.#matchedBy
		);
	});

	/** Lists the paths whose `compare` matches nothing compared here, so leaves nothing out (unmatchedRules). */
	readonly unmatched = $derived.by(() =>
		unmatchedRules(
			this.auiOptions,
			this.#o.path(),
			this.#o.values(),
			this.#o.sides
		)
	);

	/**
	 * Lists the rules in force on single fields, by the key they are set on (a field name or a path),
	 * the comparison's own left out; `unsaved` where the reader set or changed it here.
	 */
	readonly fieldRules = $derived.by(() => {
		const own = pathPattern(this.#o.path());
		const saved = this.#o.settings.fileOptions ?? this.auiOptions;
		return Object.entries(this.auiOptions)
			.filter(
				([key, o]) => key !== own && key !== '$' && o.compare !== undefined
			)
			.map(([key, o]) => ({
				key: bareName(key)?.name ?? key,
				compare: o.compare!,
				unsaved: written(o.compare) !== written(saved[key]?.compare)
			}));
	});

	/** Counts the rules that are on: the menu's for the whole comparison, and each field's. */
	readonly count = $derived(
		TOGGLES.filter((k) => this.current[k]).length
			+ (this.current.tolerance !== undefined ? 1 : 0)
			+ this.fieldRules.length
	);

	/** Turns a rule of the whole comparison on or off (`undefined` or `false`), or sets its tolerance or the field its items match by. */
	set(
		option: Toggle | 'tolerance' | 'by',
		value: boolean | Tolerance | string | undefined
	) {
		if (this.#o.fieldOptions()?.compare === false) return;
		const next: Record<string, unknown> = { ...this.current };
		if (value === undefined || value === false) delete next[option];
		else next[option] = value;
		this.#choices.set(
			this.#o.path(),
			'compare',
			Object.keys(next).length ? sortedRule(next) : null,
			{ exact: true }
		);
	}
}

/** Puts a rule's options in one order, so the same rule written twice reads the same. */
const sortedRule = <T extends false | CompareOption>(compare: T): T =>
	compare === false ? compare : (sorted(compare) as T);

const sorted = (o: CompareOption) =>
	Object.fromEntries(
		Object.entries(o).sort(([a], [b]) => (a < b ? -1 : Number(a > b)))
	);

/** Writes a rule the same way whatever order its options came in, to tell whether it changed. */
function written(compare: false | CompareOption | undefined): string {
	if (compare === false) return 'false';
	if (compare === undefined || !Object.keys(compare).length) return '';
	return stringify(sorted(compare));
}
