import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { canSave } from './download';
import { toast } from './toast';

/**
 * Holds what one copy puts on the clipboard: plain text always, and HTML for the apps that paste it as
 * it shows (email, documents, spreadsheets). One entry; the app pasted into picks the format it reads,
 * and "paste as plain text" takes the text.
 */
export interface Copied {
	text: string;
	html?: string;
}

/**
 * Writes `copied` into a copy event's clipboard in place of what the browser would copy: Ctrl+C on a
 * table. Needs no permission, so it works where the clipboard API is refused (a frame, a webview). One
 * filled already stays: a button's copy passes the table the focus is in.
 */
export function fillCopy(e: ClipboardEvent, copied: Copied): boolean {
	if (!e.clipboardData || e.defaultPrevented) return false;
	e.clipboardData.setData('text/plain', copied.text);
	if (copied.html) e.clipboardData.setData('text/html', copied.html);
	e.preventDefault();
	return true;
}

/**
 * Copies through the browser's own copy command, which a click may run: it fires a copy event, which
 * fillCopy fills. Deprecated, but every browser keeps it, and unlike the clipboard API it asks for no
 * permission. Says whether it copied.
 */
function copyByCommand(copied: Copied): boolean {
	let filled = false;
	const onCopy = (e: ClipboardEvent) => {
		filled = fillCopy(e, copied);
	};
	document.addEventListener('copy', onCopy, { capture: true });
	try {
		return document.execCommand('copy') && filled;
	} catch {
		return false;
	} finally {
		document.removeEventListener('copy', onCopy, { capture: true });
	}
}

/**
 * Copies text, with HTML beside it when given; or says it couldn't. Tries the copy command first, then
 * the clipboard API, which the browser refuses when the page isn't focused, isn't served securely, or
 * sits in a frame without clipboard permission.
 */
export async function copyFormats(copied: Copied, near?: Element | null) {
	if (copyByCommand(copied)) return;
	try {
		if (!navigator.clipboard) throw new Error('No clipboard API');
		if (copied.html && navigator.clipboard.write)
			await navigator.clipboard.write([
				new ClipboardItem({
					'text/plain': new Blob([copied.text], { type: 'text/plain' }),
					'text/html': new Blob([copied.html], { type: 'text/html' })
				})
			]);
		else await navigator.clipboard.writeText(copied.text);
	} catch {
		toast(t('common.copyFailed'), near, { tone: 'error' });
	}
}

/** Copies text, or says it couldn't, as copyFormats does. */
export const copyText = (text: string, near?: Element | null) =>
	copyFormats({ text }, near);

/** Reads the page's permissions policy, under its current name or its old one; Chromium has it, Firefox and Safari don't. */
type Policy = { allowsFeature(feature: string): boolean };
const policyOf = (d: Document) =>
	(d as { permissionsPolicy?: Policy; featurePolicy?: Policy })
		.permissionsPolicy ?? (d as { featurePolicy?: Policy }).featurePolicy;

/**
 * Tells whether the page may never write to the clipboard, so trying again can't help: it has no
 * clipboard API, a frame's policy leaves `clipboard-write` out, the permission is denied, or the
 * browser refused (`e`) while the page had focus (a VS Code webview). False when the page had lost
 * focus, which a click into it fixes, or when `e` isn't the browser's refusal (the image failed).
 */
export async function clipboardRefused(e: unknown): Promise<boolean> {
	if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined')
		return true;
	if (policyOf(document)?.allowsFeature('clipboard-write') === false)
		return true;
	if (!(e instanceof DOMException)) return false;
	// Not allowed is also what a page without focus gets; any other refusal (security, an image
	// type the clipboard doesn't take) is the page's for good.
	if (e.name !== 'NotAllowedError') return true;
	try {
		const p = await navigator.permissions?.query({
			name: 'clipboard-write' as PermissionName
		});
		if (p?.state === 'denied') return true;
	} catch {
		// Firefox and Safari don't know the permission's name; focus decides.
	}
	return document.hasFocus();
}

/**
 * Copies a PNG, or says it couldn't. Only the clipboard API takes an image, and only it waits for one
 * still being drawn: the promise itself, so Safari keeps the click's permission while the image is made.
 * Where the page never allows it (clipboardRefused), the message offers to download it instead (`save`), if it can save.
 */
export async function copyImage(
	png: Promise<Blob>,
	near: Element | null | undefined,
	save: () => void
) {
	try {
		if (!navigator.clipboard?.write) throw new Error('No clipboard API');
		await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
	} catch (e) {
		if (canSave() && (await clipboardRefused(e)))
			toast(t('common.copyImageRefused'), near, {
				tone: 'warn',
				ms: 10000,
				action: { label: t('common.downloadImage'), run: save }
			});
		else toast(t('common.copyFailed'), near, { tone: 'error' });
	}
}
