// Offers, in a changed value's menu, to mark the change as expected with its reason: the same line in a
// diff of two lists (an item, by its key) and in files opened together (a place, by its path).
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { isCellValue, type CellValue } from '@arbitrary-ui/core/infer/aui';
import type { ComparisonRules } from './comparison-rules.svelte';
import type { MenuItem } from '../menu';

/** Holds the change an expected change is written for: where, from what to what, and how it's named. */
export interface ExpectTarget {
	/** Holds the item's key in a diff, or the place's path in files opened together. */
	key: string;
	field: string;
	from: CellValue;
	to: CellValue;
	/** Says it as the box heads it: "Salary of E17: 3000 → 3300 is expected because". */
	title: string;
}

/**
 * Builds the menu line that marks a change as expected, or edits the one that is; none for values
 * that aren't one cell's (an object, a list), which an expected change can't name.
 */
export function expectItem(
	rules: ComparisonRules,
	at: { key: string; field: string; label: string },
	from: unknown,
	to: unknown,
	open: (target: ExpectTarget) => void
): MenuItem[] {
	if (!isCellValue(from) || !isCellValue(to)) return [];
	const was = !!rules.expected?.[at.key]?.[at.field];
	return [
		{
			label: was ? t('compare.expectedEdit') : t('compare.expectedAdd'),
			onclick: () =>
				open({
					key: at.key,
					field: at.field,
					from,
					to,
					title: t('compare.expectedBox', {
						field: at.label,
						item: at.key,
						from: String(from),
						to: String(to)
					})
				})
		}
	];
}
