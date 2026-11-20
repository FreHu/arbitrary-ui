/** Names a toast's tone, as a banner's: something to know, a warning, a failure. */
export type ToastTone = 'note' | 'warn' | 'error';

/**
 * Shows a short message at the bottom of the window that goes by itself, read out by screen readers.
 * Placed inside the viewer `near` sits in, so it takes that viewer's theme; drawn in the top layer.
 * `tone` colours it as what it says (a warning, a failure); `ms` is how long it stays.
 */
export function toast(
	message: string,
	near?: Element | null,
	{ ms = 5000, tone = 'note' }: { ms?: number; tone?: ToastTone } = {}
) {
	const el = document.createElement('div');
	el.popover = 'manual';
	el.role = 'status';
	// Its looks are in hooks.css.
	el.className = tone === 'note' ? 'au-toast' : `au-toast ${tone}`;
	(near?.closest('.au-root') ?? document.body).append(el);
	el.showPopover();
	// Filled after it is in the page: a live region announces changes, not what it was created with.
	requestAnimationFrame(() => (el.textContent = message));
	setTimeout(() => el.remove(), ms);
}
