import {
	headingAnchor,
	headingAnchors
} from '@arbitrary-ui/core/infer/markdown/heading-anchors';
import type { LinkPlace, LinkShut } from '@arbitrary-ui/core/input/follow-link';
import { reasonOf } from '@arbitrary-ui/core/infer/guards';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { shadowOf } from './shadow';

/** Describes what a host did with a link in the document to a path (ViewerHost.openLink). */
export type LinkOpened =
	/** It shows the file now, scrolled to the link's heading. */
	| { opened: true }
	/** It leads elsewhere than to a file the host opens (core's followLink). */
	| LinkShut
	/** The document wasn't opened from a folder: nothing beside it to open. */
	| { noFolder: true }
	/** The host has the document's content alone, and no way to open a folder around it. */
	| { noFiles: true }
	/** It is there but didn't open: `reason` says why, in the host's words (English), where it knows. */
	| { failed: true; reason?: string };

/**
 * Opens what a link in the document names by its path (`setup.md#install`, `../README.md`, `/docs/`)
 * as written in the data: the host follows it with core's `followLink` from the document's folder
 * and says what it did.
 */
export interface OpenLink {
	(href: string, how?: LinkHow): LinkOpened | Promise<LinkOpened>;
	/** Tells whether the host opens this link, for one that leaves the others to the browser; unset, it takes each. */
	takes?: (href: string) => boolean;
	/**
	 * Gives the address that opens what a link leads to here, for the browser to open it in a tab and to copy it: a click
	 * with a key held, and the middle button, are then the browser's. Undefined where the link's own does.
	 */
	address?: (href: string) => string | undefined;
	/** Tells which links show as words, leading nowhere: to files whoever exported the page left out. */
	words?: (href: string) => boolean;
}

/** Says what is at each of `hrefs`, links as the document writes them, in their order; undefined where the host can't tell. */
export type LinkPlaces = (
	hrefs: readonly string[]
) => Promise<readonly LinkPlace[] | undefined>;

/** Describes how the reader asked a link to open: `beside`, Shift held, beside what shows rather than in its place. */
export interface LinkHow {
	beside?: boolean;
}

/** Holds a link's address as the document writes it, where it has one that opens here (OpenLink.address). */
const WRITTEN = 'auHref';

/** Gives a link's address as the document writes it. */
export const hrefOf = (a: HTMLAnchorElement) =>
	a.dataset[WRITTEN] ?? a.getAttribute('href') ?? '';

/** Gives a link the address that opens it here, before the browser reads it: as the pointer or the keyboard comes to it. */
export function addressed(a: HTMLAnchorElement, open: OpenLink | undefined) {
	const to = open?.address?.(hrefOf(a));
	if (to === undefined || a.getAttribute('href') === to) return;
	a.dataset[WRITTEN] ??= a.getAttribute('href') ?? '';
	a.href = to;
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
 * opened, or showed a folder in its own list. `file` is the path as written in the link.
 */
export function shutBecause(r: LinkOpened, file: string): string | undefined {
	if ('missing' in r) return t('link.missing', { file });
	if ('several' in r) return t('link.several', { file });
	if ('outside' in r) return t('link.outside', { file });
	if ('noFolder' in r) return t('link.noFolder', { file });
	if ('noFiles' in r) return t('link.noFiles', { file });
	if ('notShown' in r) return t('link.notShown', { file });
	if ('failed' in r)
		return r.reason
			? t('link.failedBecause', { file, reason: reasonOf(r.reason) })
			: t('link.failed', { file });
	if ('folder' in r && !r.revealed) return t('link.folder', { file });
	return undefined;
}

/**
 * Finds the element a `#fragment` names in `root`: by its id, else the markdown heading whose anchor
 * it is, a repeated heading numbered as GitHub does (`#install-1` for the second "Install").
 */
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
	if (target) return target;
	const headings = [
		...root.querySelectorAll<HTMLElement>(
			'.au-markdown :is(h1, h2, h3, h4, h5, h6)'
		)
	];
	const texts = headings.map((h) => h.textContent ?? '');
	const asked = headingAnchor(fragment);
	const found = headingAnchors(texts).indexOf(asked);
	if (found >= 0) return headings[found];
	// GitHub drops text in angle brackets as a tag it doesn't know: `## List<int>` is `#list` there.
	const github = headingAnchors(texts.map((x) => x.replace(BRACKETED, '')));
	return headings[github.indexOf(asked)];
}

/** Matches text in angle brackets that reads as a tag. */
const BRACKETED = /<\/?[a-z][^<>]*>/gi;

/**
 * Scrolls to `el` and puts the keyboard there, so Tab goes on from it. Only the box the document
 * scrolls in moves: scrolling the page around it too would put a page's own sticky header over `el`
 * (a viewer embedded in a landing page).
 */
export function goTo(el: HTMLElement) {
	el.setAttribute('tabindex', '-1');
	el.focus({ preventScroll: true });
	const box = scrollerOf(el);
	const page = box ?? document.scrollingElement ?? document.documentElement;
	const top =
		page.scrollTop
		+ el.getBoundingClientRect().top
		- (box ? box.getBoundingClientRect().top : 0)
		- parseFloat(getComputedStyle(el).scrollMarginTop || '0');
	glide(box ?? window, page.scrollTop, top, page.clientHeight);
}

/**
 * Scrolls `scroller` from `from` to `to`, gliding so the reader sees which way it went: a long way
 * jumps to a screen (`screen`) short of `to` first, as a glide over the whole of it would take a
 * second. At once where the system asks for less motion.
 */
function glide(
	scroller: HTMLElement | Window,
	from: number,
	to: number,
	screen: number
) {
	if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
		scroller.scrollTo({ top: to, behavior: 'instant' });
		return;
	}
	if (Math.abs(to - from) > screen)
		scroller.scrollTo({
			top: to - Math.sign(to - from) * screen,
			behavior: 'instant'
		});
	scroller.scrollTo({ top: to, behavior: 'smooth' });
}

/** Finds the nearest box `el` scrolls in, across a shadow root's edge; undefined when it's the window. */
export function scrollerOf(el: HTMLElement): HTMLElement | undefined {
	let at: Element | null = el.parentElement;
	while (at) {
		if (at === document.documentElement || at === document.body) return;
		if (/auto|scroll|overlay/.test(getComputedStyle(at).overflowY))
			return at as HTMLElement;
		at = at.parentElement ?? shadowOf(at)?.host ?? null;
	}
	return undefined;
}
