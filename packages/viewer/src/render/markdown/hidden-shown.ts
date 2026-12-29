// Shows a markdown text's hidden texts where they stand, dimmed, for a reader who asked to see them. The places are
// marked in the HTML by comments (core's text-parts.ts).
import type { HiddenPart } from '@arbitrary-ui/core/infer/markdown';
import type { HiddenText } from '@arbitrary-ui/core/infer/markdown/hidden-texts';
import { placesIn } from './part-elements';

/**
 * Shows `texts` in a rendered text block: one between two blocks with the hidden part it stands in, whole, one inside a
 * line of text there. Gives the way to undo it.
 */
export function showHidden(
	node: Element,
	texts: readonly HiddenText[],
	parts: readonly HiddenPart[]
) {
	const places = placesIn(node);
	const shown: HTMLElement[] = [];
	/** Holds the last one shown at a place: the next goes after it. */
	const last = new Map<string, HTMLElement>();
	const show = (place: string, text: string, block: boolean) => {
		const el = document.createElement(block ? 'div' : 'span');
		el.className = 'au-prose-hidden shown';
		el.textContent = block ? text : ` ${text} `;
		const at = last.get(place) ?? places.get(place);
		at?.after(el);
		last.set(place, el);
		shown.push(el);
	};
	const whole = new Set<number>();
	for (const { text, part, event, block = false } of texts) {
		if (part === undefined) show(`i${event}`, text, block);
		else if (!whole.has(part)) {
			whole.add(part);
			show(`h${part}`, parts[part]?.text ?? text, true);
		}
	}
	return () => {
		for (const el of shown) el.remove();
	};
}
