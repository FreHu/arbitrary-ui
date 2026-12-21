import { addTooltip } from '../tooltip.svelte.ts';

/**
 * Sets up `syntaxHtml`'s output inside `node`: each "base64 JSON" badge gets its tooltip, and a
 * click on it swaps the decoded JSON for the literal as written, and back. Returns the cleanup.
 */
export function decodedToggles(node: HTMLElement): () => void {
	const tips = [
		...node.querySelectorAll<HTMLButtonElement>('.au-decoded-toggle')
	].map((button) => addTooltip(button, button.dataset.title));
	function onclick(e: MouseEvent) {
		const button = (e.target as Element).closest('.au-decoded-toggle');
		const box = button?.parentElement;
		if (!button || !box || !node.contains(button)) return;
		const asWritten = button.getAttribute('aria-pressed') !== 'true';
		button.setAttribute('aria-pressed', String(asWritten));
		box.querySelector<HTMLElement>(':scope > .au-decoded-text')!.hidden =
			asWritten;
		box.querySelector<HTMLElement>(':scope > .au-decoded-original')!.hidden =
			!asWritten;
	}
	node.addEventListener('click', onclick);
	return () => {
		node.removeEventListener('click', onclick);
		for (const tip of tips) tip.destroy();
	};
}
