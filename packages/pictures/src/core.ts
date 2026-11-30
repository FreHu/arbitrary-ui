import { withOptions, type Plugin } from '@arbitrary-ui/core/plugins';
import { messages, t } from './i18n/index';
import { framesOf } from './infer/frames';
import { pictureColumn } from './infer/gallery';
// Reads a picture file's headers and EXIF when one is opened or its columns shown.
const picture = () => import('./infer/picture');
import { isPicture } from './infer/picture-format';

/** Lists picture files' extensions: the formats a browser shows and their metadata is read from. */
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

/** Holds pictures' core half: what a host without the viewer needs, which is their file type. */
export const picturesCore = {
	name: 'pictures',
	messages,
	files: [
		{
			extensions: PICTURE_EXTENSIONS,
			mime: 'image/*',
			sniff: isPicture,
			// An animation's times are in milliseconds by their keys; its headings say what they are.
			document: async (name, bytes, _end, file) => {
				const doc = await (
					await picture()
				).pictureDocument(name, bytes, file?.modified);
				return doc.animation
					? withOptions(doc, {
							startMs: { label: t('pictures.animation.start') },
							durationMs: { label: t('pictures.animation.duration') }
						})
					: doc;
			},
			columns: {
				columns: [
					{
						key: 'dimensions',
						label: () => t('pictures.column.dimensions')
					},
					{
						key: 'taken',
						label: () => t('pictures.column.taken'),
						fieldOptions: { format: 'date' }
					},
					{ key: 'camera', label: () => t('pictures.column.camera') }
				],
				read: async (file) => (await picture()).pictureColumns(file)
			},
			// Makes pictures opened together a gallery, in the order their names give.
			together: {
				rootOptions: { view: 'gallery' },
				label: (name) => t('pictures.folder.showFolder', { name }),
				title: () => t('pictures.folder.showFolderTitle'),
				name: () => t('pictures.folder.mode'),
				icon: 'gallery'
			}
		}
	],
	views: [
		{
			name: 'gallery',
			/** Finds the key each row's picture is under. */
			fromOptions: (v): string | undefined => pictureColumn(v),
			description:
				'Thumbnails of rows that each hold a picture (a path in the opened folder, or one in the data), with their details in a table under them',
			placement: 'instead'
		},
		{
			name: 'frames',
			detect: framesOf,
			fromOptions: framesOf,
			description:
				"An animated picture's frames, each as a thumbnail, above their table: a click shows one large, the arrow keys step through them",
			placement: 'above'
		}
	]
} satisfies Plugin;
