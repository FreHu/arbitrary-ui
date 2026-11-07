import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { toast } from './toast';

/**
 * Copies text, or says it couldn't: the browser refuses when the page isn't focused, isn't
 * served securely, or sits in a frame without clipboard permission.
 */
export async function copyText(text: string, near?: Element | null) {
	try {
		if (!navigator.clipboard) throw new Error('No clipboard API');
		await navigator.clipboard.writeText(text);
	} catch {
		toast(t('common.copyFailed'), near);
	}
}
