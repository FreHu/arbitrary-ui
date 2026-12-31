import {
	allowsEverySite,
	allowsSite,
	siteChoices,
	type SiteChoices
} from '@arbitrary-ui/core/infer/web-sites';
import { listOf, t } from '@arbitrary-ui/core/i18n/language.svelte';
import { mount, unmount } from 'svelte';
import { isBuilt, type AddressSettings } from './built-address';
import type { RenderSettings, WebMedia } from './context';
import {
	siteKey,
	type WaitingImage,
	type WebImages
} from './web-images.svelte';
import WebMediaDialog from './WebMediaDialog.svelte';
import { activeElement, viewerRootOf } from './active-element';

/** Holds the reader's answer: this one, nothing, or the entries to keep allowing (WebSites). */
export type WebMediaAnswer = 'once' | 'no' | string[];

/** Tells whether media at `url` loads without asking: its site is on the reader's list. */
export const allowsWeb = (m: WebMedia | undefined, url: string | undefined) =>
	!!m && !!url && allowsSite(m.sites, url);

/**
 * Tells whether an image loads without a question: its site is on the reader's list, or they answered for
 * this page. A built address (built-address.ts) needs their answer for this document, whatever the list says.
 */
export const loadsUnasked = (
	s: Pick<RenderSettings, 'webMedia'>,
	images: WebImages | undefined,
	image: WaitingImage
) =>
	(!image.built && allowsWeb(s.webMedia, image.url)) || !!images?.shows(image);

/** Tells whether the page can offer to load media from the web: the host keeps the choice, and its frame lets it load. */
export const offersWeb = (m: WebMedia | undefined) => !!m && !m.blocked;

/** Tells whether every site's media loads without asking. */
export const allowsEveryWeb = (m: WebMedia | undefined) =>
	!!m && allowsEverySite(m.sites);

/**
 * Names the sites `addresses` are on for a sentence, and counts them. Each one: a yes covers those named, and
 * no others. A title, with the sentence below it, names the first `max` and how many more.
 */
export function sitesNamed(
	addresses: readonly string[],
	max = Infinity
): { names: string; count: number } {
	const all = [...new Set(addresses.map(siteKey))];
	const more = all.length - max;
	const named =
		more > 0 ? [...all.slice(0, max), t('common.nMore', { n: more })] : all;
	return { names: listOf(named, 'conjunction'), count: all.length };
}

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
 *
 * An address a formula built holds values of the file, so no list lets it load: the question says so and
 * names the sites of everything built that waits on the page (`images`). The answer holds for those sites in
 * this document; another one asks again. It is asked on the page in every host: nothing about it is kept.
 */
export async function mayLoad(
	s: Pick<RenderSettings, 'webMedia'> & AddressSettings,
	url: string,
	{
		near = activeElement(),
		onPage,
		images
	}: {
		near?: Element | null;
		onPage?: { count: number; n: string };
		images?: WebImages;
	} = {}
): Promise<boolean> {
	const media = s.webMedia;
	if (media?.blocked) return true;
	if (isBuilt(s, url)) {
		if (images?.builtAllowed(url)) return true;
		// Read before the question: what turns up while it is open wasn't named.
		const built = [
			url,
			...(images ? [...images.built, ...images.builtSounds] : [])
		];
		const yes = (await ask(near, { url, built })) !== 'no';
		if (yes) images?.allowBuilt(built);
		return yes;
	}
	if (allowsWeb(media, url)) return true;
	if (media?.ask) return media.ask(url, onPage?.count);
	let choices: SiteChoices | undefined;
	if (media?.allow) {
		try {
			choices = siteChoices(url, await domainFinder());
		} catch {
			// Without the list of domains, the site alone.
			choices = siteChoices(url, () => null);
		}
	}
	const answer = await ask(near, { url, choices, onPage });
	if (Array.isArray(answer)) media?.allow?.(answer);
	return answer !== 'no';
}

/** Opens the question about `url` in the viewer `near` sits in, and gives the answer. */
function ask(
	near: Element | null,
	{
		url,
		...about
	}: {
		url: string;
		choices?: SiteChoices;
		onPage?: { count: number; n: string };
		built?: string[];
	}
): Promise<WebMediaAnswer> {
	const target = viewerRootOf(near);
	return new Promise((resolve) => {
		const dialog = mount(WebMediaDialog, {
			target,
			props: {
				host: about.built ? sitesNamed(about.built, 3).names : siteKey(url),
				site: siteKey(url),
				...about,
				onanswer: (a: WebMediaAnswer) => {
					// After the click that answered has finished with its button. Gone, and the focus back,
					// before the answer is acted on.
					queueMicrotask(() => {
						unmount(dialog);
						resolve(a);
					});
				}
			}
		});
	});
}
