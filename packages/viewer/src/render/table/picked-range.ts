/** Tells whether `shown` holds a list of numbers on its line: its field opens where it was clicked, not selected whole. */
export const showsNumbers = (shown: Element | undefined) =>
	!!shown?.querySelector('.au-numbers');

/**
 * Finds what the reader picked in the text `shown` holds (a word selected, the place a click put
 * the caret) as a range in `value`, for a field that opens on it to start there. Undefined
 * where nothing is picked in it, or where it shows something else than the value's own start.
 */
export function pickedRange(
	shown: Element | undefined,
	value: string
): [number, number] | undefined {
	const numbers = shown?.querySelector('.au-numbers');
	const el = numbers ?? shown?.querySelector('.au-text');
	if (!el) return undefined;
	const root = el.getRootNode() as Document & {
		getSelection?: () => Selection | null;
	};
	const picked = (root.getSelection?.() ?? getSelection())?.rangeCount
		? (root.getSelection?.() ?? getSelection())!.getRangeAt(0)
		: undefined;
	if (!picked || !el.contains(picked.startContainer)) return undefined;
	if (numbers) return pickedNumbers(numbers, picked, value);
	if (!value.startsWith(el.textContent ?? '')) return undefined;
	const before = document.createRange();
	before.selectNodeContents(el);
	before.setEnd(picked.startContainer, picked.startOffset);
	// A field counts a line break as one character, however it is written.
	const length = (s: string) => s.replace(/\r\n/g, '\n').length;
	const start = length(before.toString());
	return el.contains(picked.endContainer)
		? [start, start + length(picked.toString())]
		: [start, start];
}

/**
 * Finds what is picked in the list of numbers `el` shows (`[ 1, 2.5 ]`) as a range in `value`, the same numbers as
 * written (`1, 2.50`): by the number it is in and the place there.
 */
function pickedNumbers(
	el: Element,
	picked: Range,
	value: string
): [number, number] {
	const written = value.split(', ');
	const placeOf = (node: Node, offset: number) => {
		const before = document.createRange();
		before.selectNodeContents(el);
		before.setEnd(node, offset);
		const parts = before
			.toString()
			.replace(/^\s*\[\s*/, '')
			.split(',');
		const n = Math.min(parts.length, written.length) - 1;
		const start = written.slice(0, n).join(', ').length + (n ? 2 : 0);
		const within =
			parts.length > written.length ? Infinity : parts[n].trim().length;
		return start + Math.min(within, written[n].length);
	};
	const start = placeOf(picked.startContainer, picked.startOffset);
	return el.contains(picked.endContainer)
		? [start, placeOf(picked.endContainer, picked.endOffset)]
		: [start, start];
}
