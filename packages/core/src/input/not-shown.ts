// Words what a workbook holds that isn't shown, or that its sender hid: one notice for the whole workbook, above
// its sheets, and a reason in place of them where no sheet has a cell.
import { formatCount, formatList, formatListInData } from '../i18n/intl';
import { t, uiLanguage } from '../i18n/language.svelte';
import type { Translate } from '../i18n/index';
import type { LeftOutSheet, NotShown } from '../plugins';

/** Names a sheet that isn't shown and what it is: “Sales by month” (a chart). */
const sheetText = ({ name, kind }: LeftOutSheet, translate: Translate = t) =>
	translate('document.sheetLeftOut', { name, kind });

/** Names a sheet or a column the sender hid, for its heading: Salary (hidden). */
export const hiddenLabel = (name: string) => t('document.hiddenName', { name });

/** Says why a workbook has nothing to show: every sheet with something on it is left out. */
export const onlyLeftOut = (sheets: readonly LeftOutSheet[]) =>
	t('files.noTables', {
		sheets: formatListInData(
			uiLanguage(),
			'conjunction',
			sheets.map((s) => sheetText(s))
		)
	});

/** Lists what isn't shown, a text each: the sheets by name, the rest counted. */
export function notShownTexts(
	{ sheets, charts, pictures, textBoxes, comments }: NotShown,
	translate: Translate,
	locale: string | undefined
): string[] {
	const counted = (count: number) => ({ count, n: formatCount(count, locale) });
	return [
		...sheets.map((s) => sheetText(s, translate)),
		...(charts ? [translate('document.charts', counted(charts))] : []),
		...(pictures ? [translate('document.pictures', counted(pictures))] : []),
		...(textBoxes ? [translate('document.textBoxes', counted(textBoxes))] : []),
		...(comments ? [translate('document.comments', counted(comments))] : [])
	];
}

/** Says what the sender hid, all of which shows; undefined where nothing was. */
export function hiddenText(
	{ hidden }: NotShown,
	translate: Translate,
	language: string,
	locale: string | undefined
): string | undefined {
	if (!hidden) return undefined;
	const counted = (count: number) => ({ count, n: formatCount(count, locale) });
	const { sheets, columns, rows } = hidden;
	const parts = [
		...(sheets ? [translate('document.hiddenSheets', counted(sheets))] : []),
		...(columns ? [translate('document.hiddenColumns', counted(columns))] : []),
		...(rows ? [translate('document.hiddenRows', counted(rows))] : [])
	];
	return parts.length
		? translate('document.hiddenShown', {
				parts: formatList(language, 'conjunction', parts)
			})
		: undefined;
}
