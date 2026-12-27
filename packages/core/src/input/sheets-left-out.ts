// Words what a workbook holds that isn't shown, for a warning above its tables, or in place of them.
import { formatList } from '../i18n/intl';
import { t, uiLanguage } from '../i18n/language.svelte';
import type { Translate } from '../i18n/index';
import type { LeftOutSheet } from '../plugins';

/** Names a sheet and what it is: “Sales by month” (a chart). */
export const leftOutSheet = (
	{ name, kind }: LeftOutSheet,
	translate: Translate = t
) => translate('document.sheetLeftOut', { name, kind });

/** Says why a workbook has nothing to show: every sheet with something on it is left out. */
export const onlyLeftOut = (sheets: readonly LeftOutSheet[]) =>
	t('files.noTables', {
		sheets: formatList(
			uiLanguage(),
			'conjunction',
			sheets.map((s) => leftOutSheet(s))
		)
	});
