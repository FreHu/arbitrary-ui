import type { Component } from 'svelte';
import type { SVGAttributes } from 'svelte/elements';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import IconCopy from '~icons/lucide/copy';
import IconDownload from '~icons/lucide/download';
import { focusedNear } from './shadow';

/** The menu's enabled items, and where the keyboard is among them; -1 when it is on none. */
export function menuCursor(
	e: KeyboardEvent & { currentTarget: HTMLElement },
	selector: string
): { list: HTMLElement[]; index: number } {
	const list = [...e.currentTarget.querySelectorAll<HTMLElement>(selector)];
	return { list, index: list.findIndex((b) => b === focusedNear(b)) };
}

/** A line of ContextMenu. */
export type MenuItem =
	| {
			label: string;
			onclick: () => void;
			disabled?: boolean;
			/** Shows a check mark slot; `true` draws the mark. */
			checked?: boolean;
			/** Keep the menu open after clicking, for toggles. */
			keepOpen?: boolean;
			/** A button at the end of the line, e.g. pulling a field up below the rows instead. */
			action?: MenuOption;
			/** What the line's column will be: calculated, or from a nested field. */
			mark?: {
				icon: Component<SVGAttributes<SVGSVGElement>>;
				label: string;
			};
	  }
	| { separator: true }
	| { heading: string }
	/** What the menu is about, e.g. the column, named once at the top; `actions` as icons beside it. */
	| { title: string; actions?: MenuOption[] }
	/** One line of choices: `Sort [Ascending] [Descending] [Clear]`. Wraps when long. */
	| {
			label: string;
			options: MenuOption[];
			/** A line under the choices, e.g. why some are off. */
			note?: string;
	  }
	/** A group that opens in place, an accordion inside the menu instead of a submenu. */
	| {
			group: string;
			/** Unique across the menu, for remembering whether it is open. */
			key: string;
			items: MenuItem[];
	  };

/** A right-click's place, for PointerMenu: the browser's own menu doesn't open. */
export function openAt(e: MouseEvent): { x: number; y: number } {
	e.preventDefault();
	return { x: e.clientX, y: e.clientY };
}

/** A menu line taking a chart or drawing along: `{label}: Copy · Download`. */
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
			{
				label: t('menu.download'),
				icon: IconDownload,
				onclick: download
			}
		]
	};
}

export interface MenuOption {
	label: string;
	/** Drawn before the label, e.g. a `~icons/lucide/*` component. */
	icon?: Component<SVGAttributes<SVGSVGElement>>;
	onclick: () => void;
	/** The current choice, highlighted. */
	checked?: boolean;
	disabled?: boolean;
	title?: string;
}
