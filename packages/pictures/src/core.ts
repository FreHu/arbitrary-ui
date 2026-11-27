import type { Plugin } from '@arbitrary-ui/core/plugins';
import { messages, t } from './i18n/index';
import { pictureColumn } from './infer/gallery';
import { pictureColumns, pictureDocument } from './infer/picture';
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
			document: (name, bytes) => pictureDocument(name, bytes),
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
				read: pictureColumns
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
		}
	]
} satisfies Plugin;
