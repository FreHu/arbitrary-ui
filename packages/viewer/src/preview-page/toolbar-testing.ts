import { mountOwnViewer } from '../mount.svelte';
import type { ViewerDoc } from '../types';
import {
	mountToolbar,
	type MountedToolbar,
	type ToolbarOptions
} from './toolbar';

/** Mounts a viewer in `app` under its toolbar, as a host's page does; `doc` makes its document. */
export function mountPage(
	app: HTMLElement,
	doc: (toolbar: MountedToolbar) => ViewerDoc,
	store = storage(),
	options?: ToolbarOptions
) {
	const at: { viewer?: ReturnType<typeof mountOwnViewer> } = {};
	const toolbar = mountToolbar(store, () => at.viewer, options);
	const viewer = mountOwnViewer(app, doc(toolbar), {
		fillsWindow: true,
		viewStatus: toolbar.status,
		canEdit: (on, why) => toolbar.canEdit(on, why)
	});
	at.viewer = viewer;
	return {
		viewer,
		toolbar,
		destroy: async () => {
			await viewer.destroy();
			await toolbar.destroy();
		}
	};
}

/** Gives a store for the toolbar's picks, which several pages may share; `values` holds what is in it. */
export function storage() {
	const values = new Map<string, string>();
	return {
		values,
		load: (key: string) => values.get(key) ?? null,
		save: (key: string, value: string) => void values.set(key, value)
	};
}
