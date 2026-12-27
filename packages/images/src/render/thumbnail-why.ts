import { t } from '../i18n/index';
import { reasonOf } from '@arbitrary-ui/core/infer/guards';

/** Holds what the browser couldn't draw: a damaged file, or a format it can't decode (with a preview made, if any). */
export type Undrawn = { format: string; preview?: string } | { damaged: true };

/**
 * Says why an image isn't shown, for its tooltip: the file's missing or couldn't be read, or the
 * browser couldn't draw it. Returns undefined while nothing is wrong.
 */
export function whyNotShown(
	file: { missing: boolean; failed?: string },
	undrawn: Undrawn | undefined
): string | undefined {
	if (file.missing) return t('images.gallery.missing');
	if (file.failed)
		return t('images.gallery.readFailed', { reason: reasonOf(file.failed) });
	if (!undrawn) return undefined;
	if ('damaged' in undrawn) return t('images.gallery.damaged');
	return t(
		undrawn.preview ? 'images.gallery.preview' : 'images.gallery.cantShow',
		{ format: undrawn.format }
	);
}
