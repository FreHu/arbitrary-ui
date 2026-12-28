// Runs a host's commands on a table's or tiles' row: the same list fills the row's menu, answers
// the keys pressed while the row has focus, and runs on a click on the row's link. The viewer does
// the mechanics; what a command means is the host's (rename the file a row names).
import { stringify } from '@arbitrary-ui/core/infer/json';
import type { Component } from 'svelte';
import type { SVGAttributes } from 'svelte/elements';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import type { LiveWrites } from '../as-typed';
import type { MenuItem } from '../menu';
import { eventTarget, typingIn } from '../typing';

/** Describes one thing a host can do with a row. */
export interface RowCommand {
	label: string;
	/** Shows before the label in the menu, e.g. a `~icons/lucide/*` component. */
	icon?: Component<SVGAttributes<SVGSVGElement>>;
	/**
	 * Names the key that runs it while the row has focus, modifiers first: 'F2', 'Delete', 'Enter',
	 * 'Shift+Enter'. The Enter command is also what a click on the row's link does; Shift+Enter
	 * what a Shift-click does. A Ctrl-click runs Ctrl+Enter's, else the one without Ctrl.
	 */
	key?: string;
	/** Does it. A command with `edit` instead turns the row's name into a field. */
	run?(): void;
	/** Turns a cell of the row into a field to change it in place: a file renamed where it shows. */
	edit?: RowEdit;
}

/**
 * Says how a field closed: `stay` (Esc, or Enter in a field not over a cell), `away` (focus went
 * elsewhere), or, from a field that changes a value, where the keys asked to go next: a row `down` or
 * `up` (Enter, Shift+Enter in a table's cell), the `next` or `previous` value (Tab, Shift+Tab).
 */
export type FieldClose = 'stay' | 'away' | 'down' | 'up' | 'next' | 'previous';

/** Describes a row's cell turned into a field: which, what it starts as, what saving does. */
export interface RowEdit {
	/** Names the column (a tile's: its title field) whose cell becomes the field. */
	column: string;
	value: string;
	/** Names the field to a screen reader: "New name for “orders.json”". */
	label: string;
	/** Selects this much of the value as the field opens, [start, end]: a file's name without its extension. */
	select?: [number, number];
	/**
	 * Lays the field over the table cell it is in, whose content stays under it: the column neither
	 * widens nor narrows. The field is as wide as its value, and reaches past the cell for a longer
	 * one. Enter then moves down a row and Tab to the next cell (see FieldClose).
	 */
	over?: boolean;
	/**
	 * Puts the field in the row below the cell, for a long text or one with line breaks: as wide as that
	 * row and as tall as the text. Its keys are `over`'s, and Alt+Enter starts a new line.
	 */
	below?: boolean;
	/**
	 * Puts the field in the value's place, beside its label: an object's field, a list's item, a card's.
	 * Enter writes the value and stays there, Tab goes on to the next one. With `below`, a long text's.
	 */
	among?: boolean;
	/** Puts the field in a column's heading, for its name in the file: Tab writes it as Enter does. */
	heading?: boolean;
	/** Says under the field what it changes, where that isn't plain. */
	hint?: string;
	/**
	 * Holds the value as written in the file, where the field starts with it in the reader's spelling (a
	 * day as `7/12/2026` for `2026-07-12T08:00:00Z`): F2 swaps the field to this, and what is typed is
	 * then saved by its `save`, as typed.
	 */
	asWritten?: {
		value: string;
		save(value: string): Promise<string | undefined>;
	};
	/**
	 * Tells where the value the field is open on shows now (ValueEditing.now), for the field to stay on it when
	 * the text changes elsewhere; undefined where that can't be told. Unset for a field that changes no text.
	 */
	now?(): Path | undefined;
	/** Says the field holds a date or a number as written in the file, not the way the reader writes one, with no other to swap to. */
	raw?: boolean;
	/** Gives what to say once `typed` is saved, about what became of it; `plain`, it was typed as written in the file. */
	says?(typed: string, plain: boolean): string | undefined;
	/** Notes the field as open on the document (ValueEditing.opened). Unset for a field that changes no text. */
	opened?(finish: () => Promise<boolean>): () => void;
	/** Holds what is typed and where the caret is, for the field to go on with where it is drawn anew. */
	draft?: {
		value: string;
		plain: boolean;
		caret: [number, number];
		/** Says the field is being drawn elsewhere: its leaving the page mustn't write it. */
		moving?: boolean;
	};
	/**
	 * Holds the save on its way, for the field to end with where it is drawn anew meanwhile: the change may move its
	 * row, or take it out of view. Whoever shows the field then takes the answer (`taken`).
	 */
	saving?: {
		/** Holds what is being saved: the reader may have typed on since. */
		text: string;
		how: FieldClose;
		done: Promise<string | undefined>;
		taken?: boolean;
	};
	/** Holds what Ctrl+S saved with the field still open: what is typed next is told from it, and Esc goes back to it. */
	kept?: { text: string; plain: boolean };
	/** Holds what of the field's text the file has already: saved, or written as it was typed. */
	inFile?: { text: string; plain: boolean };
	/** Writes what is typed so far (`plain`: as written in the file); unset where the host takes a text only once it is done. */
	live?: LiveWrites<[value: string, plain: boolean]>;
	/** Saves what was typed; resolves to what's wrong with it, shown under the field, or undefined once done. */
	save(value: string): Promise<string | undefined>;
}

/** Runs a command, or starts its edit where the view shows the field (`onEdit`). */
const perform = (c: RowCommand, onEdit?: (edit: RowEdit) => void) =>
	c.edit ? onEdit?.(c.edit) : c.run?.();

/** Lists what a host can do with the row at `path` (`[3]`, `["orders", 3]`). None, nothing is added. */
export type RowCommands = (path: Path) => RowCommand[];

/**
 * Lists what a host can do with a group line of the table at `tablePath` shown as a tree, by the key
 * segments the group stands for from the tree's root (`["docs", "guides"]`: a folder in a folder's
 * table). No key runs these, and none edits in place: the line has no cell to turn into a field.
 */
export type GroupCommands = (
	tablePath: Path,
	segments: string[]
) => RowCommand[];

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

/** Names the key an event pressed in a command's notation: `Ctrl+Shift+Delete`. Cmd counts as Ctrl. */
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
			`Arbitrary UI: the row command "${c.label}" is left off ${stringify(c.key)}: the table keeps that key for itself.`
		);
	}
	return undefined;
}

/** Finds the command a key runs, never one on a key the viewer keeps. */
const commandOn = (commands: readonly RowCommand[], key: string) =>
	commands.find((c) => keyFor(c) === key);

/** Tells whether the key went to typing or to a menu or dialog, where a row's keys mustn't act. */
function notRows(e: Event) {
	const target = eventTarget(e);
	return (
		typingIn(e)
		|| (target instanceof Element
			&& target.matches('[role=menu] *, [role=dialog] *'))
	);
}

/**
 * Runs the command the key names, if the row has one; true when it ran (the key is then used up).
 * A Ctrl+Enter the row has no command of its own for runs what Enter would, as a Ctrl-click does.
 */
export function runKey(
	e: KeyboardEvent,
	commands: readonly RowCommand[],
	onEdit?: (edit: RowEdit) => void
) {
	if (e.defaultPrevented || notRows(e)) return false;
	const key = keyOf(e, e.key);
	const c =
		commandOn(commands, key)
		?? (e.key === 'Enter'
			? commandOn(commands, key.replace(/^Ctrl\+/, ''))
			: undefined);
	if (!c) return false;
	e.preventDefault();
	e.stopPropagation();
	perform(c, onEdit);
	return true;
}

/**
 * Runs, for a click on a link in the row, the command its Enter would with the same keys held; true
 * when it ran, and the link doesn't open as a link. A middle click (`auxclick`) does the same, and so
 * does a Ctrl- or Cmd-click the row has no command of its own for: the link's address is the host's
 * name for the row, not a page a new tab could show.
 */
export function runClick(
	e: MouseEvent,
	commands: readonly RowCommand[],
	onEdit?: (edit: RowEdit) => void
) {
	if (e.button > 1 || !(e.target instanceof Element)) return false;
	if (!e.target.closest('a[href]')) return false;
	const key = keyOf(e, 'Enter');
	const c =
		commandOn(commands, key) ?? commandOn(commands, key.replace(/^Ctrl\+/, ''));
	if (!c) return false;
	e.preventDefault();
	e.stopPropagation();
	perform(c, onEdit);
	return true;
}

/** Builds the row's menu lines from its commands, each with its key beside it; an edit opens where `onEdit` shows it. */
export const commandItems = (
	commands: readonly RowCommand[],
	onEdit?: (edit: RowEdit) => void
): MenuItem[] =>
	commands.map((c) => {
		const shortcut = keyFor(c);
		return {
			label: c.label,
			onclick: () => perform(c, onEdit),
			...(c.icon && { icon: c.icon }),
			...(shortcut && { shortcut })
		};
	});

/** Lists what a host can do with the row `key` of the table or tiles at `path`; none when it offers no commands. */
export const commandsOn = (
	rowCommands: RowCommands | undefined,
	path: Path,
	key: Path[number]
): RowCommand[] => rowCommands?.([...path, key]) ?? [];

/**
 * Builds the menu of the right-clicked row `key`: the picked rows' commands when it is one of several
 * picked and the host offers some, else its own (`own`).
 */
export function rowMenuItems<R extends { key: Path[number] }>(
	key: Path[number],
	picked: readonly R[],
	several: (picked: readonly R[]) => RowCommand[],
	own: () => MenuItem[]
): MenuItem[] {
	const among =
		picked.length > 1 && picked.some((r) => String(r.key) === String(key));
	const commands = among ? several(picked) : [];
	return commands.length ? commandItems(commands) : own();
}

/** Lists what a host can do with several rows picked together; none when nothing is picked or it offers none. */
export const pickedOn = (
	pickedCommands: PickedCommands | undefined,
	path: Path,
	picked: readonly { key: Path[number] }[]
): RowCommand[] =>
	picked.length
		? (pickedCommands?.(picked.map((r) => [...path, r.key])) ?? [])
		: [];
