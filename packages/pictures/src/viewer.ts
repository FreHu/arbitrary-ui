import type { ViewerPlugin } from '@arbitrary-ui/viewer/plugins';
import IconImages from '~icons/lucide/images';
import { picturesCore } from './core';
import GalleryView from './render/GalleryView.svelte';

/**
 * Picture files as the picture and what their file says about it: the document names the file,
 * which the viewer shows as an image beside the data. Several open as a gallery.
 */
export const pictures: ViewerPlugin = {
	...picturesCore,
	components: { gallery: GalleryView },
	icons: { gallery: IconImages }
};
