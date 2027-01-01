// Draws the icons a tile names (TileIcon).
import type { Component } from 'svelte';
import type { TileIcon } from '@arbitrary-ui/core/infer/aui';
import IconFolder from '~icons/lucide/folder';
import IconFile from '~icons/lucide/file';
import IconFileText from '~icons/lucide/file-text';
import IconFileJson from '~icons/lucide/file-json';
import IconFileCode from '~icons/lucide/file-code';
import IconTable from '~icons/lucide/table';
import IconImage from '~icons/lucide/image';
import IconMusic from '~icons/lucide/music';
import IconFilm from '~icons/lucide/film';
import IconArchive from '~icons/lucide/archive';
import IconBookOpen from '~icons/lucide/book-open';
import IconFilePlus from '~icons/lucide/file-plus';
import IconFolderPlus from '~icons/lucide/folder-plus';
import IconClipboard from '~icons/lucide/clipboard';
import IconSlidersHorizontal from '~icons/lucide/sliders-horizontal';
import IconSparkles from '~icons/lucide/sparkles';
import IconCircleAlert from '~icons/lucide/circle-alert';
import IconLock from '~icons/lucide/lock';

export const TILE_DRAWINGS: Record<TileIcon, Component<{ class?: string }>> = {
	folder: IconFolder,
	file: IconFile,
	'file-text': IconFileText,
	'file-json': IconFileJson,
	'file-code': IconFileCode,
	table: IconTable,
	image: IconImage,
	music: IconMusic,
	video: IconFilm,
	archive: IconArchive,
	'book-open': IconBookOpen,
	'file-plus': IconFilePlus,
	'folder-plus': IconFolderPlus,
	clipboard: IconClipboard,
	settings: IconSlidersHorizontal,
	sparkles: IconSparkles,
	alert: IconCircleAlert,
	lock: IconLock
};
