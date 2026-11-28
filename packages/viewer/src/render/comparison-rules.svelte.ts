import {
	compareRules,
	type CompareRules
} from '@arbitrary-ui/core/infer/compare';
import {
	pathPattern,
	type CompareOption,
	type FieldOptions,
	type Path,
	type Tolerance
} from '@arbitrary-ui/core/infer/aui';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import type { RenderSettings } from './context';
import { offerViewEdits } from './view-edits-offer.svelte';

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

	readonly rules: CompareRules | undefined = $derived.by(() => {
		const fieldOptions = this.#o.fieldOptions();
		return compareRules(
			this.#o.settings.auiOptions,
			this.#o.path(),
			{
				...fieldOptions,
				compare: fieldOptions?.compare === false ? false : this.current
			},
			this.#o.sides
		);
	});

	/** Counts the menu's rules that are on. */
	readonly count = $derived(
		TOGGLES.filter((k) => this.current[k]).length
			+ (this.current.tolerance !== undefined ? 1 : 0)
	);

	set(option: Toggle | 'tolerance', value: boolean | Tolerance | undefined) {
		this.changed = { ...this.changed, [option]: value };
	}

	/** Turns the reader's changes into an edit to the options: the comparison's `compare`, whole. */
	readonly edits = $derived.by((): AuiEdit[] => {
		if (this.#o.fieldOptions()?.compare === false) return [];
		const was = JSON.stringify(sorted(this.fromOptions));
		const now = sorted(this.current);
		if (JSON.stringify(now) === was) return [];
		const path = this.#o.path();
		return [
			{
				pattern: pathPattern(path),
				option: 'compare',
				value: Object.keys(now).length ? now : undefined
			}
		];
	});
}

const sorted = (o: CompareOption) =>
	Object.fromEntries(
		Object.entries(o).sort(([a], [b]) => (a < b ? -1 : Number(a > b)))
	);
