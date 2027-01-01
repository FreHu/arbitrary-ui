// eslint-disable-next-line @typescript-eslint/triple-slash-reference -- the declaration is no module to import: this brings it into every program that reads image.ts
/// <reference path="../exifr.d.ts" />
// Turns an opened image file into a document: the image itself by its name (the host reads it back
// by it), then what its file says: its format and size from its headers (image-format.ts),
// and from its EXIF what took it, how, when and where.
import { finiteNumber } from '@arbitrary-ui/core/infer/guards';
import { formatCount } from '@arbitrary-ui/core/i18n/intl';
import { t } from '../i18n/index';
/** Loads exifr when an image's file is read: a page that only shows data loads none of it. */
const exifr = async () => (await import('exifr/dist/full.esm.mjs')).default;
import { imageFormat, type Animation, type ImageFormat } from './image-format';
import { setOwn } from '@arbitrary-ui/core/infer/record';

type Tags = Record<string, unknown>;

const MEDIA_TYPES: Record<Exclude<ImageFormat['format'], 'unknown'>, string> = {
	JPEG: 'image/jpeg',
	PNG: 'image/png',
	GIF: 'image/gif',
	WebP: 'image/webp',
	AVIF: 'image/avif',
	HEIC: 'image/heic',
	TIFF: 'image/tiff',
	BMP: 'image/bmp'
};

const text = (v: unknown) =>
	typeof v === 'string' && v.trim() ? v.trim() : undefined;

/** Formats an exposure as photographers write it: "1/250 s", "2 s". */
function exposure(seconds: number): string {
	if (seconds >= 1) return `${+seconds.toFixed(1)} s`;
	return `1/${Math.round(1 / seconds)} s`;
}

/**
 * Turns EXIF's "2023:05:01 14:22:10" into ISO 8601, with its offset when the file gives one
 * (OffsetTimeOriginal). Without one it stays a local time: EXIF doesn't say which zone.
 */
function taken(t: Tags): string | undefined {
	const raw =
		text(t.DateTimeOriginal) ?? text(t.CreateDate) ?? text(t.DateTime);
	const m = raw && /^(\d{4}):(\d\d):(\d\d)[ T](\d\d):(\d\d):(\d\d)/.exec(raw);
	if (!m) return undefined;
	const offset = text(t.OffsetTimeOriginal) ?? text(t.OffsetTime) ?? '';
	return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${/^[+-]\d\d:\d\d$/.test(offset) ? offset : ''}`;
}

/** Reads what took it, how, when and where, from its EXIF. */
function fromExif(t: Tags): Tags {
	const doc: Tags = {};
	const make = text(t.Make);
	const model = text(t.Model);
	const camera =
		make && model && !model.startsWith(make)
			? `${make} ${model}`
			: (model ?? make);
	const set = (key: string, v: unknown) => {
		if (v !== undefined) setOwn(doc, key, v);
	};
	set('taken', taken(t));
	set('camera', camera);
	set('lens', text(t.LensModel) ?? text(t.Lens));
	const time = finiteNumber(t.ExposureTime);
	set('exposure', time && exposure(time));
	const f = finiteNumber(t.FNumber);
	set('aperture', f && `f/${+f.toFixed(1)}`);
	set('ISO', finiteNumber(t.ISO));
	const focal = finiteNumber(t.FocalLength);
	set('focalLength', focal && `${+focal.toFixed(1)} mm`);
	set('flash', text(t.Flash));
	set('software', text(t.Software));
	set('artist', text(t.Artist));
	set('copyright', text(t.Copyright));
	set('description', text(t.ImageDescription));
	set('colorProfile', text(t.ProfileDescription));
	const latitude = finiteNumber(t.latitude);
	const longitude = finiteNumber(t.longitude);
	if (latitude !== undefined && longitude !== undefined) {
		const altitude = finiteNumber(t.GPSAltitude);
		doc.location = {
			latitude,
			longitude,
			...(altitude !== undefined && {
				altitude: `${+altitude.toFixed(1)} m`
			})
		};
	}
	return doc;
}

/** Lists the tags read: TIFF/EXIF, GPS (as decimal degrees), XMP, ICC and IPTC; raw dates. */
const READ = {
	tiff: true,
	exif: true,
	gps: true,
	xmp: true,
	icc: true,
	iptc: true,
	reviveValues: false,
	translateValues: true
};

/** Sets how much of an image a folder's table reads: its headers and EXIF sit at the start. */
const COLUMNS_READ = 256 * 1024;

/** Reads what a folder's table shows of an image (its dimensions, when and with what it was taken) from its start. */
export async function imageColumns(
	file: Blob
): Promise<Record<string, unknown>> {
	const head = new Uint8Array(await file.slice(0, COLUMNS_READ).arrayBuffer());
	const doc = await imageDocument('', head);
	const out: Record<string, unknown> = {};
	if (typeof doc.width === 'number' && typeof doc.height === 'number')
		out.dimensions = t('images.gallery.pixels', {
			width: formatCount(doc.width, undefined),
			height: formatCount(doc.height, undefined)
		});
	for (const k of ['taken', 'camera'])
		if (doc[k] !== undefined) setOwn(out, k, doc[k]);
	return out;
}

/** Lists the formats Chromium doesn't draw, though cameras and scanners write them. */
const UNDRAWN = new Set<ImageFormat['format']>(['HEIC', 'TIFF']);

/**
 * Finds out why a browser that failed to draw an image couldn't: a format it doesn't draw, with
 * the JPEG preview its EXIF carries where there is one, else a damaged or misnamed file.
 */
export async function whyUndrawn(
	bytes: Uint8Array
): Promise<
	{ format: ImageFormat['format']; preview?: Uint8Array } | { damaged: true }
> {
	const { format } = await imageFormat(bytes);
	if (!UNDRAWN.has(format)) return { damaged: true };
	try {
		return { format, preview: await (await exifr()).thumbnail(bytes) };
	} catch {
		return { format };
	}
}

/**
 * Turns an animation into what its document says of it: how long one play lasts, how often it
 * plays, and its frames as a table, each with its number, when it starts and how long it shows,
 * and the part of the image it draws.
 */
function animationDocument(a: Animation): Record<string, unknown> {
	let startMs = 0;
	const frames = a.frames.map((f, i) => {
		const row = { frame: i + 1, startMs, ...f };
		startMs += f.durationMs;
		return row;
	});
	return {
		durationMs: startMs,
		plays: a.plays === 0 ? 'forever' : a.plays,
		frames
	};
}

/**
 * Turns an opened image file into a document, with when its file last changed (`modified`, in ms)
 * where the host knows: for a screenshot, which carries no EXIF, that is when it was taken. EXIF
 * that won't parse leaves what the headers said: a damaged tag never keeps the image from opening.
 */
export async function imageDocument(
	name: string,
	bytes: Uint8Array,
	modified?: number
): Promise<Record<string, unknown>> {
	const f = await imageFormat(bytes);
	const doc: Record<string, unknown> = { image: name, format: f.format };
	// Stated, so the viewer shows it as an image whatever its name says (holiday.mp3).
	if (f.format !== 'unknown') doc.mimeType = MEDIA_TYPES[f.format];
	doc.fileSize = bytes.length;
	if (modified) doc.modified = new Date(modified).toISOString();
	for (const k of [
		'width',
		'height',
		'bitDepth',
		'color',
		'frames',
		'dpi'
	] as const)
		if (f[k] !== undefined) doc[k] = f[k];
	if (f.animation) doc.animation = animationDocument(f.animation);
	let tags: Tags | undefined;
	try {
		tags = await (await exifr()).parse(f.exif ?? bytes, READ);
	} catch {
		// No EXIF, or not readable: the headers' facts stand.
	}
	if (tags) Object.assign(doc, fromExif(tags));
	if (f.text) doc.text = f.text;
	return doc;
}
