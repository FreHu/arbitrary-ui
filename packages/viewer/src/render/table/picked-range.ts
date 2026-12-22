/**
 * Finds what the reader picked in the text `shown` holds (the word a double-click selected, the place a
 * click put the caret) as a range in `value`, for a field that opens on it to start there. Undefined
 * where nothing is picked in it, or where it shows something else than the value's own start.
 */
export function pickedRange(
	shown: Element | undefined,
	value: string
): [number, number] | undefined {
	const el = shown?.querySelector('.au-text');
	if (!el) return undefined;
	const root = el.getRootNode() as Document & {
		getSelection?: () => Selection | null;
	};
	const picked = (root.getSelection?.() ?? getSelection())?.rangeCount
		? (root.getSelection?.() ?? getSelection())!.getRangeAt(0)
		: undefined;
	if (!picked || !el.contains(picked.startContainer)) return undefined;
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
