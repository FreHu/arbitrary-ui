// Holds the viewer's one side panel: the column list and the settings of the table you work with, or
// a field's settings. It docks beside the document when the viewer is wide enough for both, below it
// otherwise, and never moves the table's top-left corner. Tables and fields publish to it; Preview
// shows it.
import { createContext } from 'svelte';
import type { FieldKind } from './field-kinds';
import type { MenuItem } from './menu';
import type { FieldSettings } from './table/field-panel';

/**
 * Holds the narrowest viewer the panel sits beside the document in, in rem: the panel's 22, a gap,
 * and 30 of table, enough to read a few columns. Narrower, it goes below.
 */
export const PANEL_BESIDE_REM = 53;

/**
 * Sets how much of a table, its toolbar and first rows, must show above the panel docked below it,
 * in rem: with less, opening the panel scrolls the table up to its top.
 */
export const PANEL_ANCHOR_ROOM_REM = 8;

/** Describes a field's settings as the panel lays them out (see ColumnSettings). Only settingsPanel builds one. */
export interface SettingsPanel {
	column: string;
	title: string;
	/** Says what its settings apply to: "In every item of Orders". */
	subtitle?: string;
	kind: FieldKind | undefined;
	/** Renames the column (the `label` option); unset where nothing can save it. */
	label?: { value: string; set: (text: string) => void };
	/** Says what the column means (the `description` option); unset where nothing can save it. */
	description?: { value: string; set: (text: string) => void };
	sections: { heading?: string; items: MenuItem[] }[];
}

/** Describes one column in the panel's list. */
export interface PanelColumn {
	key: string;
	label: string;
	kind: FieldKind | undefined;
	shown: boolean;
	/** Marks the last column shown, which can't be hidden. */
	last: boolean;
	pinned?: 'start' | 'end';
	/** Marks a column shown on a line below each row, out of the columns. */
	detail: boolean;
	/** Tells whether it has settings to open (hasSettings). */
	settings: boolean;
}

/** Holds what a table, or a field, shows in the panel, and what the panel can do to it. */
export interface PanelSource {
	/** Names the table or field the panel is about. */
	title: string;
	/** Lists the table's columns in their order; unset for a field, which has none. */
	columns?: () => PanelColumn[];
	/** Shows or hides a column. */
	toggle?: (key: string) => void;
	/** Shows a column on a line below each row, or back among the columns. */
	toggleDetail?: (key: string) => void;
	/** Shows every column again, as columns; unset while none is hidden. */
	showAll?: () => (() => void) | undefined;
	/** Moves a column to sit at `to` among the columns listed. */
	move?: (key: string, to: number) => void;
	/** Opens a column's settings below the list. */
	select?: (key: string) => void;
	/** Describes the column, or the field, whose settings are open; undefined while none is. */
	settings: () => FieldSettings | undefined;
	/** Closes the column's settings, leaving the list. */
	closeSettings: () => void;
}

/** Holds the panel: whether it shows, and the table or field it shows. */
export class SidePanel {
	/** Holds what the panel is about; unset while it's closed. */
	source = $state.raw<PanelSource>();

	/** Holds what the panel was opened for, kept in sight above it where it docks below (Preview). */
	anchor = $state.raw<HTMLElement>();

	/** Opens the panel on a table or a field, or switches it to another; `anchor` is what it's about on the page. */
	show(source: PanelSource, anchor?: HTMLElement) {
		this.source = source;
		this.anchor = anchor;
	}

	/** Closes the panel, and the settings open in it. */
	close() {
		this.source?.closeSettings();
		this.source = undefined;
	}

	/** Closes the panel if it shows `source`, as when its table goes away. */
	forget(source: PanelSource) {
		if (this.source === source) this.source = undefined;
	}
}

const [getPanel, setPanel, hasPanel] = createContext<SidePanel>();

/** Gives the viewer's panel to what renders below. */
export const markSidePanel = (panel: SidePanel) => setPanel(panel);

/** Finds the viewer's panel; a table outside a viewer gets one nobody shows. */
export const sidePanel = (): SidePanel =>
	hasPanel() ? getPanel() : new SidePanel();
