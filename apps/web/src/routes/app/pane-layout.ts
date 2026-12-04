import { isOneOf } from '@arbitrary-ui/core/infer/guards';
import { load } from '@arbitrary-ui/core/input/storage';

/**
 * Names what a pane of the main area shows: the folder being browsed (`files`), or the open document
 * as text, rendered, outlined or as its structure; 'none' leaves the pane out.
 */
export type Pane =
	'files' | 'editor' | 'preview' | 'outline' | 'structure' | 'none';

export const PANES: Pane[] = [
	'files',
	'editor',
	'preview',
	'outline',
	'structure',
	'none'
];

/** Sets the first pane's share of the height, in %, when one is above the other, until the reader drags it. */
export const DEFAULT_ROWS = 67;

/** Sets the first pane's share of the width, in %, when the two are side by side, until the reader drags it: the preview after it gets the room. */
export const DEFAULT_SPLIT = 35;

/** Maps the arrangement the layout buttons picked to its panes, for a reader who picked one. */
const OLD_LAYOUT: Record<string, [Pane, Pane]> = {
	side: ['editor', 'preview'],
	below: ['editor', 'preview'],
	preview: ['none', 'preview'],
	editor: ['editor', 'none']
};

/** Holds what the browser kept of the reader's layout; null where they never chose. */
export type StoredLayout = {
	panes: string | null;
	stacked: string | null;
	rows: string | null;
	/** Holds the layout buttons' choice, which panes and stacked replaced. */
	layout: string | null;
};

/** Holds where the reader's layout is kept, once they change it. */
export const LAYOUT_STORE = {
	panes: 'arbitrary-ui:panes',
	stacked: 'arbitrary-ui:stacked',
	rows: 'arbitrary-ui:rows',
	layout: 'arbitrary-ui:layout'
} as const;

export const storedLayout = (): StoredLayout => ({
	panes: load(LAYOUT_STORE.panes),
	stacked: load(LAYOUT_STORE.stacked),
	rows: load(LAYOUT_STORE.rows),
	layout: load(LAYOUT_STORE.layout)
});

/** Describes the layout a link opens with, where it names one (see readAddress). */
export interface LinkedLayout {
	panes?: [Pane, Pane];
	stacked?: boolean;
}

/**
 * Picks the main area a link names, else the one the reader left, else a first visit's: Files alone,
 * the preview joining it side by side once a file opens. A phone shows one pane at a time.
 * `fromLink`: the link shows it otherwise than the reader would have it, so what shows isn't theirs
 * to keep until they change it.
 */
export function initialLayout(
	stored: StoredLayout,
	wide: boolean,
	linked: LinkedLayout = {}
) {
	const own = {
		panes: initialPanes(stored, wide),
		stacked:
			stored.stacked === null
				? (stored.layout ?? 'beside') === 'below'
				: stored.stacked === 'true'
	};
	const panes = linked.panes ?? own.panes;
	const stacked = linked.stacked ?? own.stacked;
	return {
		panes,
		stacked,
		rows: Number(stored.rows) || DEFAULT_ROWS,
		fromLink: panes.join() !== own.panes.join() || stacked !== own.stacked
	};
}

function initialPanes(stored: StoredLayout, wide: boolean): [Pane, Pane] {
	const saved = stored.panes?.split(',');
	if (
		saved?.length === 2
		&& saved.every((p) => isOneOf(PANES, p))
		&& saved.some((p) => p !== 'none')
	)
		return saved as [Pane, Pane];
	const old = OLD_LAYOUT[stored.layout ?? ''];
	if (old) return old;
	// The app leads with the reader's files, not a text editor: a file opened adds the preview beside them.
	return wide ? ['files', 'none'] : ['none', 'preview'];
}

/**
 * Returns the panes with Files shown, where a folder opens: as they are where one shows it; on a
 * narrow screen in place of the pane that shows, as the two take turns there; else first, in place
 * of the empty pane, of the editor (a folder's listing has no text), or of the pane other than `keep`.
 */
export function withFiles(
	panes: [Pane, Pane],
	narrow: boolean,
	keep: 0 | 1
): [Pane, Pane] {
	if (panes.includes('files')) return panes;
	if (narrow) return inShownPane(panes, 'files');
	// Files first (left, or on top), as in a file manager; the pane that stays after it.
	const out = [panes.indexOf('none'), panes.indexOf('editor'), 1 - keep].find(
		(i) => i >= 0
	)!;
	return ['files', panes[1 - out]];
}

/**
 * Returns the panes with the open document shown, where it opens: as they are where a pane shows
 * it already (the editor, the preview, the outline, the structure); else the preview, on a narrow
 * screen in place of Files, else in the empty pane or in place of the pane other than `keep`.
 */
export function withDocument(
	panes: [Pane, Pane],
	narrow: boolean,
	keep: 0 | 1
): [Pane, Pane] {
	if (panes.some((p) => p !== 'none' && p !== 'files')) return panes;
	if (narrow) return inShownPane(panes, 'preview');
	// Beside Files alone: Files first, the document after it.
	if (panes.includes('files') && panes.includes('none'))
		return ['files', 'preview'];
	return withPane(panes, 'preview', keep);
}

/**
 * Returns the panes for an empty file, which has nothing to show but its text: the editor where the
 * first pane showing the document is (the preview, the outline, the structure), else in the empty
 * pane, Files kept. As they are where the editor shows already.
 */
export function withEditorForEmpty(panes: [Pane, Pane]): [Pane, Pane] {
	if (panes.includes('editor')) return panes;
	const at = panes.findIndex((p) => p !== 'files' && p !== 'none');
	if (at >= 0) return panes.with(at, 'editor') as [Pane, Pane];
	return withPane(panes, 'editor');
}

/**
 * Returns the panes with the preview in Files' place, for a file opened there (Shift-click): the
 * other pane stays, unless it was the preview too, which then goes.
 */
export function documentInFilesPlace(panes: [Pane, Pane]): [Pane, Pane] {
	const at = panes.indexOf('files');
	if (at < 0) return panes;
	const other = panes[1 - at] === 'preview' ? 'none' : panes[1 - at];
	return panes.with(at, 'preview').with(1 - at, other) as [Pane, Pane];
}

/**
 * Returns the panes with `kind` shown for a jump to it from the pane at `from` (Alt+click): as they
 * are where it shows already; on a narrow screen in place of the pane that shows; else in the
 * empty pane, or in place of the pane other than `from`. The pane jumped from never goes.
 */
export function withJumpTarget(
	panes: [Pane, Pane],
	kind: Pane,
	from: 0 | 1 | undefined,
	narrow: boolean
): [Pane, Pane] {
	if (panes.includes(kind)) return panes;
	if (narrow) return inShownPane(panes, kind);
	return withPane(panes, kind, from);
}

/** Puts `kind` in place of the pane that shows, where one alone does: a phone's one pane at a time. */
function inShownPane(panes: [Pane, Pane], kind: Pane): [Pane, Pane] {
	const shown = panes.filter((p) => p !== 'none');
	if (shown.length !== 1) return withPane(panes, kind);
	return panes.with(panes.indexOf(shown[0]), kind) as [Pane, Pane];
}

/**
 * Returns `panes` with `kind` shown in one of them: in the empty one, else in place of the pane other
 * than `keep` (the one clicked in), else the editor in the first and anything else in the second.
 */
export function withPane(
	panes: [Pane, Pane],
	kind: Pane,
	keep?: number
): [Pane, Pane] {
	if (panes.includes(kind)) return panes;
	const empty = panes.indexOf('none');
	if (empty >= 0) return panes.with(empty, kind) as [Pane, Pane];
	if (keep === 0 || keep === 1)
		return panes.with(1 - keep, kind) as [Pane, Pane];
	return kind === 'editor' ? [kind, panes[1]] : [panes[0], kind];
}

/**
 * Returns the panes with the one at `moved` docked at a side: `before` (left, or on top) or `after`,
 * and where it is now, so the next arrow moves it again. The caller turns side by side into one above
 * the other, and the reverse.
 */
export function docked(
	panes: [Pane, Pane],
	moved: 0 | 1,
	side: 'before' | 'after'
): { panes: [Pane, Pane]; workedIn: 0 | 1 } {
	const it = panes[moved];
	const other = panes[1 - moved];
	return side === 'before'
		? { panes: [it, other], workedIn: 0 }
		: { panes: [other, it], workedIn: 1 };
}
