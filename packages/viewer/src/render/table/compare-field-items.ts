// Builds a comparison's Compare section in a field's menu: the rules the field has, the rules that
// would let its differing values pass, each with how many it lets pass, and leaving the field out.
import { stringify } from '@arbitrary-ui/core/infer/json';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	formatCount,
	formatList,
	numberFormat
} from '@arbitrary-ui/core/i18n/intl';
import {
	EACH,
	pathPattern,
	toleranceFromText,
	type CompareOption,
	type Path,
	type Tolerance
} from '@arbitrary-ui/core/infer/aui';
import {
	compareSuggestions,
	rulesIn,
	type ValuePair
} from '@arbitrary-ui/core/infer/compare-suggest';
import type { ListKeys } from '@arbitrary-ui/core/infer/list-keys';
import type { ComparisonRules } from './comparison-rules.svelte';
import type { MenuItem } from '../menu';
import { own as ownEntry, setOwn } from '@arbitrary-ui/core/infer/record';

export interface CompareFieldOptions {
	rules: ComparisonRules;
	/** Names the field the rule goes on, by its name: it applies wherever the field is. */
	field: string;
	/**
	 * Holds the path pattern of the place the reader is at, where the field's name is at other places
	 * too: the section then asks whether a rule goes on the name or only here, only here by default.
	 */
	here?: string;
	/** Holds the field's name as shown in the table. */
	label: string;
	/** Names every field the rule reaches when it goes on the name: others of that name may be headed apart. */
	everywhere: string;
	/** Names a field of a list's items as the table does. */
	fieldLabel?: (field: string) => string;
	/** Holds the field's values that differ under the rules in force: one pair in a pivot's line. */
	pairs: readonly ValuePair[];
	/** Holds the pair the reader pointed at, which sizes a suggested tolerance. */
	focus?: ValuePair;
	/** Holds the rules in force on the field, the comparison's included. */
	under: CompareOption;
	/** Holds the lists the field is, where its values are lists of objects: the section offers what matches their items. */
	list?: ComparedList;
	/** Compares simple values as their text, as a pivot does. */
	loose?: boolean;
	locale: string | undefined;
}

/** Holds lists at one place in the compared sides, whose items the reader may match another way. */
export interface ComparedList {
	/** Holds their path inside a side. */
	path: Path;
	/** Holds the key their rule goes on; none for the comparison itself. */
	key: string | undefined;
	keys: ListKeys;
}

/**
 * Builds the line that says what a list's items match by, and picks another: one of their fields, best
 * first, all their values, or their place. The field picked, clicked again, gives way to the one guessed.
 */
export function matchItemsLine(
	rules: ComparisonRules,
	{ path, key, keys }: ComparedList,
	label: (field: string) => string
): MenuItem {
	const rule = rules.rules?.(path);
	const choices = keys.choices(path);
	const now = rule?.match ?? { field: rule?.by ?? keys.guess(path) };
	const field = typeof now === 'object' ? now.field : undefined;
	if (field !== undefined && !choices.includes(field)) choices.unshift(field);
	const others = [
		['values', t('diff.byValues')],
		['position', t('diff.byPosition')]
	] as const;
	return {
		label: t('compare.matchItemsBy'),
		options: [
			...choices.map((f) => ({
				label: label(f),
				checked: f === field,
				onclick: () =>
					rules.matchItems(
						path,
						key,
						f === field && rule?.by === f ? undefined : { field: f }
					)
			})),
			...others.map(([by, name]) => ({
				label: name,
				checked:
					now === by
					|| (by === 'values'
						&& typeof now === 'object'
						&& field === undefined),
				onclick: () => rules.matchItems(path, key, by)
			}))
		]
	};
}

/** Lists the Compare section's lines: the field's own rules ticked, then suggestions, then Don't compare. */
export function compareFieldItems(o: CompareFieldOptions): MenuItem[] {
	const scope = o.here
		? (ownEntry(o.rules.scopes, o.field) ?? 'here')
		: 'anywhere';
	const key = scope === 'here' && o.here ? o.here : o.field;
	const current = o.rules.fieldRule(key);
	const off = current === false;
	const items: MenuItem[] = [
		{ separator: true },
		{ heading: t('compare.fieldHeading', { field: o.label }) }
	];
	if (o.here)
		items.push({
			label: t('compare.appliesTo'),
			options: (['here', 'anywhere'] as const).map((s) => ({
				label:
					s === 'here'
						? t('compare.onlyHere')
						: t('compare.anywhere', { field: o.everywhere }),
				checked: scope === s,
				keepOpen: true,
				onclick: () => (o.rules.scopes = { ...o.rules.scopes, [o.field]: s })
			}))
		});
	const set = (compare: CompareOption) =>
		o.rules.setField(key, Object.keys(compare).length ? compare : undefined);
	const passes = (n: number) =>
		o.pairs.length > 1
			? t('compare.passes', {
					n: formatCount(n, o.locale),
					total: formatCount(o.pairs.length, o.locale)
				})
			: undefined;
	if (off) {
		items.push(dontCompare(o, key, true));
		return items;
	}
	const rule = current || {};
	/** Sets the field's rule to `rule` with `k` set to `v`, or without `k` when `v` is undefined. */
	const withOption = <K extends keyof CompareOption>(
		k: K,
		v: CompareOption[K] | undefined
	) => {
		const next: CompareOption = { ...rule };
		if (v === undefined) delete next[k];
		else setOwn(next, k, v);
		set(next);
	};
	// The field's own rules, ticked; a tolerance has its own line, below.
	const own = (rulesIn(rule) as CompareOption[]).filter(
		// What a list's items match by has its line too.
		(r) => r.tolerance === undefined && !(o.list && r.by)
	);
	for (const r of own) {
		const k = Object.keys(r)[0] as keyof CompareOption;
		items.push({
			label: ruleLabel(r, o.locale),
			checked: true,
			keepOpen: true,
			onclick: () => withOption(k, undefined)
		});
	}
	const suggested = compareSuggestions(o.pairs, o.under, o.focus, o.loose);
	const shown = new Set(own.map((r) => stringify(r)));
	for (const s of suggested) {
		if (s.rule === false || s.rule.tolerance !== undefined) continue;
		if (shown.has(stringify(s.rule))) continue;
		const r = s.rule;
		items.push({
			label: ruleLabel(r, o.locale),
			checked: false,
			keepOpen: true,
			note: passes(s.passes),
			onclick: () => set({ ...rule, ...r })
		});
	}
	// Unchanged within: the suggested tolerances as choices, and a field for any other.
	const within = suggested.flatMap((s) =>
		s.rule !== false && s.rule.tolerance !== undefined
			? [{ value: s.rule.tolerance, passes: s.passes }]
			: []
	);
	const tolerance = rule.tolerance;
	if (within.length || tolerance !== undefined)
		items.push({
			label: t('compare.within'),
			options: within.map((w) => ({
				label: toleranceText(w.value, o.locale),
				title: passes(w.passes),
				checked: tolerance === w.value,
				onclick: () =>
					withOption('tolerance', tolerance === w.value ? undefined : w.value)
			})),
			input: {
				label: t('compare.tolerance'),
				value: tolerance === undefined ? '' : String(tolerance),
				placeholder: within[0] && String(within[0].value),
				title: t('compare.toleranceTitle'),
				onchange: (text) => withOption('tolerance', toleranceFromText(text))
			}
		});
	if (o.list)
		items.push(
			matchItemsLine(o.rules, { ...o.list, key }, o.fieldLabel ?? String)
		);
	items.push(dontCompare(o, key, false));
	return items;
}

/** Builds the line that leaves the field out of the comparison, or puts it back, on `key`. */
function dontCompare(
	o: CompareFieldOptions,
	key: string,
	off: boolean
): MenuItem {
	return {
		label: t('compare.ruleOff'),
		checked: off,
		keepOpen: true,
		...(!off
			&& o.pairs.length > 1 && {
				note: t('compare.passes', {
					n: formatCount(o.pairs.length, o.locale),
					total: formatCount(o.pairs.length, o.locale)
				})
			}),
		onclick: () =>
			off ? o.rules.compareAgain(key) : o.rules.setField(key, false)
	};
}

/** Says what a field's rule does, each of its rules in the reader's words: "Ignore letter case, …". */
export function ruleSummary(
	compare: false | CompareOption,
	locale: string | undefined
): string {
	if (compare === false) return t('compare.ruleOff');
	return formatList(
		locale,
		'unit',
		(rulesIn(compare) as CompareOption[]).map((r) => ruleLabel(r, locale))
	);
}

/** Writes a tolerance as the reader reads numbers: "± 0,001", "0,01 %". */
function toleranceText(
	tolerance: Tolerance,
	locale: string | undefined
): string {
	return typeof tolerance === 'number'
		? `± ${numberFormat(locale, { maximumSignificantDigits: 6 }).format(tolerance)}`
		: numberFormat(locale, {
				style: 'percent',
				maximumSignificantDigits: 6
			}).format(Number(tolerance.slice(0, -1)) / 100);
}

/** Says what one rule lets pass, in the reader's words and numbers. */
function ruleLabel(rule: CompareOption, locale: string | undefined): string {
	if (rule.ignoreCase) return t('compare.ruleIgnoreCase');
	if (rule.trim) return t('compare.ruleTrim');
	if (rule.unordered) return t('compare.ruleUnordered');
	if (rule.by) return t('compare.ruleBy', { field: rule.by });
	const tolerance = rule.tolerance ?? 0;
	return typeof tolerance === 'number'
		? t('compare.ruleWithin', {
				n: numberFormat(locale, { maximumSignificantDigits: 6 }).format(
					tolerance
				)
			})
		: t('compare.ruleWithinShare', {
				share: numberFormat(locale, {
					style: 'percent',
					maximumSignificantDigits: 6
				}).format(Number(tolerance.slice(0, -1)) / 100)
			});
}

/**
 * Writes the pattern of a place inside every compared side: the comparison's `path`, `*` for the side,
 * then `at`, a list's items as `[]` whatever their index: `$.*.order.lines[].price`.
 */
export function sidePattern(
	path: Path,
	at: readonly (string | number)[]
): string {
	const inside = pathPattern(
		at.map((p) => (typeof p === 'number' || /^\d+$/.test(String(p)) ? EACH : p))
	).slice(1);
	return `${pathPattern(path)}.*${inside}`;
}

/** Collects the field names inside `values`, at any depth up to a few levels: where a name rule reaches. */
export function namesInside(
	values: readonly unknown[],
	depth = 4
): Set<string> {
	const names = new Set<string>();
	const walk = (v: unknown, left: number) => {
		if (left < 0 || v === null || typeof v !== 'object') return;
		if (Array.isArray(v)) for (const x of v) walk(x, left - 1);
		else
			for (const [k, x] of Object.entries(v)) {
				names.add(k);
				walk(x, left - 1);
			}
	};
	for (const v of values) walk(v, depth);
	return names;
}
