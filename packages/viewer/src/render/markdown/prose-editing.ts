// Opens a markdown file's paragraphs, headings and lists for editing in their place while Edit values
// is on: a click (or Enter on one in focus) puts its markdown in a field where it was (ProseField).
import type { Path } from '@arbitrary-ui/core/infer/aui';
import { mount, unmount } from 'svelte';
import type { ValueEditing } from '../context';
import { inBackground } from '../in-background';
import ProseField from './ProseField.svelte';

/** Lists a rendered text block's top-level elements, as the file's layout numbers them: footnotes aside. */
export const textParts = (node: HTMLElement) =>
	[...node.children].filter(
		(el): el is HTMLElement =>
			el instanceof HTMLElement && !el.matches('section[data-footnotes]')
	);

/** Matches what a click works by itself inside an element: its buttons, a summary, a field. */
const OWN_CLICK =
	'button, input, select, textarea, summary, label, audio, video';

/** Gives how many characters of `el`'s text come before the point clicked, or undefined where it can't be told. */
function shownOffset(el: HTMLElement, x: number, y: number) {
	const root = el.getRootNode();
	const shadow = root instanceof ShadowRoot ? [root] : [];
	const at = document.caretPositionFromPoint?.(x, y, { shadowRoots: shadow });
	if (!at || !el.contains(at.offsetNode)) return undefined;
	const r = document.createRange();
	r.setStart(el, 0);
	r.setEnd(at.offsetNode, at.offset);
	return r.toString().length;
}

/**
 * Finds where in the markdown the text before the click ends: the longest run of the last few
 * characters shown that the markdown holds once markup is between words, else its end.
 */
export function caretIn(source: string, shown: string, offset?: number) {
	if (offset === undefined) return source.length;
	for (let n = Math.min(16, offset); n > 0; n--) {
		const run = shown.slice(offset - n, offset);
		const at = source.indexOf(run);
		if (at >= 0) return at + n;
	}
	return 0;
}

/**
 * Makes the elements of a markdown file's text block at `path` (`['blocks', 0, 'text']`) editable:
 * each one the host can change takes a click or Enter. Gives the way to undo it.
 */
export function proseEditing(
	node: HTMLElement,
	path: Path,
	edit: ValueEditing,
	context: Map<unknown, unknown>
) {
	const partPath = (el: HTMLElement) => {
		const i = textParts(node).indexOf(el);
		return i < 0 ? undefined : [...path, i];
	};
	const marked: HTMLElement[] = [];
	for (const el of textParts(node)) {
		const at = partPath(el);
		if (!at || edit.prose(at) === undefined) continue;
		el.classList.add('au-prose-editable');
		if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
		marked.push(el);
	}
	let open: { field: Record<string, unknown>; el: HTMLElement } | undefined;

	const close = (focus: boolean) => {
		if (!open) return;
		const { field, el } = open;
		open = undefined;
		el.hidden = false;
		inBackground(unmount(field));
		if (focus) el.focus({ preventScroll: true });
	};

	const start = (el: HTMLElement, offset?: number) => {
		const at = partPath(el);
		const source = at && edit.prose(at);
		if (!at || source === undefined) return;
		close(false);
		const field = mount(ProseField, {
			target: node,
			anchor: el,
			props: {
				source,
				caret: caretIn(source, el.textContent ?? '', offset),
				save: (to: string) => edit.writeProse(at, to),
				onclose: () => close(true)
			},
			context
		});
		el.hidden = true;
		open = { field, el };
	};

	const editable = (target: EventTarget | null) => {
		if (!(target instanceof Element)) return undefined;
		const el = marked.find((m) => m.contains(target));
		return el && !target.closest(OWN_CLICK) ? el : undefined;
	};

	const click = (e: MouseEvent) => {
		// Ctrl+click follows a link, as an editor's does; a selection being made is reading.
		if (e.ctrlKey || e.metaKey || e.button !== 0) return;
		if (!getSelection()?.isCollapsed) return;
		const el = editable(e.target);
		if (!el) return;
		e.preventDefault();
		start(el, shownOffset(el, e.clientX, e.clientY));
	};
	const keydown = (e: KeyboardEvent) => {
		if (e.key !== 'Enter' || e.ctrlKey || e.metaKey || e.altKey) return;
		const el = marked.find((m) => m === e.target);
		if (!el) return;
		e.preventDefault();
		start(el);
	};

	node.addEventListener('click', click);
	node.addEventListener('keydown', keydown);
	return () => {
		close(false);
		node.removeEventListener('click', click);
		node.removeEventListener('keydown', keydown);
		for (const el of marked) {
			el.classList.remove('au-prose-editable');
			if (el.tabIndex === 0) el.removeAttribute('tabindex');
		}
	};
}
