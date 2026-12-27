import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { Refusal } from '@arbitrary-ui/core/input/unreadable';
import { toast } from './toast';

/** Says that something failed, and why: `e`'s message closed by the sentence's own period, as many end with one. */
export const failedText = (e: unknown): string =>
	t('common.failed', { reason: messageOf(e).replace(/\.+$/, '') });

/** Tells the reader something they started failed, near `near`. */
export function sayFailure(e: unknown, near?: Element | null) {
	if (e instanceof Refusal) {
		toast(e.message, near, { ms: 12000, tone: 'error' });
		return;
	}
	toast(failedText(e), near, {
		ms: 8000,
		tone: 'error'
	});
}

/** Starts work nobody waits for, saying so if it fails: in place of `void`, which drops the failure. */
export function inBackground(work: Promise<unknown>, near?: Element | null) {
	work.catch((e: unknown) => {
		console.error(e);
		sayFailure(e, near);
	});
}

/**
 * Wraps `fn` as an on* handler that starts it in the background: its failure is said near the element
 * the event came from.
 */
export function startInBackground<A extends unknown[]>(
	fn: (...args: A) => Promise<unknown>
) {
	return (...args: A) => {
		const target = args[0] instanceof Event ? args[0].currentTarget : undefined;
		inBackground(fn(...args), target instanceof Element ? target : undefined);
	};
}
