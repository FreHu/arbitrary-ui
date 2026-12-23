// Opens a markdown file's paragraphs, headings and lists for editing in their place while Edit values
// is on: a click (or Enter on one in focus) puts its markdown in a field where it was (ProseField),
// the cursor where it was clicked; a list opens whole, the cursor in the item clicked. A task's box
// takes a click, ticked or cleared in the text. After each element, a place to add text (InsertGap).
import type { Path } from '@arbitrary-ui/core/infer/aui';
import { mount, unmount } from 'svelte';
import { samePath, type ValueEditing } from '../context';
import { inBackground } from '../in-background';
import ProseField from './ProseField.svelte';
import InsertGap from './InsertGap.svelte';
import { claimDrafts, keepDraft } from './kept-drafts';

/**
 * Holds what is typed in a field (ProseField), where its caret is, whether it has the keyboard, and
 * whether it is writing it or done with it.
 */
export interface Draft {
	text: string;
	caret: number;
	focused: boolean;
	busy: boolean;
}

/**
 * Lists a rendered text block's top-level elements, as the file's layout numbers them: footnotes
 * aside, and what editing puts among them (an open field, the places to add text).
 */
export const textParts = (node: HTMLElement) =>
	[...node.children].filter(
		(el): el is HTMLElement =>
			el instanceof HTMLElement
			&& !el.matches(
				'section[data-footnotes], .au-prose-field, .au-prose-insert'
			)
	);

/** Matches what a click works by itself inside an element: its buttons, a summary, a field. */
export const OWN_CLICK =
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
	/** Holds what opens on a click, with the path that names it. */
	const marked: { el: HTMLElement; at: Path }[] = [];
	/** Holds the tasks' boxes made to take a click: the text renders them disabled. */
	const boxes: HTMLInputElement[] = [];
	for (const [i, el] of textParts(node).entries()) {
		const at = [...path, i];
		if (edit.prose(at) === undefined) continue;
		el.classList.add('au-prose-editable');
		if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
		marked.push({ el, at });
		for (const box of el.querySelectorAll<HTMLInputElement>(
			'input[type="checkbox"][disabled]'
		)) {
			box.disabled = false;
			boxes.push(box);
		}
	}
	/** Holds the places to add text, one after each element that opens (InsertGap). */
	const gaps = marked.map(({ el, at }) =>
		mount(InsertGap, {
			target: node,
			anchor: el.nextSibling ?? undefined,
			props: { after: at, edit },
			context
		})
	);
	let open:
		| {
				field: Record<string, unknown>;
				el: HTMLElement;
				at: Path;
				/** Holds the element's markdown when the field first opened. */
				was: string;
				/** Holds the editing it opened with, which `at` is a path of. */
				from: ValueEditing;
				draft: Draft;
		  }
		| undefined;

	const close = (focus: boolean) => {
		if (!open) return;
		const { field, el } = open;
		open = undefined;
		el.hidden = false;
		inBackground(unmount(field));
		if (focus) el.focus({ preventScroll: true });
	};

	/**
	 * Finds where in a list's markdown the click at `x`, `y` was: in the item clicked, found after the
	 * items before it, so a word that every item holds lands in the right one.
	 */
	const listCaret = (
		list: HTMLElement,
		at: Path,
		source: string,
		target: Element,
		x: number,
		y: number
	) => {
		const li = [...list.children].find(
			(c) => c instanceof HTMLLIElement && c.contains(target)
		);
		if (!(li instanceof HTMLLIElement)) return undefined;
		let from = 0;
		for (let j = 0; ; j++) {
			const item = edit.prose([...at, j]);
			if (item === undefined) return undefined;
			const start = source.indexOf(item, from);
			if (start < 0) return undefined;
			if (list.children[j] === li)
				return (
					start + caretIn(item, li.textContent ?? '', shownOffset(li, x, y))
				);
			from = start + item.length;
		}
	};

	const start = (
		{ el, at }: { el: HTMLElement; at: Path },
		click?: { target: Element; x: number; y: number }
	) => {
		const source = edit.prose(at);
		if (source === undefined) return;
		close(false);
		const inList =
			click
			&& el.matches('ul, ol')
			&& listCaret(el, at, source, click.target, click.x, click.y);
		const caret =
			typeof inList === 'number'
				? inList
				: caretIn(
						source,
						el.textContent ?? '',
						click && shownOffset(el, click.x, click.y)
					);
		const draft = { text: source, caret, busy: false, focused: true };
		const from = edit.started();
		open = {
			el,
			at,
			was: source,
			from,
			draft,
			field: mountField(el, source, caret, draft, (to) =>
				from.writeProse(at, to)
			)
		};
	};

	/** Puts the field in place of `el`, holding `draft` (what is typed) or the element's markdown. */
	const mountField = (
		el: HTMLElement,
		source: string,
		caret: number,
		draft: Draft,
		save: (to: string) => Promise<string | undefined>,
		focus = true
	) => {
		// The field takes the element's space, so nothing below it moves as it opens.
		const { marginBlockStart, marginBlockEnd } = getComputedStyle(el);
		el.hidden = true;
		const field = mount(ProseField, {
			target: node,
			anchor: el,
			props: {
				source,
				caret,
				draft,
				focus,
				save,
				onclose: close
			},
			context
		});
		const box = el.previousElementSibling;
		if (box instanceof HTMLElement && box.matches('.au-prose-field'))
			box.style.marginBlock = `${marginBlockStart} ${marginBlockEnd}`;
		return field;
	};

	// The page rendered anew while a field was open (the file changed elsewhere): it opens again on
	// its element, wherever that is now, with what was typed.
	const unclaim = claimDrafts(edit, ({ kind, at, ...kept }, now) => {
		const here = marked.find((m) => samePath(m.at, now));
		const source = here && edit.prose(here.at);
		if (kind !== 'part' || !here || source === undefined) return false;
		close(false);
		// Nothing typed in it: it starts from the element as it is now.
		const text = kept.typed ? kept.draft.text : source;
		const draft = { ...kept.draft, text, busy: false };
		const { el } = here;
		open = {
			el,
			at,
			was: source,
			from: kept.edit,
			draft,
			field: mountField(
				el,
				source,
				draft.caret,
				draft,
				(to) => kept.edit.writeProse(at, to),
				draft.focused
			)
		};
		return true;
	});

	/** Finds the element `target` is in. */
	const markedAt = (target: Element) =>
		marked.find((m) => m.el.contains(target));

	/** Ticks a task's box or clears it in the text, counted among its element's boxes; the page shows it once written. */
	const tick = (box: HTMLInputElement) => {
		const m = markedAt(box);
		if (!m) return;
		const n = [
			...m.el.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
		].indexOf(box);
		inBackground(edit.toggleTask(m.at, n));
	};

	const click = (e: MouseEvent) => {
		const target = e.target;
		if (!(target instanceof Element)) return;
		if (target instanceof HTMLInputElement && boxes.includes(target)) {
			e.preventDefault();
			tick(target);
			return;
		}
		// Ctrl+click follows a link, as an editor's does; a selection being made is reading.
		if (e.ctrlKey || e.metaKey || e.button !== 0) return;
		if (!getSelection()?.isCollapsed || target.closest(OWN_CLICK)) return;
		const m = markedAt(target);
		if (!m) return;
		e.preventDefault();
		start(m, { target, x: e.clientX, y: e.clientY });
	};
	const keydown = (e: KeyboardEvent) => {
		if (e.key !== 'Enter' || e.ctrlKey || e.metaKey || e.altKey) return;
		const m = marked.find((x) => x.el === e.target);
		if (!m) return;
		e.preventDefault();
		start(m);
	};

	node.addEventListener('click', click);
	node.addEventListener('keydown', keydown);
	return () => {
		// Typed and not yet written, or about to be typed in: kept for the field to open again once the page is
		// rendered anew.
		unclaim();
		const typed = open?.draft.text !== open?.was;
		if (open && !open.draft.busy && (typed || open.draft.focused))
			keepDraft(edit, {
				kind: 'part',
				typed,
				edit: open.from,
				at: open.at,
				// As it is now: the field's own is marked busy below.
				draft: { ...open.draft }
			});
		// Its unmounting blurs it: that mustn't write.
		if (open) open.draft.busy = true;
		close(false);
		node.removeEventListener('click', click);
		node.removeEventListener('keydown', keydown);
		for (const { el } of marked) {
			el.classList.remove('au-prose-editable');
			if (el.tabIndex === 0) el.removeAttribute('tabindex');
		}
		for (const box of boxes) box.disabled = true;
		for (const gap of gaps) inBackground(unmount(gap));
	};
}
