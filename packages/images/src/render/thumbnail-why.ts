import { t } from '../i18n/index';
import { localFileProblem } from '@arbitrary-ui/viewer/render/local-file-note';
import type { RenderSettings } from '@arbitrary-ui/viewer/render/context';

/** Holds what the browser couldn't draw: a damaged file, or a format it can't decode (with a preview made, if any). */
export type Undrawn = { format: string; preview?: string } | { damaged: true };

/**
 * Says why an image isn't shown, for its tooltip: the file's missing or couldn't be read, or the
 * browser couldn't draw it. Returns undefined while nothing is wrong.
 */
export function whyNotShown(
	s: Pick<RenderSettings, 'openedAlone'>,
	path: string,
	file: { missing: boolean; failed?: string },
	undrawn: Undrawn | undefined
): string | undefined {
	// A gallery names no path: its image is the one pointed at.
	const unnamed = { named: false };
	if (file.missing) return localFileProblem(s, path, undefined, unnamed);
	if (file.failed) return localFileProblem(s, path, file.failed, unnamed);
	if (!undrawn) return undefined;
	if ('damaged' in undrawn) return t('images.gallery.damaged');
	return t(
		undrawn.preview ? 'images.gallery.preview' : 'images.gallery.cantShow',
		{ format: undrawn.format }
	);
}
