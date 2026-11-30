import type { ViewerPlugin } from '@arbitrary-ui/viewer/plugins';
import { markShownLarge } from '@arbitrary-ui/viewer/render/context';
import IconImages from '~icons/lucide/images';
import { picturesCore } from './core';
import { subjectPicture } from './infer/subject';
import { lazy } from '@arbitrary-ui/viewer/render/lazy';

/** Shows a gallery, loaded when a document first shows one. */
const GalleryView = lazy(() => import('./render/GalleryView.svelte'));
/** Shows an animation's frames, loaded when a document first shows one. */
const FramesView = lazy(() => import('./render/FramesView.svelte'));

/**
 * Shows picture files as the picture and what their file says about it: the document names the file,
 * which the viewer shows as an image beside the data. Several open as a gallery.
 */
export const pictures: ViewerPlugin = {
	...picturesCore,
	components: { gallery: GalleryView, frames: FramesView },
	icons: { gallery: IconImages },
	objectLayout: () => {
		// The picture a document is about (an opened picture file's) shows large, in a row of
		// its own above its details; a picture anywhere else in the data stays a thumbnail.
		markShownLarge(
			(key, parent, path) =>
				path?.length === 1
				&& key !== undefined
				&& key === subjectPicture(parent)
		);
		return ({ value, path }) => {
			const key = path.length === 0 ? subjectPicture(value) : undefined;
			return key === undefined ? {} : { wholeRow: new Set([key]) };
		};
	}
};
