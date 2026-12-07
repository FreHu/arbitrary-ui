/** Names a toast's tone, as a banner's: something to know, a warning, a failure. */
export type ToastTone = 'note' | 'warn' | 'error';

/**
 * Shows a short message at the bottom of the window that goes by itself, read out by screen readers.
 * Placed inside the viewer `near` sits in, so it takes that viewer's theme; drawn in the top layer.
 * `tone` colors it as what it says (a warning, a failure); `ms` is how long it stays. `action` adds a
 * button after the message that does what the message offers, and closes the toast.
 */
export function toast(
	message: string,
	near?: Element | null,
	{
		ms = 5000,
		tone = 'note',
		action
	}: {
		ms?: number;
		tone?: ToastTone;
		action?: { label: string; run: () => void };
	} = {}
) {
	const el = document.createElement('div');
	el.popover = 'manual';
	el.role = 'status';
	// Its looks are in hooks.css.
	el.className = tone === 'note' ? 'au-toast' : `au-toast ${tone}`;
	(near?.closest('.au-root') ?? document.body).append(el);
	el.showPopover();
	const text = el.appendChild(document.createElement('span'));
	// Filled after it is in the page: a live region announces changes, not what it was created with.
	requestAnimationFrame(() => (text.textContent = message));
	if (action) {
		// The controls' button look (controls.css).
		const b = el.appendChild(document.createElement('button'));
		b.type = 'button';
		b.className = 'tool-button au-toast-action';
		b.textContent = action.label;
		b.onclick = () => {
			el.remove();
			action.run();
		};
	}
	setTimeout(() => el.remove(), ms);
}
