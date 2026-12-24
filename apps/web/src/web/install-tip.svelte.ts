// Says how the app can be installed in this browser, where it can: Home's tip.
import type { PlainKey } from '@arbitrary-ui/core/i18n/index';

/** Marks that the browser offers to install the app, as Chromium does where it can and hasn't. */
let offered = $state(false);
if (typeof window !== 'undefined') {
	// Heard from the start: it comes once, before Home may show.
	addEventListener('beforeinstallprompt', () => (offered = true));
	addEventListener('appinstalled', () => (offered = false));
}

/**
 * Names the sentence that says how to install the app here; undefined where it is installed, or where
 * no short way is known. Chromium says so itself. Apple's browsers never do, so theirs go by who
 * made them: Share on a phone or tablet (every browser there is Safari underneath), the File menu on
 * a Mac. Opening files from the file system comes only with a computer's install.
 */
export function installTip(): PlainKey | undefined {
	if (!matchMedia('(display-mode: browser)').matches) return undefined;
	if (offered)
		return matchMedia('(pointer: coarse)').matches
			? 'app.homeTipInstallMenu'
			: 'app.homeTipInstall';
	if (navigator.vendor !== 'Apple Computer, Inc.') return undefined;
	return navigator.maxTouchPoints > 0
		? 'app.homeTipInstallShare'
		: 'app.homeTipInstallDock';
}
