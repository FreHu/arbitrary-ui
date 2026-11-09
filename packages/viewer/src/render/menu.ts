import type { Component } from 'svelte';
import type { SVGAttributes } from 'svelte/elements';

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
	  };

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
