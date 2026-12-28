// Opens a markdown file's paragraphs, headings and lists for editing in their place while Edit
// is on: a click (or Enter on one in focus) puts its markdown in a field where it was (ProseField),
// the cursor where it was clicked; a list opens whole, the cursor in the item clicked, or in a new one at its end
// from Add item under it (ListTools), beside Delete done items. A task's box takes a click, ticked or cleared in the text. After each element, a place to add text (InsertGap).
import type { Path } from '@arbitrary-ui/core/infer/aui';
import { flushSync, mount, unmount } from 'svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { samePath, type EditableParts, type ValueEditing } from '../context';
import { addTooltip, sayAt } from '../tooltip.svelte.ts';
import { liveWrites } from '../as-typed';
import { inBackground } from '../in-background';
import ProseField from './ProseField.svelte';
import InsertGap from './InsertGap.svelte';
import { keepKeyboard, keyboardPlace, letKeyboardGo } from './keyboard-back';
import { caretInItem, caretOf, textAt, type ShownText } from './clicked-text';
import { topInView } from './hold-still';
import { withNewItem, withoutDone } from './list-keys';
import ListTools from './ListTools.svelte';
import { claimDrafts, keepDraft, openNext } from './kept-drafts';
import { boxAt } from './task-boxes';
import { takeFocus } from '../take-focus';
import { whenFree } from '../when-free';

/**
 * Holds what is typed in a field (ProseField), where its caret is, whether it has the keyboard, and
 * whether it is writing it or done with it.
 */
export interface Draft {
	text: string;
	caret: number;
	/** Holds the other end of what is selected; unset, nothing is. */
	anchor?: number;
	focused: boolean;
	busy: boolean;
	/** Holds the text as last saved with the field still open (Ctrl+S). */
	saved?: string;
	/** Holds the text as last written while it was typed, not saved yet (as-typed.ts), and what it was before that. */
	live?: string;
	base?: string;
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
				'section[data-footnotes], .au-prose-field, .au-prose-insert, .au-list-tools'
			)
	);

/**
 * Gives the styles that make a field's box the one `el` has: its margins and corners, and the room a heading
 * keeps under its text for its rule.
 */
function boxOf(el: HTMLElement): string {
	const s = getComputedStyle(el);
	const under = el.matches('h1, h2, h3, h4, h5, h6')
		? `calc(${s.paddingBlockEnd} + ${s.borderBlockEndWidth})`
		: '0';
	return `margin-block: ${s.marginBlockStart} ${s.marginBlockEnd}; padding-block-end: ${under}; border-radius: ${s.borderRadius}`;
}

/** Matches what a click works by itself inside an element: its buttons, a summary, a field. */
export const OWN_CLICK =
	'button, input, select, textarea, summary, label, audio, video';

/**
 * Holds what stays where it is as a field opens: a place in its text (`at`), or the end of that (`end`), else the
 * field's top. `y` is where that is from the window's top.
 */
export interface Still {
	y: number;
	at?: number;
	end?: boolean;
}

/**
 * Says where Edit is on a press on a task's box, while it is off: the boxes of a markdown file's text block
 * at `path` that could be ticked. They stay disabled, and a disabled box hears no press: the text around it does.
 * Gives the way to undo it.
 */
export function sayBoxesOff(
	node: HTMLElement,
	path: Path,
	canEdit: EditableParts
) {
	const boxes = textParts(node)
		.filter((_, i) => canEdit.prose([...path, i]) !== undefined)
		.flatMap((el) => [
			...el.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
		]);
	for (const box of boxes) box.style.pointerEvents = 'none';
	// Empty: what is said at a box shows there.
	const tips = boxes.map((box) => addTooltip(box, undefined));
	const click = (e: PointerEvent) => {
		const box = boxAt(boxes, e);
		if (box)
			sayAt(
				box,
				t(e.pointerType === 'touch' ? 'table.editOffTouch' : 'table.editOff')
			);
	};
	node.addEventListener('click', click);
	return () => {
		node.removeEventListener('click', click);
		for (const box of boxes) box.style.pointerEvents = '';
		for (const tip of tips) tip.destroy();
	};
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
	/** Holds what is under each list: Add item. */
	const tools = marked
		.filter(({ el }) => el.matches('ul, ol'))
		.map((m) =>
			mount(ListTools, {
				target: node,
				anchor: m.el.nextSibling ?? undefined,
				props: {
					onadd: () => start(m, undefined, true),
					ondeletedone:
						withoutDone(edit.prose(m.at) ?? '') === undefined
							? undefined
							: () => deleteDone(m)
				},
				context
			})
		);
	interface Open {
		field: Record<string, unknown>;
		el: HTMLElement;
		at: Path;
		/** Holds the element's markdown when the field first opened. */
		was: string;
		/** Holds the editing it opened with, which `at` is a path of. */
		from: ValueEditing;
		draft: Draft;
	}
	/** Holds the open fields: one, and beside it any whose text the host still has to answer for, or refused. */
	const opens = new Set<Open>();

	const close = (o: Open, focus: boolean) => {
		if (!opens.delete(o)) return;
		o.el.hidden = false;
		inBackground(unmount(o.field));
		if (focus) takeFocus(o.el, { preventScroll: true });
	};

	/**
	 * Finds where in a list's markdown a place in its text is: in its item, found after the items before it,
	 * so a word that every item holds lands in the right one.
	 */
	const listCaret = (
		list: HTMLElement,
		at: Path,
		source: string,
		clicked: ShownText
	) => {
		const li = [...list.children].find(
			(c) => c instanceof HTMLLIElement && c.contains(clicked.node)
		);
		if (!(li instanceof HTMLLIElement)) return undefined;
		let from = 0;
		for (let j = 0; ; j++) {
			const item = edit.prose([...at, j]);
			if (item === undefined) return undefined;
			const start = source.indexOf(item, from);
			if (start < 0) return undefined;
			if (list.children[j] === li)
				return start + caretInItem(li, item, clicked);
			from = start + item.length;
		}
	};

	const start = (
		{ el, at }: { el: HTMLElement; at: Path },
		click?: { x: number; y: number },
		adds = false
	) => {
		const source = edit.prose(at);
		if (source === undefined) return;
		const clicked = click && textAt(el, click.x, click.y);
		const inList =
			clicked && el.matches('ul, ol')
				? listCaret(el, at, source, clicked)
				: undefined;
		const caret = inList ?? caretOf(el, source, clicked);
		const added = adds ? withNewItem(source) : undefined;
		const draft = {
			text: added?.text ?? source,
			caret: added?.head ?? caret,
			busy: false,
			focused: true
		};
		const from = edit.started();
		const { top, bottom } = el.getBoundingClientRect();
		// The end stays where a new item goes under it.
		let still: Still = { at: source.length, y: bottom, end: true };
		if (topInView(el)) still = { y: top };
		else if (clicked) still = { at: caret, y: clicked.top };
		if (edit.typing)
			openNext(edit, {
				kind: 'part',
				edit: from,
				at,
				draft,
				adds,
				typed: false,
				still
			});
		else openField({ el, at, was: source, from, draft }, still);
	};

	/** Puts the field in place of the element, holding `draft`: what is typed, or the element's markdown. */
	const openField = (place: Omit<Open, 'field'>, still?: Still) => {
		const { el, at, was: source, from, draft } = place;
		// The field takes the element's space, so nothing below it moves as it opens.
		const shape = boxOf(el);
		const field = mount(ProseField, {
			target: node,
			anchor: el,
			props: {
				source,
				caret: draft.caret,
				draft,
				focus: draft.focused,
				still,
				shape,
				save: (to: string) => {
					// Left by a click elsewhere, the field lost the keyboard to that.
					if (draft.focused) keepKeyboard(edit, { from, at });
					else letKeyboardGo(edit);
					return from.writeProse(at, to);
				},
				asTyped: liveWrites(from, (to: string) => from.writeProse(at, to)),
				onclose: (keyboard: boolean) => close(o, keyboard)
			},
			context
		});
		// Drawn at once, for the page to be held where it is.
		flushSync();
		// Only now: the editor measures the page while it is still empty. Without the element, the page would be
		// shorter then, and one scrolled to its end would jump up.
		el.hidden = true;
		const o: Open = { ...place, field };
		opens.add(o);
	};

	// The page rendered anew while a field was open (the file changed elsewhere): it opens again on
	// its element, wherever that is now, with what was typed.
	const unclaim = claimDrafts(edit, ({ kind, at, ...kept }, now) => {
		const here = marked.find((m) => samePath(m.at, now));
		const source = here && edit.prose(here.at);
		if (kind !== 'part' || !here || source === undefined) return false;
		// Nothing typed in it: it starts from the element as it is now.
		const added = kept.adds && !kept.typed ? withNewItem(source) : undefined;
		const text = added?.text ?? (kept.typed ? kept.draft.text : source);
		const caret = added?.head ?? kept.draft.caret;
		const draft = { ...kept.draft, text, caret, busy: false };
		for (const o of opens) if (o.el === here.el) close(o, false);
		openField(
			{ el: here.el, at, was: source, from: kept.edit, draft },
			kept.still
		);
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
		const from = edit.started();
		whenFree(edit, () => {
			keepKeyboard(edit, { from, at: m.at, box: n });
			inBackground(from.toggleTask(m.at, n));
		});
	};

	/** Deletes a list's done items as one change, of the list as it is once an open field has written. */
	const deleteDone = ({ at }: { at: Path }) => {
		const started = edit.started();
		whenFree(edit, () => {
			const from = edit.started();
			const now = started.now(at);
			if (!now) return;
			const left = withoutDone(from.prose(now) ?? '');
			if (left === undefined) return;
			keepKeyboard(edit, { from, at: now });
			inBackground(from.writeProse(now, left));
		});
	};

	const click = (e: MouseEvent) => {
		const target = e.target;
		if (!(target instanceof Element)) return;
		// A field's own clicks are the field's.
		if (target.closest('.au-prose-field')) return;
		const onBox = boxes.find((b) => b === target);
		const beside = !getSelection()?.toString() && !target.closest(OWN_CLICK);
		const box = onBox ?? (beside ? boxAt(boxes, e) : undefined);
		if (box) {
			e.preventDefault();
			// Beside it, the click gave the keyboard to the list.
			box.focus({ preventScroll: true });
			tick(box);
			return;
		}
		// Ctrl+click follows a link, as an editor's does; a selection being made is reading.
		if (e.ctrlKey || e.metaKey || e.button !== 0) return;
		if (!getSelection()?.isCollapsed || target.closest(OWN_CLICK)) return;
		const m = markedAt(target);
		if (!m) return;
		e.preventDefault();
		start(m, { x: e.clientX, y: e.clientY });
	};
	const keydown = (e: KeyboardEvent) => {
		if (e.key !== 'Enter' || e.ctrlKey || e.metaKey || e.altKey) return;
		const m = marked.find((x) => x.el === e.target);
		if (!m) return;
		e.preventDefault();
		start(m);
	};

	const place = keyboardPlace(edit, node);
	// An item put down beside a list is part of it now, and there may be nothing after that.
	const back =
		place && samePath(place.at.slice(0, -1), path)
			? (marked.find((m) => samePath(m.at, place.at)) ?? marked.at(-1))?.el
			: undefined;
	const box =
		place?.box === undefined
			? undefined
			: back?.querySelectorAll<HTMLElement>('input[type="checkbox"]')[
					place.box
				];
	const next = box ?? back;
	if (next) takeFocus(next, { preventScroll: true });

	node.addEventListener('click', click);
	node.addEventListener('keydown', keydown);
	return () => {
		// Typed and not yet written, or about to be typed in: kept for the field to open again once the page is
		// rendered anew.
		unclaim();
		for (const o of opens) {
			const typed = o.draft.text !== (o.draft.saved ?? o.draft.base ?? o.was);
			if (!o.draft.busy && (typed || o.draft.focused))
				keepDraft(edit, {
					kind: 'part',
					typed,
					edit: o.from,
					at: o.at,
					// As it is now: the field's own is marked busy below.
					draft: { ...o.draft }
				});
			// Its unmounting blurs it: that mustn't write.
			o.draft.busy = true;
			close(o, false);
		}
		node.removeEventListener('click', click);
		node.removeEventListener('keydown', keydown);
		for (const { el } of marked) {
			el.classList.remove('au-prose-editable');
			if (el.tabIndex === 0) el.removeAttribute('tabindex');
		}
		for (const box of boxes) box.disabled = true;
		for (const x of [...gaps, ...tools]) inBackground(unmount(x));
	};
}
