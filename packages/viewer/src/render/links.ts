/** What a host did with a link in the document to a path (ViewerHost.openLink). */
export type LinkOpened =
	/** It shows the file now. */
	| { opened: true }
	/** A folder: `revealed` where the host showed it in its own list of files, else folders don't open. */
	| { folder: true; revealed?: boolean }
	/**
	 * Not in the opened folder; `like`, the path of one that is, its name in other letter case;
	 * `create` where the host can write there, which makes the file and opens it, resolving to
	 * whether it did.
	 */
	| { missing: true; like?: string; create?: () => Promise<boolean> }
	/** There, but not a file the host opens (`LICENSE` in the web app). */
	| { notShown: true }
	/** The path climbs out of the opened folder. */
	| { outside: true }
	/** The document wasn't opened from a folder: nothing beside it to open. */
	| { noFolder: true }
	/** It is there but didn't open. */
	| { failed: true };

/**
 * Opens what a link in the document names by its path (`setup.md#install`, `../README.md`, `/docs/`)
 * as the data writes it: the host resolves it with core's `linkTarget` from the document's folder
 * and says what it did.
 */
export type OpenLink = (href: string) => LinkOpened | Promise<LinkOpened>;

const slug = (text: string) =>
	text
		.trim()
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\s-]/gu, '')
		.replace(/\s+/g, '-');

/** The element a `#fragment` names in `root`: by its id, else the heading whose slug it is. */
export function headingIn(
	root: ParentNode,
	fragment: string
): HTMLElement | undefined {
	let target: HTMLElement | null;
	try {
		target = root.querySelector<HTMLElement>(`#${CSS.escape(fragment)}`);
	} catch {
		target = null;
	}
	return (
		target
		?? [...root.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6')].find(
			(h) => slug(h.textContent ?? '') === slug(fragment)
		)
	);
}

/** Scrolls to `el` and puts the keyboard there, so Tab goes on from it. */
export function goTo(el: HTMLElement) {
	el.setAttribute('tabindex', '-1');
	el.focus({ preventScroll: true });
	el.scrollIntoView({ block: 'start' });
}
