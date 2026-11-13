import {
	compareRules,
	type CompareRules
} from '@arbitrary-ui/core/infer/compare';
import {
	pathPattern,
	type CompareHint,
	type Hint,
	type Path
} from '@arbitrary-ui/core/infer/hints';
import type { HintEdit } from '@arbitrary-ui/core/infer/hints-edit';
import type { RenderSettings } from './context';

/** The rules the reader can turn on and off from a comparison's menu. */
export type Toggle = 'ignoreCase' | 'trim' | 'unordered';
export const TOGGLES: readonly Toggle[] = ['ignoreCase', 'trim', 'unordered'];

export interface ComparisonHost {
	settings: RenderSettings;
	/** Where the comparison is, and its hint. */
	path: () => Path;
	hint: () => Hint | undefined;
	/** How far below the comparison each compared side's values sit (see compareRules). */
	sides: 1 | 2;
}

/**
 * A comparison's rules: the hints' `compare` on it, with what the reader changed from its menu
 * over them until Save to hints writes it there.
 */
export class ComparisonRules {
	#o: ComparisonHost;
	/** What the reader changed, over the hints' options; `undefined` or `false` takes one out. */
	changed = $state<Partial<Record<keyof CompareHint, unknown>>>({});

	constructor(o: ComparisonHost) {
		this.#o = o;
		$effect(() => {
			const registry = o.settings.viewEdits;
			if (!registry) return;
			const key = {};
			registry.set(key, this.edits);
			return () => registry.delete(key);
		});
	}

	/** The hints' options on the comparison itself. */
	readonly hinted = $derived.by((): CompareHint => {
		const c = this.#o.hint()?.compare;
		return c ? c : {};
	});

	/** The options in force: the hints', with the reader's over them. */
	readonly current = $derived.by((): CompareHint => {
		const out: Record<string, unknown> = { ...this.hinted };
		for (const [k, v] of Object.entries(this.changed))
			if (v === undefined || v === false) delete out[k];
			else out[k] = v;
		return out;
	});

	readonly rules: CompareRules | undefined = $derived.by(() => {
		const hint = this.#o.hint();
		return compareRules(
			this.#o.settings.hints,
			this.#o.path(),
			{ ...hint, compare: hint?.compare === false ? false : this.current },
			this.#o.sides
		);
	});

	/** How many of the menu's rules are on. */
	readonly count = $derived(
		TOGGLES.filter((k) => this.current[k]).length
			+ (this.current.tolerance !== undefined ? 1 : 0)
	);

	set(option: Toggle | 'tolerance', value: boolean | number | undefined) {
		this.changed = { ...this.changed, [option]: value };
	}

	/** The reader's changes as an edit to the hints: the comparison's `compare`, whole. */
	readonly edits = $derived.by((): HintEdit[] => {
		if (this.#o.hint()?.compare === false) return [];
		const was = JSON.stringify(sorted(this.hinted));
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

const sorted = (o: CompareHint) =>
	Object.fromEntries(
		Object.entries(o).sort(([a], [b]) => (a < b ? -1 : Number(a > b)))
	);
