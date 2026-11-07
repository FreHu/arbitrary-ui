/**
 * A short message at the bottom of the window that goes by itself, read out by screen readers.
 * Placed inside the viewer `near` sits in, so it takes that viewer's theme; drawn in the top layer.
 */
export function toast(message: string, near?: Element | null, ms = 5000) {
	const el = document.createElement('div');
	el.popover = 'manual';
	el.role = 'status';
	el.className =
		'au-toast fixed inset-auto bottom-4 left-1/2 m-0 max-w-[min(27rem,calc(100vw-2rem))] -translate-x-1/2 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink shadow-lg';
	(near?.closest('.au-root') ?? document.body).append(el);
	el.showPopover();
	// Filled after it is in the page: a live region announces changes, not what it was created with.
	requestAnimationFrame(() => (el.textContent = message));
	setTimeout(() => el.remove(), ms);
}
