// Picks the icon a file shows by its type, for Files' tiles and the list of a document's files alike.
import type { TileIcon } from '@arbitrary-ui/core/infer/aui';
import { extensionOf } from '@arbitrary-ui/core/input/file-name';
import { own } from '@arbitrary-ui/core/infer/record';

/** Names the icon of a folder, and of files by their extension, by what they hold. */
export const FILE_TYPE_ICONS: Record<string, TileIcon> = {
	folder: 'folder',
	...Object.fromEntries(
		Object.entries({
			'file-json': 'json jsonc json5 ndjson jsonl geojson ipynb har',
			'file-code':
				'yaml yml xml toml ini html htm css scss less js mjs cjs jsx ts mts cts tsx svelte vue graphql gql sql py rb go rs java kt c h cpp cs php sh ps1 bat lua',
			table: 'csv tsv xlsx xls ods parquet',
			'file-text': 'md markdown txt log pdf docx doc odt rtf',
			image: 'png jpg jpeg webp gif avif heic heif tif tiff bmp svg',
			music: 'mp3 wav flac ogg oga opus m4a aac mid midi',
			video: 'mp4 webm mov mkv',
			archive: 'zip gz tgz tar 7z rar bz2 xz zst'
		} satisfies Partial<Record<TileIcon, string>>).flatMap(([icon, types]) =>
			types.split(' ').map((type) => [type, icon as TileIcon])
		)
	)
};

/** Names the icon of the file `name`; one of a type not listed is a plain file. */
export const fileIcon = (name: string): TileIcon =>
	own(FILE_TYPE_ICONS, extensionOf(name)) ?? 'file';
