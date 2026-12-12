import { siteOf } from '@arbitrary-ui/core/infer/values/links';
import { mount, unmount } from 'svelte';
import type { RenderSettings } from './context';
import WebMediaDialog from './WebMediaDialog.svelte';
import { activeElement, viewerRootOf } from './active-element';

export type MediaKind = 'image' | 'sound' | 'video';
export type WebMediaAnswer = 'once' | 'always' | 'no';

/**
 * Decides whether `url` may load: at once when the reader turned web media on, else after asking them.
 * "Always" turns it on through the host. Never loads anything itself. The question goes into the
 * viewer `near` sits in, for its theme and styles: by default where the focus is, the control
 * that asked to play.
 */
export function mayLoad(
	s: Pick<RenderSettings, 'webMedia'>,
	url: string,
	kind: MediaKind,
	near: Element | null = activeElement()
): Promise<boolean> {
	if (s.webMedia?.on) return Promise.resolve(true);
	return new Promise((resolve) => {
		const dialog = mount(WebMediaDialog, {
			target: viewerRootOf(near),
			props: {
				host: siteOf(url) ?? url,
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
