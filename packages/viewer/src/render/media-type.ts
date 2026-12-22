// Names a file's media type by its name, for a file the host hands over as bytes alone. A browser finds out a
// PNG or an MP3 by its first bytes, but draws an SVG only when told what it is.
import { fileTypeOf } from '@arbitrary-ui/core/plugins';

const MIME_BY_EXTENSION: Record<string, string> = {
	svg: 'image/svg+xml',
	png: 'image/png',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	gif: 'image/gif',
	webp: 'image/webp',
	avif: 'image/avif',
	bmp: 'image/bmp',
	ico: 'image/x-icon',
	tif: 'image/tiff',
	tiff: 'image/tiff',
	heic: 'image/heic',
	heif: 'image/heif',
	mp3: 'audio/mpeg',
	wav: 'audio/wav',
	ogg: 'audio/ogg',
	opus: 'audio/ogg',
	m4a: 'audio/mp4',
	flac: 'audio/flac',
	aac: 'audio/aac',
	mp4: 'video/mp4',
	webm: 'video/webm',
	mov: 'video/quicktime',
	pdf: 'application/pdf'
};

/** Names the media type of the file at `path`, by its extension; undefined for one not known. */
export function mimeOfPath(path: string): string | undefined {
	const clean = path.split(/[?#]/)[0];
	const extension = /\.([^./\\]+)$/.exec(clean)?.[1].toLowerCase() ?? '';
	const known = Object.hasOwn(MIME_BY_EXTENSION, extension)
		? MIME_BY_EXTENSION[extension]
		: undefined;
	if (known) return known;
	const mime = fileTypeOf(clean)?.mime;
	return mime && !mime.includes('*') ? mime : undefined;
}

/** Gives the file at `path` its media type where the host gave it none. Copies nothing: a slice shares the bytes. */
export function typedBlob(blob: Blob, path: string): Blob {
	const type = blob.type ? undefined : mimeOfPath(path);
	return type ? blob.slice(0, blob.size, type) : blob;
}
