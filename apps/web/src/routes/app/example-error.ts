// Tells why an example didn't show: its files didn't arrive, or arrived and couldn't be read.
// A toast says it, with Reload where the site may have been updated since the page loaded.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { toast } from '@arbitrary-ui/viewer/render/toast';

/**
 * Matches what browsers throw when a request never got an answer: a chunk's dynamic import (Chrome,
 * Firefox, Safari in that order), then `fetch` (the same three).
 */
const NOT_ARRIVED =
	/^(Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Failed to fetch|NetworkError when attempting to fetch resource|Load failed)\b/i;

/**
 * Decides whether `e` says the example's files didn't arrive: offline, or the site updated since the
 * page loaded, so the chunk it names is gone. Vite's own preload error counts too.
 */
export const notArrived = (e: unknown) =>
	(e instanceof TypeError && NOT_ARRIVED.test(e.message))
	|| (e instanceof Error && e.message.startsWith('Unable to preload CSS for '));

/** Says why the example `e` was thrown for didn't show, in the reader's words. */
export const exampleFailed = (e: unknown) =>
	notArrived(e)
		? t('app.exampleLoadFailed')
		: t('app.exampleReadFailed', {
				reason: messageOf(e).trim().replace(/\.$/, '')
			});

/**
 * Says in a toast why the example `e` was thrown for didn't show. Files that didn't arrive come with
 * Reload: the page loads the site as it is now, the example's files among it.
 */
export function sayExampleFailed(e: unknown) {
	toast(exampleFailed(e), undefined, {
		tone: 'error',
		...(notArrived(e) && {
			action: { label: t('app.reload'), run: () => location.reload() }
		})
	});
}
