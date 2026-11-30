import { t } from '../i18n/index';

/** Holds what the browser couldn't draw: a damaged file, or a format it can't decode (with a preview made, if any). */
export type Undrawn = { format: string; preview?: string } | { damaged: true };

/**
 * Says why a picture isn't shown, for its tooltip: the file's missing or couldn't be read, or the
 * browser couldn't draw it. Returns undefined while nothing is wrong.
 */
export function whyNotShown(
	file: { missing: boolean; failed?: string },
	undrawn: Undrawn | undefined
): string | undefined {
	if (file.missing) return t('pictures.gallery.missing');
	if (file.failed)
		return t('pictures.gallery.readFailed', { reason: file.failed });
	if (!undrawn) return undefined;
	if ('damaged' in undrawn) return t('pictures.gallery.damaged');
	return t(
		undrawn.preview ? 'pictures.gallery.preview' : 'pictures.gallery.cantShow',
		{ format: undrawn.format }
	);
}
