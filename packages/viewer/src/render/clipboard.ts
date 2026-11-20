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
		toast(t('common.copyFailed'), near, { tone: 'error' });
	}
}

/** Copies a PNG, or says it couldn't, as copyText does. */
export async function copyImage(png: Promise<Blob>, near?: Element | null) {
	try {
		if (!navigator.clipboard?.write) throw new Error('No clipboard API');
		// The promise itself, so Safari keeps the click's permission while the image is made.
		await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
	} catch {
		toast(t('common.copyFailed'), near, { tone: 'error' });
	}
}
