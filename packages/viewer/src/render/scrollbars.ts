// Shows a box's scrollbar track only while the pointer is over it or the keyboard is in it
// (layout.css draws it on `[data-au-scrollbars]`; the thumb always shows). CSS alone can't: Chromium
// doesn't repaint a box's scrollbar when the box's :hover changes, only when the pointer is on the
// bar itself or the box's attributes change.

const MARK = 'data-au-scrollbars';

/** Tells whether an element has something to scroll to. */
const scrolls = (el: Element) =>
	el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;

let installed = false;

/**
 * Marks the boxes that scroll along the path of each pointer move and focus, unmarking the rest, once
 * for the whole page: the app around the preview takes it too. Idempotent; a viewer calls it as it
 * mounts.
 */
export function showScrollbarsOnHover(): void {
	if (installed || typeof document === 'undefined') return;
	installed = true;
	let marked = new Set<Element>();
	const mark = (path: EventTarget[]) => {
		const next = new Set<Element>();
		for (const t of path)
			if (t instanceof Element && t !== document.documentElement && scrolls(t))
				next.add(t);
		for (const el of marked) if (!next.has(el)) el.removeAttribute(MARK);
		for (const el of next) if (!marked.has(el)) el.setAttribute(MARK, '');
		marked = next;
	};
	let pointer: EventTarget[] = [];
	let focus: EventTarget[] = [];
	const update = () => mark([...pointer, ...focus]);
	document.addEventListener(
		'pointerover',
		(e) => {
			pointer = e.composedPath();
			update();
		},
		{ passive: true }
	);
	document.documentElement.addEventListener('pointerleave', () => {
		pointer = [];
		update();
	});
	document.addEventListener('focusin', (e) => {
		focus = e.composedPath();
		update();
	});
	document.addEventListener('focusout', () => {
		focus = [];
		update();
	});
}
