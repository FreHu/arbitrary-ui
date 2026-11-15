import type { Plugin } from '@arbitrary-ui/core/plugins';
import { pictureDocument } from './infer/picture';

/** Picture files' extensions: the formats a browser shows and their metadata is read from. */
export const PICTURE_EXTENSIONS = [
	'.jpg',
	'.jpeg',
	'.png',
	'.webp',
	'.gif',
	'.avif',
	'.heic',
	'.heif',
	'.tif',
	'.tiff',
	'.bmp'
];

/** Pictures' core half: what a host without the viewer needs, which is their file type. */
export const picturesCore = {
	name: 'pictures',
	files: [
		{
			extensions: PICTURE_EXTENSIONS,
			mime: 'image/*',
			document: (name, bytes) => pictureDocument(name, bytes)
		}
	]
} satisfies Plugin;
