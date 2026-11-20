// Runs a host's commands on a table's or tiles' row: the same list fills the row's menu, answers
// the keys pressed while the row has focus, and runs on a click on the row's link. The viewer does
// the mechanics; what a command means is the host's (rename the file a row names).
import type { Path } from '@arbitrary-ui/core/infer/hints';
import type { MenuItem } from './menu';

/** Describes one thing a host can do with a row. */
export interface RowCommand {
	label: string;
	/**
	 * Names the key that runs it while the row has focus, modifiers first: 'F2', 'Delete', 'Enter',
	 * 'Shift+Enter'. The Enter command is also what a click on the row's link does; Shift+Enter
	 * what a Shift-click does.
	 */
	key?: string;
	run(): void;
}

/** Lists what a host can do with the row at `path` (`[3]`, `["orders", 3]`). None, nothing is added. */
export type RowCommands = (path: Path) => RowCommand[];

/**
 * Lists what a host can do with several rows picked at once (`[[3], [5]]`): in the table's selection
 * bar, and on their keys while rows are picked. One command for them all, so a delete asks once.
 */
export type PickedCommands = (paths: Path[]) => RowCommand[];

/**
 * Lists the keys the table and tiles keep for themselves (moving, menus, selecting, leaving): a host
 * command naming one is left off it, and the console says so once (keyFor).
 */
const RESERVED = new Set([
	'ArrowUp',
	'ArrowDown',
	'ArrowLeft',
	'ArrowRight',
	'Home',
	'End',
	'PageUp',
	'PageDown',
	'Tab',
	'Shift+Tab',
	'Escape',
	' ',
	'ContextMenu',
	'Shift+F10',
	'Ctrl+a',
	'Ctrl+A',
	'Ctrl+f',
	'Ctrl+F'
]);

/** Names the key an event pressed as a command names it: `Ctrl+Shift+Delete`. Cmd counts as Ctrl. */
export function keyOf(e: KeyboardEvent | MouseEvent, key: string): string {
	return [
		(e.ctrlKey || e.metaKey) && 'Ctrl',
		e.altKey && 'Alt',
		e.shiftKey && 'Shift',
		key
	]
		.filter(Boolean)
		.join('+');
}

/** Remembers the keys a host was told it can't have, so each is said once; not state. */
const warned = new Set<string>();

/**
 * Returns the key a command runs on: none for one the viewer keeps, which the host that named it
 * hears about once in the console (only a host's code names keys, never the data).
 */
function keyFor(c: RowCommand): string | undefined {
	if (!c.key || !RESERVED.has(c.key)) return c.key;
	if (!warned.has(c.key)) {
		warned.add(c.key);
		console.warn(
			`Arbitrary UI: the row command "${c.label}" is left off ${JSON.stringify(c.key)}: the table keeps that key for itself.`
		);
	}
	return undefined;
}

/** Finds the command a key runs, never one on a key the viewer keeps. */
const commandOn = (commands: readonly RowCommand[], key: string) =>
	commands.find((c) => keyFor(c) === key);

/** Tells whether the key went to something that takes typing, where a row's keys mustn't act. */
const typingIn = (target: EventTarget | null) =>
	target instanceof HTMLElement
	&& (target.isContentEditable
		|| target.matches(
			'input, textarea, select, [role=menu] *, [role=dialog] *'
		));

/** Runs the command the key names, if the row has one; true when it ran (the key is then used up). */
export function runKey(e: KeyboardEvent, commands: readonly RowCommand[]) {
	if (e.defaultPrevented || typingIn(e.target)) return false;
	const c = commandOn(commands, keyOf(e, e.key));
	if (!c) return false;
	e.preventDefault();
	e.stopPropagation();
	c.run();
	return true;
}

/**
 * Runs, for a click on a link in the row, the command its Enter would with the same keys held; true
 * when it ran, and the link doesn't open as a link.
 */
export function runClick(e: MouseEvent, commands: readonly RowCommand[]) {
	if (e.button !== 0 || !(e.target instanceof Element)) return false;
	if (!e.target.closest('a[href]')) return false;
	const c = commandOn(commands, keyOf(e, 'Enter'));
	if (!c) return false;
	e.preventDefault();
	e.stopPropagation();
	c.run();
	return true;
}

/** Builds the row's menu lines from its commands, each with its key beside it. */
export const commandItems = (commands: readonly RowCommand[]): MenuItem[] =>
	commands.map((c) => {
		const shortcut = keyFor(c);
		return {
			label: c.label,
			onclick: () => c.run(),
			...(shortcut && { shortcut })
		};
	});
