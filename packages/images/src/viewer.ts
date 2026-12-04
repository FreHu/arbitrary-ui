import type { ViewerPlugin } from '@arbitrary-ui/viewer/plugins';
import { markShownLarge } from '@arbitrary-ui/viewer/render/context';
import IconImages from '~icons/lucide/images';
import { imagesCore } from './core';
import { subjectImage } from './infer/subject';
import { lazy } from '@arbitrary-ui/viewer/render/lazy';

/** Shows a gallery, loaded when a document first shows one. */
const GalleryView = lazy(() => import('./render/GalleryView.svelte'));
/** Shows an animation's frames, loaded when a document first shows one. */
const FramesView = lazy(() => import('./render/FramesView.svelte'));

/**
 * Shows image files as the image and what their file says about it: the document names the file,
 * which the viewer shows as an image beside the data. Several open as a gallery.
 */
export const images: ViewerPlugin = {
	...imagesCore,
	components: { gallery: GalleryView, frames: FramesView },
	icons: { gallery: IconImages },
	objectLayout: () => {
		// The image a document is about (an opened image file's) shows large, in a row of
		// its own above its details; an image anywhere else in the data stays a thumbnail.
		markShownLarge(
			(key, parent, path) =>
				path?.length === 1
				&& key !== undefined
				&& key === subjectImage(parent)
		);
		return ({ value, path }) => {
			const key = path.length === 0 ? subjectImage(value) : undefined;
			return key === undefined ? {} : { wholeRow: new Set([key]) };
		};
	}
};
