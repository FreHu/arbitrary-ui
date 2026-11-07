import { mount, unmount } from 'svelte';
import type { Path } from '@arbitrary-ui/core/infer/hints';
import type { Reveal } from './render/context';
import Viewer from './Viewer.svelte';
import type { ViewerDoc, ViewerHost } from './types';

/**
 * Puts a viewer in the page and returns its handle: for a host that isn't a Svelte app, such as
 * a webview, where messages from the editor arrive as calls.
 */
export function mountViewer(
	target: HTMLElement,
	doc: ViewerDoc,
	host: ViewerHost = {}
) {
	// Raw: a proxy can't be posted to the schema check's worker, and every update replaces the doc.
	let current = $state.raw(doc);
	let shown = $state.raw<Reveal>();
	let at = $state.raw<{ offset: number; seq: number }>();
	const app = mount(Viewer, {
		target,
		props: {
			get doc() {
				return current;
			},
			get revealAt() {
				return at;
			},
			get reveal() {
				return shown;
			},
			host
		}
	});
	return {
		/** Shows other text, hints, settings…: whatever of the document changed. */
		update(changes: Partial<ViewerDoc>) {
			current = { ...current, ...changes };
		},
		/** Brings the value at a place in the text into view: the editor's cursor. */
		revealAt(offset: number) {
			at = { offset, seq: (at?.seq ?? 0) + 1 };
		},
		/** Brings the value at a path into view. */
		reveal(path: Path) {
			shown = { path, seq: (shown?.seq ?? 0) + 1 };
		},
		destroy: () => unmount(app)
	};
}
