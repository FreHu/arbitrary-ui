import { mount, unmount } from 'svelte';
import type { RenderSettings } from './context';
import WebMediaDialog from './WebMediaDialog.svelte';

export type MediaKind = 'image' | 'sound' | 'video';
export type WebMediaAnswer = 'once' | 'always' | 'no';

/** The site a link is on, as the dialog names it: `cdn.example.com`. */
export function siteOf(url: string): string {
	try {
		return new URL(url).host || url;
	} catch {
		return url;
	}
}

/**
 * Whether `url` may load: at once when the reader turned web media on, else after asking them;
 * never where the host's page blocks the web. "Always" turns it on through the host. Never loads
 * anything itself.
 */
export function mayLoad(
	s: Pick<RenderSettings, 'webMedia' | 'blocksWebMedia'>,
	url: string,
	kind: MediaKind
): Promise<boolean> {
	if (s.blocksWebMedia) return Promise.resolve(false);
	if (s.webMedia?.on) return Promise.resolve(true);
	return new Promise((resolve) => {
		const dialog = mount(WebMediaDialog, {
			target: document.body,
			props: {
				host: siteOf(url),
				kind,
				canAlways: !!s.webMedia,
				onanswer: (a: WebMediaAnswer) => {
					if (a === 'always') s.webMedia?.turnOn();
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
