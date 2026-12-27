// Lists the formulas a column's menu offers to start a new column from: the common ones for what the
// column holds, each written out for the formula box to open with, where the reader finishes or
// changes it. The menu says what each gives, never how the formula is written.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { nameInFormula } from '@arbitrary-ui/core/infer/formula/names';
import { asDay } from '@arbitrary-ui/core/infer/formula/values';
import type { FieldKind } from '../field-kinds';

/** Holds a formula to start a column from: what the menu calls it, and what the box opens with. */
export interface FormulaStart {
	label: string;
	/** Holds the formula as the box opens with it. */
	text: string;
	/** Places the cursor in the formula; its end when unset. */
	caret?: number;
	/** Suggests the new column's name; empty leaves it to the reader. */
	name: string;
}

const TEXT_KINDS = new Set<FieldKind>([
	'text',
	'email',
	'ip',
	'link',
	'id',
	'chip'
]);

/**
 * Lists the formulas to start from for a column of `kind`, its name `column` and heading `label`,
 * `sample` one of its values (a date's tells a day from a moment). The last one is the column alone,
 * to write any formula with it.
 */
export function formulaStarts(
	column: string,
	label: string,
	kind: FieldKind | undefined,
	sample: unknown
): FormulaStart[] {
	const w = nameInFormula(column);
	const c = { column: label };
	const out: FormulaStart[] = [];
	if (kind && TEXT_KINDS.has(kind)) {
		if (kind === 'email')
			out.push({
				label: t('formula.startDomain'),
				text: `${w}.split('@')[1]`,
				name: t('formula.nameDomain', c)
			});
		out.push(
			{
				label: t('formula.startFirstWord'),
				text: `${w}.split(' ')[0]`,
				name: t('formula.nameFirstWord', c)
			},
			{
				label: t('formula.startContains'),
				text: `${w}.contains('')`,
				caret: `${w}.contains('`.length,
				name: t('formula.nameContains', c)
			},
			{
				label: t('formula.startJoined'),
				text: `${w} + ' ' + `,
				name: t('formula.nameJoined', c)
			}
		);
	} else if (kind === 'number' || kind === 'money')
		out.push(
			{
				label: t('formula.startTimes'),
				text: `${w} * `,
				name: t('formula.nameTimes', c)
			},
			{
				label: t('formula.startRounded'),
				text: `round(${w}, 2)`,
				name: t('formula.nameRounded', c)
			}
		);
	else if (kind === 'date') {
		// A column of days takes the calendar's functions; one with times, the time since it.
		if (asDay(sample))
			out.push(
				{
					label: t('formula.startYear'),
					text: `${w}.year()`,
					name: t('formula.nameYear', c)
				},
				{
					label: t('formula.startMonth'),
					text: `${w}.startOfMonth()`,
					name: t('formula.nameMonth', c)
				},
				{
					label: t('formula.startDaysToToday'),
					text: `today() - ${w}`,
					name: t('formula.nameTimeSince', c)
				}
			);
		else
			out.push({
				label: t('formula.startTimeSince'),
				text: `now() - ${w}`,
				name: t('formula.nameTimeSince', c)
			});
	} else if (kind === 'list')
		out.push({
			label: t('formula.startCount'),
			text: `count(${w})`,
			name: t('formula.nameCount', c)
		});
	else if (kind === 'boolean')
		out.push({
			label: t('formula.startNot'),
			text: `!${w}`,
			name: t('formula.nameNot', c)
		});
	out.push({ label: t('formula.startCustom', c), text: w, name: '' });
	return out;
}
