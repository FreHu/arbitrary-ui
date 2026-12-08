// The main area as the reader sees it: a page (the document, or its structure) and at most one panel
// beside it, docked where that panel was last put. Read from the two panes underneath (pane-layout.ts),
// which the address, the stored layout and the rules for where a pane opens keep working on.
import { isOneOf } from '@arbitrary-ui/core/infer/guards';
import { load, save } from '@arbitrary-ui/core/input/storage';
import { stringify } from '@arbitrary-ui/core/infer/json';
import type { Pane } from './pane-layout.ts';

/** Names what a panel can show: a kind of pane other than the page. */
export type PanelKind = 'files' | 'editor' | 'outline' | 'preview';

/** Names where a panel is docked: beside the page on either side, or below it. */
export type Dock = 'left' | 'right' | 'bottom';

export const DOCKS: Dock[] = ['left', 'right', 'bottom'];

/** Lists the panels the rail toggles, in its order. The preview is one only beside the structure. */
export const PANEL_KINDS: PanelKind[] = [
	'files',
	'editor',
	'outline',
	'preview'
];

/** Describes the main area: what the page shows, the panel beside it (if any) and where it's docked. */
export interface PanelView {
	/** Holds what the page shows: the document or its structure; Files with nothing open; the text of an empty file. */
	page: Pane;
	panel?: PanelKind;
	dock: Dock;
}

/** Ranks what takes the page where both panes could: the structure, the document, then the rest. */
const PAGE_FIRST: Pane[] = [
	'structure',
	'preview',
	'editor',
	'files',
	'outline'
];

/** Reads the page and the panel from the two panes, and the panel's dock from their order and stacking. */
export function panelView(panes: [Pane, Pane], stacked: boolean): PanelView {
	const pageAt =
		PAGE_FIRST.map((k) => panes.indexOf(k)).find((i) => i >= 0) ?? 0;
	const other = panes[1 - pageAt];
	const panel = other === 'none' || other === 'structure' ? undefined : other;
	const beside: Dock = pageAt === 1 ? 'left' : 'right';
	return { page: panes[pageAt], panel, dock: stacked ? 'bottom' : beside };
}

/**
 * Reads the panel's share of the main area, in %, from the line between: `split` is the first pane's
 * share of the width, `rows` its share of the height.
 */
export function panelShare(dock: Dock, split: number, rows: number): number {
	if (dock === 'bottom') return 100 - rows;
	return dock === 'left' ? split : 100 - split;
}

/** Turns the panel's share back into where the line between goes: `split` beside the page, `rows` below it. */
export function lineFor(
	dock: Dock,
	share: number
): { split: number } | { rows: number } {
	if (dock === 'bottom') return { rows: 100 - share };
	return { split: dock === 'left' ? share : 100 - share };
}

/** Writes a main area back as the two panes and their stacking. */
export function panesOf(view: PanelView): {
	panes: [Pane, Pane];
	stacked: boolean;
} {
	if (!view.panel) return { panes: [view.page, 'none'], stacked: false };
	if (view.dock === 'left')
		return { panes: [view.panel, view.page], stacked: false };
	return { panes: [view.page, view.panel], stacked: view.dock === 'bottom' };
}

/**
 * Returns the main area with `kind` toggled from the rail: shown in the panel at its own `dock`, or
 * closed where it shows already.
 */
export function togglePanel(
	view: PanelView,
	kind: PanelKind,
	dock: Dock
): PanelView {
	if (view.panel === kind) return { ...view, panel: undefined };
	return { ...view, panel: kind, dock };
}

/**
 * Returns the main area with the page showing `page` (the document or its structure). The document
 * leaves the panel as it takes the page: it would show twice.
 */
export function withPage(
	view: PanelView,
	page: 'preview' | 'structure'
): PanelView {
	const panel = view.panel === page ? undefined : view.panel;
	return { ...view, page, panel };
}

/** Holds each panel's dock and size, as the reader last left them. */
export interface PanelPlaces {
	docks: Record<PanelKind, Dock>;
	/** Holds each panel's share of the main area, in %, across it or down it as it is docked. */
	sizes: Record<PanelKind, number>;
}

/** Sets where each panel opens until the reader moves it: the text below the page, the rest beside it. */
export const DEFAULT_PLACES: PanelPlaces = {
	docks: { files: 'left', editor: 'bottom', outline: 'left', preview: 'right' },
	sizes: { files: 30, editor: 33, outline: 28, preview: 40 }
};

const PLACES_KEY = 'arbitrary-ui:panels';

/** Reads each panel's dock and size as kept, the defaults for any not kept or kept wrong. */
export function readPlaces(
	kept: string | null = load(PLACES_KEY)
): PanelPlaces {
	const out: PanelPlaces = {
		docks: { ...DEFAULT_PLACES.docks },
		sizes: { ...DEFAULT_PLACES.sizes }
	};
	let parsed: unknown;
	try {
		parsed = kept ? JSON.parse(kept) : undefined;
	} catch {
		return out;
	}
	if (typeof parsed !== 'object' || parsed === null) return out;
	const { docks, sizes } = parsed as Partial<
		Record<'docks' | 'sizes', Record<string, unknown>>
	>;
	for (const k of PANEL_KINDS) {
		const dock = docks?.[k];
		if (typeof dock === 'string' && isOneOf(DOCKS, dock)) out.docks[k] = dock;
		const size = sizes?.[k];
		if (typeof size === 'number' && size >= 10 && size <= 90)
			out.sizes[k] = size;
	}
	return out;
}

/** Keeps each panel's dock and size for the next visit. */
export const keepPlaces = (places: PanelPlaces) =>
	save(PLACES_KEY, stringify(places));
