// Mounts the preview's toolbar above the viewer, for the hosts that show one file in a frame of
// their own: VS Code's webview, Orca's editor, DeepSeek Harness's tab.
import { oneOf } from '@arbitrary-ui/core/input/storage';
import type { mountOwnViewer } from '../mount.svelte.ts';
import { DOCUMENT_VIEWS, VIEW_KEY, type DocumentView } from '../render/views';
import type { NotEditable } from '../render/edit-mode.svelte.ts';
import { DisplaySettings, type SettingsStore } from '../settings.svelte.ts';
import type { ViewerDoc } from '../types';
import { flushSync, mount, unmount, type Component } from 'svelte';
import Toolbar from './Toolbar.svelte';
import { ViewStatus } from '../document/view-status.svelte.ts';
import type { WhatsNew } from '../changelog/whats-new.svelte.ts';
import type { DocumentToExport, ExportHost } from '../export/export-document';

/** Holds what the toolbar keeps for the documents to come. */
export interface MountedToolbar {
	/** Holds what the reader picked on the toolbar: every document shows with it. */
	readonly chosen: Partial<ViewerDoc>;
	/** Tells the toolbar whether the file shown is markdown, and whether it is another than before (`anew`): a markdown file opens as its page, whatever view the reader keeps for the others. */
	showsMarkdown(on: boolean, anew: boolean): void;
	/** Gives the view picked for the file shown. */
	viewShown(): DocumentView;
	/** Tells the toolbar whether the file shown can be edited in place, or why not: its Edit button dims and says so. */
	canEdit(on: boolean, why?: NotEditable): void;
	/** Reads the display settings and Edit again from the store, after another preview changed them. */
	reload(): void;
	/** Turns on saving each change to the view at once, as **Always save** asks (`savesView`). */
	alwaysSave(): void;
	/** Tells whether the store says so now, another window's change taken in. */
	savesViewNow(): boolean;
	/** Holds what the View button shows, for the viewer to fill (ViewerHost's `viewStatus`). */
	readonly status: ViewStatus;
	/** Unmounts the toolbar; for a host that mounts it in a container of its own. */
	destroy(): Promise<void>;
}

/** Holds what Export takes from the host beside the document: the page's code, and the files beside the data. */
export type ToolbarExports = ExportHost & Pick<DocumentToExport, 'folder'>;

/** Holds what a host's toolbar has beyond the others'. */
export interface ToolbarOptions {
	/** Writes what the toolbar does to the host's log. */
	log?: (message: string) => void;
	/** Puts What's new's setting among the display settings (Orca; VS Code has a setting of its own). */
	whatsNew?: WhatsNew;
	/** Takes the toolbar; unset, a new block before `#app` (VS Code and Orca's whole-page hosts). */
	target?: HTMLElement;
	/** Offers **Save view changes automatically** among the display settings, for the viewer (DeepSeek Harness; VS Code has a setting of its own). */
	savesView?: boolean;
	/** Offers Export, which saves through the page's saver (useSaver). */
	exports?: ToolbarExports;
	/** Has the toolbar hold the document's outline button, and one that fills the host's window where it can. */
	tools?: ToolbarTools;
	/** Shows the host's own part of the line, before the buttons. */
	before?: ToolbarPart;
}

/** Holds a component a host shows on the toolbar, with its props. */
export interface ToolbarPart {
	// Each host's own: the toolbar only passes them on.
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	component: Component<any>;
	props: Record<string, unknown>;
}

/** Holds what a toolbar with the document's buttons needs of its host. */
export interface ToolbarTools {
	/** Tells whether the page fills the window; undefined where the host can't have it do so. */
	readonly filled: boolean | undefined;
	fill(on: boolean): void;
}

/**
 * Mounts the toolbar with what `store` kept; its picks reach the viewer `viewer` gives, and are in
 * before the first document shows.
 */
export function mountToolbar(
	store: SettingsStore,
	viewer: () => ReturnType<typeof mountOwnViewer> | undefined,
	{
		log,
		whatsNew,
		target,
		savesView,
		exports,
		tools,
		before
	}: ToolbarOptions = {}
): MountedToolbar {
	let chosen: Partial<ViewerDoc> = {};
	const settings = new DisplaySettings(store);
	const status = new ViewStatus(settings.picks);
	const inserted =
		target === undefined
			? document.body.insertBefore(
					document.createElement('div'),
					document.getElementById('app')
				)
			: undefined;
	// A box of its own would be as tall as the line, which then had nowhere to stay at the top of.
	if (inserted) inserted.style.display = 'contents';
	const container = target ?? inserted!;
	const toolbar = mount(Toolbar, {
		target: container,
		props: {
			view: oneOf(store.load(VIEW_KEY), DOCUMENT_VIEWS, 'preview'),
			settings,
			kept: store,
			onchange(changes: Partial<ViewerDoc>) {
				chosen = { ...chosen, ...changes };
				viewer()?.update(changes);
			},
			onfinish: () => viewer()?.finishEdit() ?? Promise.resolve(true),
			onlog: log,
			status,
			whatsNew,
			savesView,
			exports,
			tools,
			before
		}
	});
	flushSync();
	return {
		get chosen() {
			return chosen;
		},
		showsMarkdown: (on, anew) => toolbar.showsMarkdown(on, anew),
		viewShown: () => toolbar.viewShown(),
		canEdit: (on, why) => toolbar.canEdit(on, why),
		reload: () => {
			settings.load();
			toolbar.readMode();
		},
		alwaysSave: () => {
			settings.savesView = true;
		},
		savesViewNow: () => {
			settings.load();
			return settings.savesView;
		},
		status,
		destroy: () => {
			const gone = unmount(toolbar);
			inserted?.remove();
			return gone;
		}
	};
}
