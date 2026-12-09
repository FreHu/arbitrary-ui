// VS Code gives a webview the keyboard back on its body (Ctrl+2, the Command Palette closing, the
// side bar toggling), so a reader coming back would Tab past the toolbar again to reach the table.

/** Puts the keyboard back where it last was in the page whenever VS Code focuses it on the body. */
export function keepFocusAcrossVisits(win: Window = window) {
	const doc = win.document;
	let last: WeakRef<HTMLElement> | undefined;
	win.addEventListener('focusin', (e) => {
		if (e.target instanceof HTMLElement && e.target !== doc.body)
			last = new WeakRef(e.target);
	});
	const restore = () => {
		const el = last?.deref();
		if (doc.activeElement === doc.body && el?.isConnected)
			el.focus({ preventScroll: true });
	};
	win.addEventListener('focus', () => {
		restore();
		// VS Code may focus the body after the window's own focus event.
		setTimeout(restore, 0);
	});
}
