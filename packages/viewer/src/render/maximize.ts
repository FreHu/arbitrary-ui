import { overlayParent } from './shadow';

/** The nodes shown over the window, the last on top: a table maximized inside a maximized document. */
const shown: HTMLElement[] = [];

/** Whether `node` is the one on top, which Esc restores first. */
export const onTop = (node: HTMLElement | undefined) =>
	!!node && shown.at(-1) === node;

/**
 * Shows the node over the whole window while `on`, then puts it back where it was. The node
 * itself moves, so the component keeps its state (sort, filters, open rows). It moves to the
 * body (see overlayParent) because the preview's containers confine fixed positioning: a
 * container query's `container-type` makes its element the box a `position: fixed` child is
 * placed in. One shown later lies over the ones before.
 */
export function maximize(node: HTMLElement, on: boolean) {
	let marker: Comment | undefined;
	let overlay: HTMLDivElement | undefined;

	function restore() {
		marker?.replaceWith(node);
		overlay?.remove();
		overlay = marker = undefined;
		const i = shown.indexOf(node);
		if (i >= 0) shown.splice(i, 1);
	}

	function apply(next: boolean) {
		if (next && !overlay) {
			const parent = overlayParent(node);
			marker = document.createComment('maximized');
			node.before(marker);
			overlay = document.createElement('div');
			// au-root, so the user's custom CSS still reaches what it shows.
			overlay.className =
				'au-root au-maximized fixed inset-0 z-40 overflow-auto bg-canvas p-4 text-ink';
			overlay.append(node);
			parent.append(overlay);
			shown.push(node);
		} else if (!next && overlay) restore();
	}

	apply(on);
	return {
		update: apply,
		destroy() {
			overlay?.remove();
			marker?.remove();
			const i = shown.indexOf(node);
			if (i >= 0) shown.splice(i, 1);
		}
	};
}
