import { stringify } from '@arbitrary-ui/core/infer/json';
import {
	compareRules,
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
	type Tolerance
} from '@arbitrary-ui/core/infer/aui';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import type { RenderSettings } from '../context';
import { offerViewEdits } from '../view-edits-offer.svelte';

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
}

/**
 * Holds a comparison's rules: the options' `compare` on it, with what the reader changed from its menu
 * over them until Save to options writes it there.
 */
export class ComparisonRules {
	#o: ComparisonHost;
	/** Holds what the reader changed, over the aui file's; `undefined` or `false` takes one out. */
	changed = $state<Partial<Record<keyof CompareOption, unknown>>>({});

	constructor(o: ComparisonHost) {
		this.#o = o;
		offerViewEdits(o.settings, () => this.edits);
	}

	/** Holds the aui file's options on the comparison itself. */
	readonly fromOptions = $derived.by((): CompareOption => {
		const c = this.#o.fieldOptions()?.compare;
		return c ? c : {};
	});

	/** Works out the options in force: the options', with the reader's over them. */
	readonly current = $derived.by((): CompareOption => {
		const out: Record<string, unknown> = { ...this.fromOptions };
		for (const [k, v] of Object.entries(this.changed))
			if (v === undefined || v === false) delete out[k];
			else out[k] = v;
		return out;
	});

	/**
	 * Holds the rules the reader set on single fields, by field name, over the aui file's: `false` leaves
	 * the field out, `undefined` takes its rule away.
	 */
	fields = $state<Record<string, false | CompareOption | undefined>>({});

	/** Works out the options in force: the aui file's, with the reader's field rules over them. */
	readonly auiOptions = $derived.by((): AuiOptions => {
		const own = this.#o.settings.auiOptions;
		if (!Object.keys(this.fields).length) return own;
		const out: AuiOptions = { ...own };
		for (const [name, compare] of Object.entries(this.fields)) {
			const rest: FieldOptions = { ...own[name] };
			delete rest.compare;
			out[name] = compare === undefined ? rest : { ...rest, compare };
		}
		return out;
	});

	/** Gives the rule in force on the field `name`, by its name: the reader's, else the aui file's. */
	fieldRule(name: string): false | CompareOption | undefined {
		return name in this.fields
			? this.fields[name]
			: this.#o.settings.auiOptions[name]?.compare;
	}

	/** Holds the expected changes as the reader changed them here, over the aui file's; untouched, undefined. */
	expectedHere = $state<ExpectedChanges>();
	/** Holds the expected changes in force: the reader's, else the aui file's. */
	readonly expected = $derived.by(
		() => this.expectedHere ?? this.#o.fieldOptions()?.expected
	);

	/** Sets the change the item `key`'s `field` is expected to make; `undefined` takes it away. */
	expect(key: string, field: string, change: ExpectedChange | undefined) {
		const out: ExpectedChanges = { ...this.expected };
		const fields = { ...out[key] };
		if (change) fields[field] = change;
		else delete fields[field];
		if (Object.keys(fields).length) out[key] = fields;
		else delete out[key];
		this.expectedHere = out;
	}

	/** Holds, per field name, whether its rules go on the name (anywhere) or on the path the reader is at. */
	scopes = $state<Record<string, 'anywhere' | 'here'>>({});

	/** Leaves each of `names` out of the comparison, by its name. */
	leaveOut(names: readonly string[]) {
		this.fields = {
			...this.fields,
			...Object.fromEntries(names.map((n) => [n, false]))
		};
	}

	/** Sets the rule on the field `name`, by its name; `undefined` takes it away. */
	setField(name: string, compare: false | CompareOption | undefined) {
		this.fields = { ...this.fields, [name]: compare };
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
			this.#o.sides
		);
	});

	/**
	 * Lists the rules in force on single fields, by the key they are set on (a field name or a path),
	 * the comparison's own left out; `unsaved` where the reader set or changed it here.
	 */
	readonly fieldRules = $derived.by(() => {
		const own = pathPattern(this.#o.path());
		const saved = this.#o.settings.auiOptions;
		return Object.entries(this.auiOptions)
			.filter(
				([key, o]) => key !== own && key !== '$' && o.compare !== undefined
			)
			.map(([key, o]) => ({
				key,
				compare: o.compare!,
				unsaved:
					key in this.fields
					&& written(this.fields[key]) !== written(saved[key]?.compare)
			}));
	});

	/** Counts the rules that are on: the menu's for the whole comparison, and each field's. */
	readonly count = $derived(
		TOGGLES.filter((k) => this.current[k]).length
			+ (this.current.tolerance !== undefined ? 1 : 0)
			+ this.fieldRules.length
	);

	set(option: Toggle | 'tolerance', value: boolean | Tolerance | undefined) {
		this.changed = { ...this.changed, [option]: value };
	}

	/**
	 * Turns the reader's changes into edits to the options: the comparison's `compare`, whole, and each
	 * field's the reader changed, by its name.
	 */
	readonly edits = $derived.by((): AuiEdit[] => [
		...this.#comparisonEdits(),
		...(this.expectedHere === undefined
		|| stringify(this.expectedHere)
			=== stringify(this.#o.fieldOptions()?.expected ?? {})
			? []
			: [
					{
						pattern: pathPattern(this.#o.path()),
						option: 'expected' as const,
						value: Object.keys(this.expectedHere).length
							? this.expectedHere
							: undefined
					}
				]),
		...Object.entries(this.fields)
			.filter(
				([name, compare]) =>
					written(compare)
					!== written(this.#o.settings.auiOptions[name]?.compare)
			)
			.map(([name, compare]) => ({
				pattern: name,
				option: 'compare' as const,
				value: compare
			}))
	]);

	#comparisonEdits(): AuiEdit[] {
		if (this.#o.fieldOptions()?.compare === false) return [];
		const now = sorted(this.current);
		if (written(now) === written(this.fromOptions)) return [];
		return [
			{
				pattern: pathPattern(this.#o.path()),
				option: 'compare',
				value: Object.keys(now).length ? now : undefined
			}
		];
	}
}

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
