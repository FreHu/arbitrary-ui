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
	const props = $state<{
		doc: ViewerDoc;
		reveal?: Reveal;
		revealAt?: { offset: number; seq: number };
	}>({ doc });
	const app = mount(Viewer, {
		target,
		props: {
			get doc() {
				return props.doc;
			},
			get revealAt() {
				return props.revealAt;
			},
			get reveal() {
				return props.reveal;
			},
			host
		}
	});
	return {
		/** Shows other text, hints, settings…: whatever of the document changed. */
		update(changes: Partial<ViewerDoc>) {
			props.doc = { ...props.doc, ...changes };
		},
		/** Brings the value at a place in the text into view: the editor's cursor. */
		revealAt(offset: number) {
			props.revealAt = { offset, seq: (props.revealAt?.seq ?? 0) + 1 };
		},
		/** Brings the value at a path into view. */
		reveal(path: Path) {
			props.reveal = { path, seq: (props.reveal?.seq ?? 0) + 1 };
		},
		destroy: () => unmount(app)
	};
}
