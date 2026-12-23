import { untrack } from 'svelte';
import { isOneOf } from '@arbitrary-ui/core/infer/guards';
import { load, save } from '@arbitrary-ui/core/input/storage';
import {
	DEFAULT_SPLIT,
	documentInFilesPlace,
	initialLayout,
	LAYOUT_STORE,
	showsDocument,
	storedLayout,
	withDocument,
	withEditorForEmpty,
	withFiles,
	withPane,
	type LinkedLayout,
	type Pane
} from './pane-layout.ts';
import {
	keepPlaces,
	PANEL_KINDS,
	panelShare,
	panelView,
	panesOf,
	readPlaces,
	withPage,
	type PanelKind,
	type PanelView
} from './panel-layout.ts';

const SPLIT_KEY = 'arbitrary-ui:split';

/** Writes a share of the main area, in %, as it is kept. */
const round = (n: number) => String(Math.round(n * 10) / 10);

/** Says what the main area follows besides the reader. */
export interface AreaHost {
	/** Says the window has room for panes side by side; a phone shows one at a time. */
	wide: () => boolean;
	/** Says a document is open and reads: there is something to go back to from Files. */
	documentOpen: () => boolean;
	/** Says a file is open and empty: there is nothing to show but its text. */
	emptyFile: () => boolean;
	/** Says the document was made from files and is only a preview: its text means nothing to edit. */
	madeFromFiles: () => boolean;
}

/**
 * Decides which panes the main area shows, on a wide window and on a phone: what the reader arranged,
 * the pane that fills the window, each panel's dock and size. Keeps them for the next visit. What is
 * asked for always shows: a pane that fills the window gives the rest back when it would hide it.
 * Make it while a component starts, as it sets up effects.
 */
export class MainArea {
	#host: AreaHost;
	/** Holds the two panes as the reader arranged them: left and right, or top and bottom. */
	#panes: [Pane, Pane] = $state.raw(['files', 'none']);
	/** Says the reader put the panes one above the other. */
	#stacked = $state(false);
	/** Holds the first pane's share of the width, in %, when side by side. */
	split = $state(Number(load(SPLIT_KEY)) || DEFAULT_SPLIT);
	/** Holds the first pane's share of the height, in %, when one is above the other. */
	rows = $state(0);
	/** Holds the pane filling the window, the top bar and the other pane put away. */
	#filled = $state<0 | 1>();
	/** Holds each panel's dock and size, as the reader last left them. */
	#places = $state(readPlaces());
	/** Remembers what the page showed last, for a phone's panel to give it back. */
	#lastPage = $state<'preview' | 'structure'>('preview');
	/** Remembers the pane the reader last clicked or focused in: the one the splitter's keys move. */
	workedIn: 0 | 1 = 1;

	/** Reads the main area as the reader sees it: the page, the panel beside it and where it's docked. */
	view = $derived(panelView(this.#panes, this.#stacked));
	/** Names what the page shows of the document; unset where it shows Files, or a text alone. */
	documentPage = $derived.by(() => {
		const { page } = this.view;
		return page === 'preview' || page === 'structure' ? page : undefined;
	});
	/**
	 * Picks the panes as arranged: the reader's; for a document made from files, the preview in place
	 * of the document's other panes, Files kept; for an empty file, the editor. Neither is kept as the
	 * reader's layout. A phone shows one: the page, where a link or a wider window left two.
	 */
	arranged = $derived.by((): [Pane, Pane] => {
		const wide = this.#host.wide();
		const panes: [Pane, Pane] = wide ? this.#panes : [this.view.page, 'none'];
		const files = panes.includes('files');
		if (files && !wide) return panes;
		if (this.#host.emptyFile()) return withEditorForEmpty(panes);
		if (!this.#host.madeFromFiles()) return panes;
		if (!files) return ['none', 'preview'];
		return panes.map((p) => (p === 'files' ? p : 'preview')) as [Pane, Pane];
	});
	/** Picks the panes as shown: as arranged, or the one filling the window alone. */
	shown = $derived.by((): [Pane, Pane] => {
		const filled = this.#filled;
		if (filled === undefined || this.arranged[filled] === 'none')
			return this.arranged;
		return this.arranged.map((p, i) => (i === filled ? p : 'none')) as [
			Pane,
			Pane
		];
	});
	/** Says how the panes lie: one alone, or two side by side or one above the other. */
	layout = $derived.by(() => {
		if (this.shown.includes('none')) return 'one';
		return this.#stacked ? 'stacked' : 'side';
	});
	/** Names the panel that shows: beside the page; on a phone, in its place. Unset where the page shows alone. */
	panel = $derived.by((): PanelKind | undefined => {
		if (this.#host.wide()) return this.view.panel;
		const one = this.arranged.find((p) => p !== 'none');
		return one && one !== this.#lastPage && isOneOf(PANEL_KINDS, one)
			? one
			: undefined;
	});

	constructor(host: AreaHost, linked: LinkedLayout) {
		this.#host = host;
		const initial = initialLayout(storedLayout(), host.wide(), linked);
		this.#put(initial.panes);
		this.#stacked = initial.stacked;
		this.rows = initial.rows;
		// Each panel keeps where it was docked and how big, however it got there: the strip's button,
		// Alt+R's arrows, a drag of the line between.
		$effect(() => {
			const { panel, dock } = this.view;
			if (!host.wide() || !panel || this.filled) return;
			const size = Math.round(panelShare(dock, this.line));
			untrack(() => {
				const { docks, sizes } = this.#places;
				if (docks[panel] === dock && sizes[panel] === size) return;
				docks[panel] = dock;
				sizes[panel] = size;
				keepPlaces($state.snapshot(this.#places));
			});
		});
		$effect(() => save(SPLIT_KEY, round(this.split)));
		this.#keepLayout(initial.fromLink);
	}

	/**
	 * Keeps each part of the layout once the reader changes it, not before: a reader who never chose
	 * gets the default the app has on their next visit, not the one it had on their first. A layout
	 * a link opened with (`linked`) is kept only once the reader changes it, and then whole, as it
	 * shows: what they arranged comes back, not half of it over the rest of their old choice.
	 */
	#keepLayout(linked: boolean) {
		let was: Record<'panes' | 'stacked' | 'rows', string> | undefined;
		$effect(() => {
			const now = {
				panes: this.#panes.join(','),
				stacked: String(this.#stacked),
				rows: round(this.rows)
			};
			if (was) {
				const arranged = now.panes !== was.panes || now.stacked !== was.stacked;
				const whole = linked && arranged;
				if (whole) linked = false;
				for (const k of ['panes', 'stacked', 'rows'] as const)
					if (now[k] !== was[k] || (whole && k !== 'rows'))
						save(LAYOUT_STORE[k], now[k]);
			}
			was = now;
		});
	}

	/** Returns the panes as the reader arranged them, which a link and a step back name. */
	get panes() {
		return this.#panes;
	}
	/** Says the panes are one above the other. */
	get stacked() {
		return this.#stacked || !this.#host.wide();
	}
	/** Holds where the line between the panes is: the first one's share, in %, across or down as they lie. */
	get line() {
		return this.#stacked ? this.rows : this.split;
	}
	set line(share: number) {
		if (this.#stacked) this.rows = share;
		else this.split = share;
	}
	/** Says a pane fills the window. */
	get filled() {
		return this.#filled !== undefined;
	}

	/** Arranges the panes as `panes`. */
	#put(panes: [Pane, Pane]) {
		this.#panes = panes;
		this.#lastPage = this.documentPage ?? this.#lastPage;
	}
	/** Arranges the main area as `v`, at the panel's own size; on a phone `alone` is what shows. */
	#show(v: PanelView, alone: Pane = v.page) {
		this.#filled = undefined;
		if (!this.#host.wide()) return this.#put([alone, 'none']);
		const out = panesOf(v);
		this.#put(out.panes);
		this.#stacked = out.stacked;
		if (v.panel) this.line = panelShare(v.dock, this.#places.sizes[v.panel]);
	}
	/**
	 * Brings `kind` into view, or leaves the panes where one is `asked` already: as `placed` on a wide
	 * window, on a phone in place of what shows.
	 */
	#bring(kind: Pane, placed: [Pane, Pane], asked = (p: Pane) => p === kind) {
		if (!this.shown.some(asked)) this.#filled = undefined;
		if (this.#host.wide()) this.#put(placed);
		else if (!asked(this.view.page)) this.#put([kind, 'none']);
	}

	/** Arranges the panes as a step back or forward names them. */
	restore(panes: [Pane, Pane]) {
		this.#filled = undefined;
		this.#put(panes);
	}
	/** Brings Files into view, where a folder opens. */
	showFiles() {
		this.#bring('files', withFiles(this.#panes, this.workedIn));
	}
	/** Brings the document into view, where one opens. */
	showDocument() {
		this.#bring('preview', withDocument(this.#panes), showsDocument);
	}
	/** Shows the document in Files' place, for a file opened there with Shift. */
	showDocumentInFilesPlace() {
		this.#bring('preview', documentInFilesPlace(this.#panes));
	}
	/** Brings `kind` into view for a jump to it from the pane at `from`, which stays. */
	jumpTo(kind: Pane, from?: 0 | 1) {
		this.#bring(kind, withPane(this.#panes, kind, from));
	}
	/** Shows or closes a panel, at its own dock. On a phone it takes the page's place, and gives it back. */
	toggle(kind: PanelKind) {
		// Files with nothing open, or an empty file's text, is the page itself: it has nothing to close.
		const isPage =
			kind === this.view.page
			&& (this.#host.wide() || !this.#host.documentOpen());
		const behind = this.arranged.includes(kind) && !this.shown.includes(kind);
		if (behind) this.#filled = undefined;
		else if (isPage) return;
		else if (kind === this.panel) this.closePanel();
		else
			this.#show(
				{ ...this.view, panel: kind, dock: this.#places.docks[kind] },
				kind
			);
	}
	/** Shows the preview or the structure on the page. */
	pick(page: 'preview' | 'structure') {
		if (page === this.view.page) this.#filled = undefined;
		else this.#show(withPage(this.view, page), page);
	}
	/** Docks the panel below the page, or back beside it. */
	toggleDock() {
		const dock = this.view.dock === 'bottom' ? 'left' : 'bottom';
		this.#show({ ...this.view, dock });
	}
	/** Closes the panel: the page has the main area to itself. */
	closePanel() {
		this.#show({ ...this.view, panel: undefined }, this.#lastPage);
	}
	/** Finds the pane the splitter's keys dock: the panel, never the page, which would lose it its dock. */
	get docks(): 0 | 1 {
		const { panel } = this.view;
		return panel ? (this.#panes.indexOf(panel) as 0 | 1) : this.workedIn;
	}
	/**
	 * Docks the panel at a side (the pane last worked in where nothing is a panel): one above the other
	 * become side by side, and the reverse, the panel `before` (left, or on top) or `after`. It stays the
	 * one moved, so Right, Down, Left, Up take it round the window.
	 */
	dock(side: 'before' | 'after') {
		const moved = this.#panes[this.docks];
		const other = this.#panes[1 - this.docks];
		this.#put(side === 'before' ? [moved, other] : [other, moved]);
		this.workedIn = side === 'before' ? 0 : 1;
		this.#stacked = !this.#stacked;
	}
	/** Fills the window with the pane last worked in (the one showing, on a phone), or restores the rest. */
	fill() {
		if (this.filled) this.#filled = undefined;
		else
			this.#filled =
				this.arranged[this.workedIn] === 'none'
					? ((1 - this.workedIn) as 0 | 1)
					: this.workedIn;
	}
}
