import { t } from '@arbitrary-ui/core/i18n/language.svelte';

/** Describes what a host did with a link in the document to a path (ViewerHost.openLink). */
export type LinkOpened =
	/** It shows the file now, scrolled to the link's heading. */
	| { opened: true }
	/** Describes a folder: `revealed` where the host showed it in its own list of files, else folders don't open. */
	| { folder: true; revealed?: boolean }
	/**
	 * Describes a file not in the opened folder in any letter case; `create` where the host can write there, which
	 * makes the file and opens it, resolving to whether it did.
	 */
	| { missing: true; create?: () => Promise<boolean> }
	/**
	 * Describes a file not in its own letter case, and in several others (`README.md` and `readme.md`, on a disk
	 * that tells them apart): their paths from the opened folder's root, for the reader to pick.
	 */
	| { several: string[] }
	/** Marks a path that is there, but not a file the host opens (`LICENSE` in the web app). */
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
export type OpenLink = (
	href: string,
	how?: LinkHow
) => LinkOpened | Promise<LinkOpened>;

/** Describes how the reader asked a link to open: `beside`, Shift held, beside what shows rather than in its place. */
export interface LinkHow {
	beside?: boolean;
}

/**
 * Builds the link to `path` (from the opened folder's root, as LinkOpened's `several` gives it) at the
 * heading `href` names: `/docs/My%20notes.md#install`.
 */
export function linkFromRoot(path: string, href: string): string {
	const hash = href.indexOf('#');
	return `/${path.split('/').map(encodeURIComponent).join('/')}${hash < 0 ? '' : href.slice(hash)}`;
}

/**
 * Works out what to tell the reader of a link the host kept shut, in their words; undefined when it
 * opened, or showed a folder in its own list. `file` is the path as the link writes it.
 */
export function shutBecause(r: LinkOpened, file: string): string | undefined {
	if ('missing' in r) return t('link.missing', { file });
	if ('several' in r) return t('link.several', { file });
	if ('outside' in r) return t('link.outside', { file });
	if ('noFolder' in r) return t('link.noFolder', { file });
	if ('notShown' in r) return t('link.notShown', { file });
	if ('failed' in r) return t('link.failed', { file });
	if ('folder' in r && !r.revealed) return t('link.folder', { file });
	return undefined;
}

const slug = (text: string) =>
	text
		.trim()
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\s-]/gu, '')
		.replace(/\s+/g, '-');

/** Finds the element a `#fragment` names in `root`: by its id, else the heading whose slug it is. */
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
