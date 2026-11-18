/** What a pane of the main area shows; 'none' leaves the pane out. */
export type Pane = 'editor' | 'preview' | 'outline' | 'structure' | 'none';

export const PANES: Pane[] = [
	'editor',
	'preview',
	'outline',
	'structure',
	'none'
];

/** One above the other: the first pane's share of the height, in %, until the reader drags it. */
export const DEFAULT_ROWS = 67;

/** The arrangement the layout buttons used to pick, for a reader who picked one. */
const OLD_LAYOUT: Record<string, [Pane, Pane]> = {
	side: ['editor', 'preview'],
	below: ['editor', 'preview'],
	preview: ['none', 'preview'],
	editor: ['editor', 'none']
};

/** What the browser kept of the reader's layout; null where they never chose. */
export type StoredLayout = {
	panes: string | null;
	stacked: string | null;
	rows: string | null;
	/** The layout buttons' choice before panes and stacked replaced it. */
	layout: string | null;
};

/**
 * The main area as the reader left it, else as a viewer opens: the preview on top with most of
 * the height and the editor under it. A phone has no room for the editor: it starts without it.
 */
export function initialLayout(stored: StoredLayout, wide: boolean) {
	return {
		panes: initialPanes(stored, wide),
		stacked:
			stored.stacked === null
				? (stored.layout ?? 'below') === 'below'
				: stored.stacked === 'true',
		rows: Number(stored.rows) || DEFAULT_ROWS
	};
}

function initialPanes(stored: StoredLayout, wide: boolean): [Pane, Pane] {
	const saved = stored.panes?.split(',');
	if (
		saved?.length === 2
		&& saved.every((p) => PANES.includes(p as Pane))
		&& saved.some((p) => p !== 'none')
	)
		return saved as [Pane, Pane];
	const old = OLD_LAYOUT[stored.layout ?? ''];
	if (old) return old;
	return wide ? ['preview', 'editor'] : ['none', 'preview'];
}
