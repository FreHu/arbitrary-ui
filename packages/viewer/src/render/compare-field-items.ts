// Builds a comparison's Compare section in a field's menu: the rules the field has, the rules that
// would let its differing values pass, each with how many it lets pass, and leaving the field out.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { formatCount, numberFormat } from '@arbitrary-ui/core/i18n/intl';
import type { CompareOption } from '@arbitrary-ui/core/infer/aui';
import {
	compareSuggestions,
	rulesIn,
	type ValuePair
} from '@arbitrary-ui/core/infer/compare-suggest';
import type { ComparisonRules } from './comparison-rules.svelte';
import type { MenuItem } from './menu';

export interface CompareFieldOptions {
	rules: ComparisonRules;
	/** Names the field the rule goes on, by its name: it applies wherever the field is. */
	field: string;
	/** Holds the field's name as the table shows it. */
	label: string;
	/** Holds the field's values that differ under the rules in force: one pair in a pivot's line. */
	pairs: readonly ValuePair[];
	/** Holds the pair the reader pointed at, which sizes a suggested tolerance. */
	focus?: ValuePair;
	/** Holds the rules in force on the field, the comparison's included. */
	under: CompareOption;
	/** Compares simple values as their text, as a pivot does. */
	loose?: boolean;
	locale: string | undefined;
}

/** Lists the Compare section's lines: the field's own rules ticked, then suggestions, then Don't compare. */
export function compareFieldItems(o: CompareFieldOptions): MenuItem[] {
	const current = o.rules.fieldRule(o.field);
	const off = current === false;
	const items: MenuItem[] = [
		{ separator: true },
		{ heading: t('compare.fieldHeading', { field: o.label }) }
	];
	const set = (compare: CompareOption) =>
		o.rules.setField(
			o.field,
			Object.keys(compare).length ? compare : undefined
		);
	const passes = (n: number) =>
		o.pairs.length > 1
			? t('compare.passes', {
					n: formatCount(n, o.locale),
					total: formatCount(o.pairs.length, o.locale)
				})
			: undefined;
	if (!off) {
		const own = current ? (rulesIn(current) as CompareOption[]) : [];
		const shown = new Set(own.map((r) => JSON.stringify(r)));
		for (const rule of own)
			items.push({
				label: ruleLabel(rule, o.locale),
				checked: true,
				keepOpen: true,
				onclick: () => {
					const next: CompareOption = { ...(current || {}) };
					for (const k of Object.keys(rule))
						delete next[k as keyof CompareOption];
					set(next);
				}
			});
		for (const s of compareSuggestions(o.pairs, o.under, o.focus, o.loose)) {
			if (s.rule === false || shown.has(JSON.stringify(s.rule))) continue;
			const rule = s.rule;
			items.push({
				label: ruleLabel(rule, o.locale),
				checked: false,
				keepOpen: true,
				note: passes(s.passes),
				onclick: () => set({ ...(current || {}), ...rule })
			});
		}
	}
	items.push({
		label: t('compare.ruleOff'),
		checked: off,
		keepOpen: true,
		...(!off && o.pairs.length > 1 && { note: passes(o.pairs.length) }),
		onclick: () => o.rules.setField(o.field, off ? undefined : false)
	});
	return items;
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
