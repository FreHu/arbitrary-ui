/** Names a toast's tone, as a banner's: something to know, a warning, a failure. */
export type ToastTone = 'note' | 'warn' | 'error';

/**
 * Shows a short message at the bottom of the window that goes by itself, read out by screen readers.
 * Placed inside the viewer `near` sits in, so it takes that viewer's theme; drawn in the top layer.
 * `tone` colors it as what it says (a warning, a failure); `ms` is how long it stays. `action` adds a
 * button after the message that does what the message offers, and closes the toast.
 *
 * A toast with an action takes the focus onto its button, since a manual popover sits outside the
 * page's tab order: Esc closes it, and closing gives the focus back to where it was. It stays while
 * the focus or the pointer is in it. A toast without an action leaves the focus alone.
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
	let timer = setTimeout(() => el.remove(), ms);
	if (!action) return;

	const before = activeElement();
	const close = () => {
		clearTimeout(timer);
		const hadFocus = el.contains(activeElement());
		el.remove();
		if (hadFocus && before?.isConnected) before.focus({ preventScroll: true });
	};
	const hold = () => clearTimeout(timer);
	const release = () => {
		clearTimeout(timer);
		timer = setTimeout(close, ms);
	};
	release();
	el.addEventListener('focusin', hold);
	el.addEventListener('pointerenter', hold);
	el.addEventListener('focusout', (e) => {
		if (!el.contains(e.relatedTarget as Node | null)) release();
	});
	el.addEventListener('pointerleave', () => {
		if (!el.contains(activeElement())) release();
	});
	el.addEventListener('keydown', (e) => {
		if (e.key !== 'Escape') return;
		// Esc here closes the toast only, not the full-window table or dialog under it.
		e.stopPropagation();
		e.preventDefault();
		close();
	});
	// The controls' button look (controls.css).
	const b = el.appendChild(document.createElement('button'));
	b.type = 'button';
	b.className = 'tool-button au-toast-action';
	b.textContent = action.label;
	b.onclick = () => {
		close();
		action.run();
	};
	b.focus({ preventScroll: true });
}

/** Finds the focused element, inside a shadow root too, where the viewer may sit. */
function activeElement(): HTMLElement | null {
	let a = document.activeElement;
	while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
	return a instanceof HTMLElement ? a : null;
}
