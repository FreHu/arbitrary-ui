// File types the viewer opens in DeepSeek Harness, taken from arbitrary-ui's own registry.
import { pickerTypes, readerKindOf } from '@arbitrary-ui/core/infer/file-names';
import { fileTypeOf, fileTypes } from '@arbitrary-ui/core/plugins';
import type { DocumentPreviewDefinition } from './types';

export const ID = 'dsh-arbitrary-ui';

export interface ExtensionGroups {
	text: string[];
	markdown: string[];
	sound: string[];
	picture: string[];
	binary: string[];
	media: string[];
	/** Extensions of video file types, which Better Sidebar's media player keeps. */
	video: string[];
}

let groups: ExtensionGroups | undefined;

const stripDot = (extension: string) =>
	extension.replace(/^\./, '').toLowerCase();

/** Splits the installed file types into the families the viewer shows. */
export function extensionGroups(): ExtensionGroups {
	if (groups) return groups;
	const claimed = new Set<string>();
	const take = (extensions: readonly string[]) => {
		const out: string[] = [];
		for (const raw of extensions) {
			const ext = stripDot(raw);
			if (!ext || claimed.has(ext)) continue;
			claimed.add(ext);
			out.push(ext);
		}
		return out;
	};
	const builtIn = Object.values(pickerTypes()).flat().map(stripDot);
	const markdown = take(
		builtIn.filter((ext) => readerKindOf(`x.${ext}`) === 'markdown')
	);
	const text = take(
		builtIn.filter((ext) => readerKindOf(`x.${ext}`) !== 'markdown')
	);
	const sound: string[] = [];
	const picture: string[] = [];
	const binary: string[] = [];
	const media: string[] = [];
	const video: string[] = [];
	for (const type of fileTypes()) {
		const extensions = take(type.extensions);
		if (type.mime.startsWith('video/'))
			video.push(...type.extensions.map(stripDot));
		if (!type.document) {
			text.push(...extensions);
			continue;
		}
		if (type.mime.startsWith('audio/')) sound.push(...extensions);
		else if (type.mime.startsWith('image/')) picture.push(...extensions);
		else if (type.mime.startsWith('video/') || type.mime === 'application/pdf')
			media.push(...extensions);
		else binary.push(...extensions);
	}
	groups = { text, markdown, sound, picture, binary, media, video };
	return groups;
}

export function definitions(): DocumentPreviewDefinition[] {
	const g = extensionGroups();
	const out: DocumentPreviewDefinition[] = [];
	const add = (
		id: string,
		extensions: readonly string[],
		priority: 'builtin' | 'extension',
		binary = false
	) => {
		if (!extensions.length) return;
		out.push({
			id,
			extensions,
			...(binary && { binaryExtensions: extensions }),
			priority,
			title: () => 'Arbitrary UI',
			loading: 'renderer',
			wrap: false
		});
	};
	add(ID, g.text, 'extension');
	add(`${ID}/markdown`, g.markdown, 'builtin');
	add(`${ID}/sound`, g.sound, 'extension', true);
	add(`${ID}/picture`, g.picture, 'builtin', true);
	add(`${ID}/binary`, g.binary, 'extension', true);
	add(`${ID}/media`, g.media, 'builtin', true);
	return out;
}

export function isBinaryName(name: string): boolean {
	return fileTypeOf(name)?.document !== undefined;
}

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

export function mimeOfPath(path: string): string | undefined {
	const clean = String(path).split(/[?#]/)[0];
	const known = MIME_BY_EXTENSION[extensionOf(clean)];
	if (known) return known;
	const mime = fileTypeOf(clean)?.mime;
	return mime && !mime.includes('*') ? mime : undefined;
}

export function blobOf(path: string, data: Uint8Array<ArrayBuffer>): Blob {
	const type = mimeOfPath(path);
	return new Blob([data], type ? { type } : undefined);
}

export function extensionOf(name: string): string {
	const dot = name.lastIndexOf('.');
	return dot < 0 ? '' : name.slice(dot + 1).toLowerCase();
}

export function isPreviewablePath(path: string): boolean {
	const ext = extensionOf(path);
	const g = extensionGroups();
	return [
		...g.text,
		...g.markdown,
		...g.sound,
		...g.picture,
		...g.binary,
		...g.media
	].includes(ext);
}

/** What Better Sidebar's file viewer claims: every previewable family but markdown and media. */
export function viewerExtensions(): string[] {
	const g = extensionGroups();
	const video = new Set(g.video);
	return [
		...g.text,
		...g.sound.filter((ext) => !video.has(ext)),
		...g.picture,
		...g.binary
	];
}
