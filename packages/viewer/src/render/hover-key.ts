// Lets a key act on what the pointer rests on, for something a click would do something else to: F2 over a
// column's heading names it, where a click sorts by it.
import { typingIn } from './typing';

/** Lists the keys that say nothing of where the reader is working. */
const HELD = new Set(['Shift', 'Control', 'Alt', 'Meta']);

/**
 * Runs `act` when `key` is pressed while the mouse is over the element, wherever the keyboard is; `act` says whether
 * it took it. Another key pressed since the mouse last moved means that the reader went on by keyboard: the key is
 * then left to what has the keyboard, as it is while typing and in a menu or a dialog.
 */
export function hoverKey(key: string, act: () => boolean) {
	return (node: HTMLElement) => {
		let pointed = false;
		const down = (e: KeyboardEvent) => {
			if (e.key !== key) {
				if (!HELD.has(e.key)) pointed = false;
				return;
			}
			if (!pointed || e.defaultPrevented || typingIn(e)) return;
			if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
			if (
				e
					.composedPath()
					.some(
						(el) => el instanceof Element && el.matches('[role=menu], dialog')
					)
			)
				return;
			if (!act()) return;
			e.preventDefault();
			e.stopPropagation();
		};
		const move = (e: PointerEvent) => {
			if (e.pointerType === 'touch' || pointed) return;
			pointed = true;
			// First, before what has the keyboard: a table's F2 is for its own cell.
			window.addEventListener('keydown', down, true);
		};
		const leave = () => {
			pointed = false;
			window.removeEventListener('keydown', down, true);
		};
		node.addEventListener('pointermove', move);
		node.addEventListener('pointerleave', leave);
		return () => {
			leave();
			node.removeEventListener('pointermove', move);
			node.removeEventListener('pointerleave', leave);
		};
	};
}
