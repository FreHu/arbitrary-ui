import { overlayParent } from './shadow';

/**
 * Shows the node over the whole window while `on`, then puts it back where it was. The node
 * itself moves, so the component keeps its state (sort, filters, open rows). It moves to the
 * body (see overlayParent) because the preview's containers confine fixed positioning: a
 * container query's `container-type` makes its element the box a `position: fixed` child is
 * placed in.
 */
export function maximize(node: HTMLElement, on: boolean) {
	let marker: Comment | undefined;
	let overlay: HTMLDivElement | undefined;

	function apply(next: boolean) {
		if (next && !overlay) {
			const parent = overlayParent(node);
			marker = document.createComment('maximized table');
			node.before(marker);
			overlay = document.createElement('div');
			// au-root, so the user's custom CSS still reaches the table.
			overlay.className =
				'au-root au-maximized fixed inset-0 z-40 overflow-auto bg-canvas p-4 text-ink';
			overlay.append(node);
			parent.append(overlay);
		} else if (!next && overlay) {
			marker?.replaceWith(node);
			overlay.remove();
			overlay = marker = undefined;
		}
	}

	apply(on);
	return {
		update: apply,
		destroy() {
			overlay?.remove();
			marker?.remove();
		}
	};
}
