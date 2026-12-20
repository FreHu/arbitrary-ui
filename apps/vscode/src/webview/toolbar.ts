// Mounts the preview's toolbar above the viewer, for the hosts that show one file in a frame of
// their own: VS Code's webview, Orca's editor.
import { oneOf } from '@arbitrary-ui/core/input/storage';
import type { mountViewer } from '@arbitrary-ui/viewer/mount.svelte.ts';
import { DOCUMENT_VIEWS, VIEW_KEY } from '@arbitrary-ui/viewer/render/views';
import { DisplaySettings } from '@arbitrary-ui/viewer/settings.svelte.ts';
import type { ViewerDoc } from '@arbitrary-ui/viewer/types';
import { flushSync, mount } from 'svelte';
import type { Kept } from './kept';
import Toolbar from './Toolbar.svelte';
import { ViewStatus } from '@arbitrary-ui/viewer/document/view-status.svelte.ts';
import type { WhatsNew } from '@arbitrary-ui/viewer/changelog/whats-new.svelte.ts';

/** Holds what the toolbar keeps for the documents to come. */
export interface MountedToolbar {
	/** Holds what the reader picked on the toolbar: every document shows with it. */
	readonly chosen: Partial<ViewerDoc>;
	/** Tells the toolbar whether the file shown is markdown: its page only, whatever view the reader keeps for the others. */
	showsMarkdown(on: boolean): void;
	/** Tells the toolbar whether the file shown can be edited in place: its Edit button shows, and editing goes off where it can't. */
	canEdit(on: boolean): void;
	/** Reads the display settings again from the store, after another preview changed them. */
	reload(): void;
	/** Holds what the View button shows, for the viewer to fill (ViewerHost's `viewStatus`). */
	readonly status: ViewStatus;
}

/**
 * Mounts the toolbar before `#app`, with what `store` kept; its picks reach the viewer `viewer`
 * gives, and are in before the first document shows. `log` writes what it does to the host's log, where it has one.
 * `whatsNew` puts What's new's setting among the display settings (Orca's; VS Code has a setting of its own).
 */
export function mountToolbar(
	store: Kept,
	viewer: () => ReturnType<typeof mountViewer> | undefined,
	log?: (message: string) => void,
	whatsNew?: WhatsNew
): MountedToolbar {
	let chosen: Partial<ViewerDoc> = {};
	let markdown = false;
	const settings = new DisplaySettings(store);
	const status = new ViewStatus();
	const toolbar = mount(Toolbar, {
		target: document.body.insertBefore(
			document.createElement('div'),
			document.getElementById('app')
		),
		props: {
			view: oneOf(store.load(VIEW_KEY), DOCUMENT_VIEWS, 'preview'),
			settings,
			kept: store,
			onchange(changes: Partial<ViewerDoc>) {
				chosen = { ...chosen, ...changes };
				viewer()?.update(markdown ? { ...changes, view: 'preview' } : changes);
			},
			onsearch: () => viewer()?.search(),
			onlog: log,
			status,
			whatsNew
		}
	});
	flushSync();
	return {
		get chosen() {
			return chosen;
		},
		showsMarkdown(on) {
			markdown = on;
			toolbar.showsMarkdown(on);
		},
		canEdit: (on) => toolbar.canEdit(on),
		reload: () => settings.load(),
		status
	};
}
