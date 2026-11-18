import { mount, unmount, untrack } from 'svelte';
import type { Path } from '@arbitrary-ui/core/infer/hints';
import type { Reveal } from './render/context';
import Viewer from './Viewer.svelte';
import { shadowOf } from './render/shadow';
import type { ViewerDoc, ViewerHost } from './types';

/**
 * Puts a viewer in the page and returns its handle: for a host that isn't a Svelte app, such as
 * a webview, where messages from the editor arrive as calls. A target inside a shadow root keeps
 * the viewer's colour scheme and styles inside it (see render/shadow.ts).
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
	let atHeading = $state.raw<{ fragment: string }>();
	let searchAsked = $state.raw<{ seq: number }>();
	const app = mount(Viewer, {
		target,
		props: {
			get doc() {
				return current;
			},
			get openSearch() {
				return searchAsked;
			},
			get revealAt() {
				return at;
			},
			get reveal() {
				return shown;
			},
			get atHeading() {
				return atHeading;
			},
			host,
			// In a shadow root the scheme goes on the target: the page's html is the page's own.
			scheme: shadowOf(target) ? target : undefined
		}
	});
	// Each method reads untracked: called from a host's effect, it would make that effect depend
	// on what it writes, and run again for ever.
	return {
		/** Shows other text, hints, settings…: whatever of the document changed. */
		update(changes: Partial<ViewerDoc>) {
			current = { ...untrack(() => current), ...changes };
		},
		/** Brings the value at a place in the text into view: the editor's cursor. */
		revealAt(offset: number) {
			at = { offset, seq: (untrack(() => at)?.seq ?? 0) + 1 };
		},
		/** Brings the heading a link named into view (`install`), or says the document has none such. */
		heading(fragment: string) {
			atHeading = { fragment };
		},
		/** Brings the value at a path into view. */
		reveal(path: Path) {
			shown = { path, seq: (untrack(() => shown)?.seq ?? 0) + 1 };
		},
		/** Opens the document's search, for a host's own button (ViewerHost.opensSearch). */
		search() {
			searchAsked = { seq: (untrack(() => searchAsked)?.seq ?? 0) + 1 };
		},
		destroy: () => unmount(app)
	};
}
