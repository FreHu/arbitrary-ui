import type { ViewerPlugin } from '@arbitrary-ui/viewer/plugins';
import { picturesCore } from './core';

/**
 * Picture files as the picture and what their file says about it. Nothing to draw of its own:
 * the document names the file, which the viewer shows as an image beside the data.
 */
export const pictures: ViewerPlugin = { ...picturesCore };
