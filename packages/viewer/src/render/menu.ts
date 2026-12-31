import type { Component } from 'svelte';
import type { SVGAttributes } from 'svelte/elements';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import IconCopy from '~icons/lucide/copy';
import IconDownload from '~icons/lucide/download';
import { wrapIndex } from './clamp';
import type { FieldKind } from './field-kinds';
import { canSave } from './download';
import { focusedNear } from './shadow';
import { plainKey } from './typing';

/** Finds the menu's enabled items, and where the keyboard is among them; the index is -1 when it is on none. */
export function menuCursor(
	e: KeyboardEvent & { currentTarget: HTMLElement },
	selector: string
): { list: HTMLElement[]; index: number } {
	const list = [...e.currentTarget.querySelectorAll<HTMLElement>(selector)];
	return { list, index: list.findIndex((b) => b === focusedNear(b)) };
}

/**
 * Moves focus among the menu's enabled items as a menu's keys do: Down and Up to the next or
 * previous, round the ends; Home and End to the first or last. Up from the menu itself (opened with
 * the mouse) starts at the end. With `across`, Right and Left move as Down and Up do, for a menu
 * with rows of choices. Returns whether it took the key.
 */
export function menuKey(
	e: KeyboardEvent & { currentTarget: HTMLElement },
	selector: string,
	across = false
): boolean {
	if (!plainKey(e)) return false;
	const key = across
		? ({ ArrowRight: 'ArrowDown', ArrowLeft: 'ArrowUp' }[e.key] ?? e.key)
		: e.key;
	// The menu comes from the event: Esc may already have closed it and unbound any reference.
	const { list, index } = menuCursor(e, selector);
	const to = {
		ArrowDown: index + 1,
		ArrowUp: Math.max(index, 0) - 1,
		Home: 0,
		End: list.length - 1
	}[key];
	if (to === undefined) return false;
	e.preventDefault();
	if (list.length) list[wrapIndex(to, list.length)].focus();
	return true;
}

/** Describes a line of ContextMenu. */
export type MenuItem =
	| {
			label: string;
			onclick: () => void;
			disabled?: boolean;
			/** Shows before the label, e.g. a `~icons/lucide/*` component: a host's command on a row. */
			icon?: Component<SVGAttributes<SVGSVGElement>>;
			/** Shows a check mark slot; `true` draws the mark. */
			checked?: boolean;
			/** Says the checked lines are one choice among them: the menu opens from the keyboard on the chosen one. */
			radio?: boolean;
			/** Adds a muted line under the label: what picking it does, or why it can't be. */
			description?: string;
			/** Keeps the check mark's place empty, lining an item that isn't a toggle up with toggles beside it. */
			aligned?: boolean;
			/** Names the key that does the same, shown beside the label: 'F2', 'Shift+Enter'. */
			shortcut?: string;
			/** Adds a short fact at the line's end, muted: what the item would change, '38 of 40'. */
			note?: string;
			/**
			 * Holds a character that picks the item while the menu is open, shown where a shortcut shows:
			 * '1'. See numbered.
			 */
			key?: string;
			/** Keep the menu open after clicking, for toggles. */
			keepOpen?: boolean;
			/** Adds a button at the end of the line, e.g. pulling a field up below the rows instead. */
			action?: MenuOption;
			/** Says what the line's column will be: calculated, or from a nested field. */
			mark?: {
				icon: Component<SVGAttributes<SVGSVGElement>>;
				label: string;
			};
	  }
	| { separator: true }
	| { heading: string }
	/** Explains the lines above it, muted: what picking one of them does elsewhere. */
	| { hint: string }
	/**
	 * Says what the menu is about, e.g. the column, named once at the top; `actions` as icons beside
	 * it. `kind` draws the icon of the kind of value it holds before it, `subtitle` a line under it
	 * saying what it was read as ("Identifier · All 8 values are unique"). `description` is what the data's
	 * options or schema say it means, shown in full: a finger has no other way to read it.
	 */
	| {
			title: string;
			actions?: MenuOption[];
			kind?: FieldKind;
			subtitle?: string;
			description?: string;
	  }
	/** Holds one line of choices: `Sort [Ascending] [Descending] [Clear]`. Wraps when long. */
	| {
			label: string;
			options: MenuOption[];
			/** Adds a line under the choices, e.g. why some are off. */
			note?: string;
			/** Says a pick by itself where the group is closed: `kg`, not `Weight kg`. */
			brief?: boolean;
			/** Adds a field after the choices, for a value none of them offers. */
			input?: MenuInput;
	  }
	/** Holds a group that opens in place, an accordion inside the menu instead of a submenu. */
	| {
			group: string;
			/** Identifies the group, unique across the menu, for remembering whether it is open. */
			key: string;
			items: MenuItem[];
			/** Says what the data leaves open that the group settles, for its line while nothing is picked: it starts open. */
			asks?: string;
	  };

/**
 * Gives the items that have no shortcut of their own the keys 1 to 9, in order: in the open menu,
 * pressing one picks its item. A menu of choices of one kind (formats to copy in) reads quickest so.
 */
export function numbered(items: MenuItem[]): MenuItem[] {
	let n = 0;
	return items.map((item) =>
		'onclick' in item && !item.shortcut && !item.key && n < 9
			? { ...item, key: String(++n) }
			: item
	);
}

/** Returns a right-click's place, for PointerMenu: the browser's own menu doesn't open. */
export function openAt(e: MouseEvent): { x: number; y: number } {
	e.preventDefault();
	return { x: e.clientX, y: e.clientY };
}

/** Builds a menu line taking a chart or drawing along: `{label}: Copy · Download`, only Copy where the page can't save. */
export function takeAlong(
	label: string,
	copy: () => void,
	download: () => void
): MenuItem {
	return {
		label,
		options: [
			{
				label: t('common.copy'),
				icon: IconCopy,
				onclick: copy
			},
			...(canSave()
				? [
						{
							label: t('menu.download'),
							icon: IconDownload,
							onclick: download
						}
					]
				: [])
		]
	};
}

/** Describes a text field in a line of choices: what it holds, and what to do with what is typed. */
export interface MenuInput {
	/** Names the field to a screen reader. */
	label: string;
	value: string;
	placeholder?: string;
	title?: string;
	/** Takes what was typed, on Enter or on leaving the field. */
	onchange: (text: string) => void;
}

export interface MenuOption {
	label: string;
	/** Shows before the label, e.g. a `~icons/lucide/*` component. */
	icon?: Component<SVGAttributes<SVGSVGElement>>;
	onclick: () => void;
	/** Marks the current choice, highlighted. */
	checked?: boolean;
	disabled?: boolean;
	title?: string;
	/** Keeps the menu open after the choice, for one that changes what the lines below offer. */
	keepOpen?: boolean;
	/** Shows the icon alone; the label stays its accessible name and, without a title, its tooltip. */
	iconOnly?: boolean;
}
