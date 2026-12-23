// Says that a field closed because the text changed under it, and keeps what was typed to copy: nobody
// can tell where the value it was open on is now, and it mustn't sit over another one.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { copyText } from './clipboard';
import { inBackground } from './in-background';
import type { RowEdit } from './table/row-commands';
import { toast } from './toast';

/**
 * Says so near `near`, or `why` where the text didn't change but was refused; `typed` is what the field held,
 * undefined where nothing was changed in it.
 */
export function sayLost(
	typed: string | undefined,
	near?: Element | null,
	why?: string
) {
	toast(
		why ?? t(typed === undefined ? 'table.editLost' : 'table.editLostTyped'),
		near,
		{
			tone: 'warn',
			ms: 15_000,
			...(typed !== undefined && {
				action: {
					label: t('table.editLostCopy'),
					run: () => inBackground(Promise.resolve(copyText(typed, near)))
				}
			})
		}
	);
}

/** Gives what was typed in a field, for sayLost; undefined where it holds what it opened with. */
export const typedIn = ({ value, asWritten, draft }: RowEdit) =>
	draft && draft.value !== (draft.plain ? asWritten?.value : value)
		? draft.value
		: undefined;
