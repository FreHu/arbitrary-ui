import { siteOf } from '@arbitrary-ui/core/infer/values/links';
import {
	allowsEverySite,
	allowsSite,
	siteChoices,
	type SiteChoices
} from '@arbitrary-ui/core/infer/web-sites';
import { mount, unmount } from 'svelte';
import type { RenderSettings, WebMedia } from './context';
import WebMediaDialog from './WebMediaDialog.svelte';
import { activeElement, viewerRootOf } from './active-element';

export type MediaKind = 'image' | 'sound' | 'video';
/** Holds the reader's answer: this one, nothing, or the entries to keep allowing (WebSites). */
export type WebMediaAnswer = 'once' | 'no' | string[];

/** Tells whether media at `url` loads without asking: its site is on the reader's list. */
export const allowsWeb = (m: WebMedia | undefined, url: string | undefined) =>
	!!m && !!url && allowsSite(m.sites, url);

/** Tells whether the page can offer to load media from the web: the host keeps the choice, and its frame lets it load. */
export const offersWeb = (m: WebMedia | undefined) => !!m && !m.blocked;

/** Tells whether every site's media loads without asking. */
export const allowsEveryWeb = (m: WebMedia | undefined) =>
	!!m && allowsEverySite(m.sites);

/**
 * Finds the domain one registers for a host (`bbc.co.uk` for `www.bbc.co.uk`), from the Public Suffix
 * List, loaded with the first question (~50 KB gzipped).
 */
export async function domainFinder(): Promise<(host: string) => string | null> {
	const { getDomain } = await import('tldts');
	return (host) => getDomain(host, { allowPrivateDomains: true });
}

/**
 * Decides whether `url` may load: at once when its site is on the reader's list, else after asking
 * them. The question offers this one, or to keep allowing its site or its domain where the host keeps
 * the list; never every site, which is a choice made in the settings only. A host that asks in its own
 * window (`WebMedia.ask`) asks there. Never loads anything itself. The question goes into the viewer
 * `near` sits in, for its theme and styles: by default where the focus is, the control that asked to
 * play. Where the host's frame blocks the web there is nothing to ask: the player tries, and says that it
 * failed. With `onPage`, it asks about that many images from `url`'s site waiting on the page, not
 * `url` alone: "once" then means those.
 */
export async function mayLoad(
	s: Pick<RenderSettings, 'webMedia'>,
	url: string,
	kind: MediaKind,
	near: Element | null = activeElement(),
	onPage?: { count: number; n: string }
): Promise<boolean> {
	const media = s.webMedia;
	if (media?.blocked || allowsWeb(media, url)) return true;
	if (media?.ask) return media.ask(url, kind, onPage?.count);
	let choices: SiteChoices | undefined;
	if (media?.allow) {
		try {
			choices = siteChoices(url, await domainFinder());
		} catch {
			// Without the list of domains, the site alone.
			choices = siteChoices(url, () => null);
		}
	}
	const target = viewerRootOf(near);
	return new Promise((resolve) => {
		const dialog = mount(WebMediaDialog, {
			target,
			props: {
				host: siteOf(url) ?? url,
				kind,
				choices,
				onPage,
				onanswer: (a: WebMediaAnswer) => {
					if (Array.isArray(a)) media?.allow?.(a);
					resolve(a !== 'no');
					// After the click that answered has finished with its button.
					queueMicrotask(() => {
						unmount(dialog);
					});
				}
			}
		});
	});
}
