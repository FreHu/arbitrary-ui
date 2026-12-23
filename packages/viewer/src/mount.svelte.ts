import { mount, unmount, untrack } from 'svelte';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import type { Reveal } from './render/context';
import Viewer from './Viewer.svelte';
import { shadowOf } from './render/shadow';
import type { ViewerDoc, ViewerHost } from './types';
import { BrandLicense, mountWarning } from './brand-license';

/**
 * Puts a viewer in the page and returns its handle: for a host that isn't a Svelte app, such as
 * a webview, where messages from the editor arrive as calls. A target inside a shadow root keeps
 * the viewer's color scheme and styles inside it (see render/shadow.ts).
 */
export function mountViewer(
	target: HTMLElement,
	doc: ViewerDoc,
	host: ViewerHost = {}
) {
	return mountInto(target, doc, host, false);
}

/** Holds a document for a host built in this repository: no brand options, and no line under it. */
export type OwnViewerDoc = Omit<ViewerDoc, 'brand' | 'licenseKey' | 'licensee'>;
/** Holds host callbacks for a host built in this repository: the brand warning has nothing to warn about. */
export type OwnViewerHost = Omit<ViewerHost, 'brandWarning'>;

/**
 * Puts a viewer in a page of a host built in this repository (VS Code, Orca, the DeepSeek Harness
 * plugin). It takes no brand options and draws no line under the document; `mountViewer` keeps its
 * license rule for pages built by everyone else.
 */
export const mountOwnViewer = (
	target: HTMLElement,
	doc: OwnViewerDoc,
	host: OwnViewerHost = {}
): ReturnType<typeof mountViewer> => mountInto(target, doc, host, true);

function mountInto(
	target: HTMLElement,
	doc: ViewerDoc,
	host: ViewerHost,
	own: boolean
) {
	/** Holds the document as the host gave it; `licensed`, raw state, is what shows. */
	let current = doc;
	let shown = $state.raw<Reveal>();
	let at = $state.raw<{ offset: number; seq: number }>();
	let atHeading = $state.raw<{ fragment: string }>();
	let searchAsked = $state.raw<{ seq: number }>();
	// The brand line obeys the license key, worked out again as a check ends.
	const license = own
		? undefined
		: new BrandLicense(
				() => (licensed = licensedDoc(current)),
				(w) =>
					host.brandWarning
						? host.brandWarning(w)
						: console.warn(mountWarning(w))
			);
	/** Gives the document as shown: its brand line, and the licensee it credits, as the license key allows. */
	const licensedDoc = (d: ViewerDoc): ViewerDoc => {
		const { brand, licenseKey, ...rest } = d;
		if (!license) return { ...rest, brand: false, licensee: undefined };
		return { ...rest, ...license.shown(brand, licenseKey, location) };
	};
	// Raw: a proxy can't be posted to the schema check's worker, and every update replaces the doc.
	let licensed = $state.raw(licensedDoc(doc));
	const app = mount(Viewer, {
		target,
		props: {
			get doc() {
				return licensed;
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
		/** Shows other text, options, settings…: whatever of the document changed. */
		update(changes: Partial<ViewerDoc>) {
			current = { ...current, ...changes };
			licensed = licensedDoc(current);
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
		/** Writes what is typed in an open field and closes it; resolves to whether the file took it, or nothing was open. */
		finishEdit: () => app.finishEdit(),
		destroy: () => unmount(app)
	};
}
