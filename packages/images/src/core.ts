import { withOptions, type Plugin } from '@arbitrary-ui/core/plugins';
import { messages, t } from './i18n/index';
import { framesOf } from './infer/frames';
import { imageColumn } from './infer/gallery';
// Reads an image file's headers and EXIF when one is opened or its columns shown.
const image = () => import('./infer/image');
import { isImage } from './infer/image-format';

/** Lists image files' extensions: the formats a browser shows and their metadata is read from. */
export const IMAGE_EXTENSIONS = [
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

/** Holds images' core half: what a host without the viewer needs, which is their file type. */
export const imagesCore = {
	name: 'images',
	messages,
	files: [
		{
			extensions: IMAGE_EXTENSIONS,
			mime: 'image/*',
			sniff: isImage,
			// An animation's times are in milliseconds by their keys; its headings say what they are.
			document: async (name, bytes, _end, file) => {
				const doc = await (
					await image()
				).imageDocument(name, bytes, file?.modified);
				return doc.animation
					? withOptions(doc, {
							startMs: { label: t('images.animation.start') },
							durationMs: { label: t('images.animation.duration') }
						})
					: doc;
			},
			columns: {
				columns: [
					{
						key: 'dimensions',
						label: () => t('images.column.dimensions')
					},
					{
						key: 'taken',
						label: () => t('images.column.taken'),
						fieldOptions: { format: 'date' }
					},
					{ key: 'camera', label: () => t('images.column.camera') }
				],
				read: async (file) => (await image()).imageColumns(file)
			},
			// Makes images opened together a gallery, in the order their names give.
			together: {
				rootOptions: { view: 'gallery' },
				label: (name) => t('images.folder.showFolder', { name }),
				title: () => t('images.folder.showFolderTitle'),
				name: () => t('images.folder.mode'),
				icon: 'gallery'
			}
		}
	],
	views: [
		{
			name: 'gallery',
			/** Finds the key each row's image is under. */
			fromOptions: (v): string | undefined => imageColumn(v),
			description:
				'Thumbnails of rows that each hold an image (a path in the opened folder, or one in the data), with their details in a table under them',
			placement: 'instead'
		},
		{
			name: 'frames',
			detect: framesOf,
			fromOptions: framesOf,
			description:
				"An animated image's frames, each as a thumbnail, above their table: a click shows one large, the arrow keys step through them",
			placement: 'above'
		}
	]
} satisfies Plugin;
