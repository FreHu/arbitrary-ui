// Hands a captured response from the browser extension to the web app, tab to tab, without a
// server: the extension opens the app with `?from=extension`, the app tells it it's ready, and
// the extension posts the text. Messages between tabs, so the app's no-network policy allows it.

// Keep this format as published: an extension built from an older commit opens the deployed site, which
// moves on with every push.
import { SITE } from '../site';

export const READY = 'arbitrary-ui:ready';
export const OPEN = 'arbitrary-ui:open';

export interface Handoff {
	type: typeof OPEN;
	text: string;
	/** Holds where the response came from, a URL. */
	source: string;
	/**
	 * Names what the extension reads the text as, when it has a name: from the URL (`clippy.toml`) or
	 * the content type (`response.yaml`). Unset from an extension built before it was sent.
	 */
	name?: string;
}

/** Lists where the extension opens the app: the deployed site, or a dev server on this machine. */
export const APP_URLS = {
	web: `${SITE}app`,
	local: 'http://localhost:5317/app'
} as const;
export type AppTarget = keyof typeof APP_URLS;

export const isHandoff = (v: unknown): v is Handoff =>
	typeof v === 'object'
	&& v !== null
	&& (v as Handoff).type === OPEN
	&& typeof (v as Handoff).text === 'string'
	&& typeof (v as Handoff).source === 'string'
	&& ['string', 'undefined'].includes(typeof (v as Handoff).name);

/**
 * Checks that a message comes from an extension. Any extension passes, while ours is unpublished and
 * its id differs per machine; `receiveFromExtension` also takes it only from the page that opened it.
 */
export const fromExtension = (origin: string) =>
	origin.startsWith('chrome-extension://');

/**
 * Opens the app and sends it `text` once it says it's ready, with the name it reads as: the
 * extension's side.
 */
export function sendToApp(
	target: AppTarget,
	text: string,
	source: string,
	name?: string
) {
	const url = new URL(APP_URLS[target]);
	url.searchParams.set('from', 'extension');
	const tab = window.open(url, '_blank');
	if (!tab) return;
	const onMessage = (e: MessageEvent) => {
		if (e.source !== tab || e.data?.type !== READY) return;
		removeEventListener('message', onMessage);
		const message: Handoff = {
			type: OPEN,
			text,
			source,
			...(name && { name })
		};
		tab.postMessage(message, url.origin);
	};
	addEventListener('message', onMessage);
	// A tab that never answers (closed, or an app without this) shouldn't leave the listener.
	setTimeout(() => removeEventListener('message', onMessage), 60_000);
}

/**
 * Says, when opened by the extension, that it's ready and passes on what it's sent: the app's side. The
 * `from` parameter is dropped from the address, so a reload doesn't wait for it again.
 * `onUnreadable`: the extension sent something else, likely from a version that hands over
 * another shape.
 */
export function receiveFromExtension(
	onOpen: (h: Handoff) => void,
	onUnreadable: () => void = () => {}
) {
	const params = new URLSearchParams(location.search);
	const opener = window.opener as Window | null;
	if (params.get('from') !== 'extension' || !opener) return () => {};
	// Other extensions may post to any page: only the page that opened this one is listened to.
	const onMessage = (e: MessageEvent) => {
		if (e.source !== opener || !fromExtension(e.origin)) return;
		removeEventListener('message', onMessage);
		if (isHandoff(e.data)) onOpen(e.data);
		else onUnreadable();
	};
	addEventListener('message', onMessage);
	params.delete('from');
	const query = params.toString();
	history.replaceState(
		null,
		'',
		location.pathname + (query ? `?${query}` : '')
	);
	// The opener's origin is an extension's, unknown here; the message carries nothing private.
	opener.postMessage({ type: READY }, '*');
	return () => removeEventListener('message', onMessage);
}
