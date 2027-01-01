// Reads rows that each hold an image, for a gallery: which field holds it, in which order,
// and what the table under the thumbnails says of each.
import { isPlainObject, keyInEveryRow } from '@arbitrary-ui/core/infer/guards';
import {
	formatValue,
	type FormatOptions
} from '@arbitrary-ui/core/infer/values';
import { formatCount, numberFormat } from '@arbitrary-ui/core/i18n/intl';
import { distinctNames } from '@arbitrary-ui/core/infer/distinct-names';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import { compareNames } from '@arbitrary-ui/core/input/file-order';
import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import { t } from '../i18n/index';
import { setOwn } from '@arbitrary-ui/core/infer/record';

type Image = Record<string, unknown>;

/** Describes an image the page may show: from the opened folder by its path, or in the data. */
export type ImageSource = { local: string } | { inline: string };

/** Finds where a row's image comes from; one on the web isn't shown, as showing it would fetch it. */
export function imageSource(
	row: unknown,
	key: string
): ImageSource | undefined {
	if (!isPlainObject(row)) return undefined;
	const v = row[key];
	if (typeof v !== 'string') return undefined;
	const f = formatValue(key, v, row);
	if (f.kind !== 'image') return undefined;
	if (f.local) return { local: f.local };
	if (f.inline && f.href) return { inline: f.href };
	return undefined;
}

/**
 * Finds the key every row holds its image under, by a path in the opened folder or in the data
 * itself (a data URI, base64): what a gallery shows. Else undefined.
 */
export const imageColumn = (rows: unknown): string | undefined =>
	keyInEveryRow(rows, (r, k) => !!imageSource(r, k));

/**
 * Returns what an image is called: its file's name without the folders before it, else (one in the
 * data) the row's name or title, else its number.
 */
function imageName(row: Image, key: string, i: number): string {
	const source = imageSource(row, key);
	if (source && 'local' in source) return baseName(source.local);
	for (const k of ['name', 'title'])
		if (typeof row[k] === 'string' && row[k]) return row[k];
	return String(i + 1);
}

/**
 * Names each row's image, as `imageName` does one; files of one name in several folders by the folders too
 * (`new/logo.png`).
 */
export function imageNames(rows: Image[], key: string): string[] {
	const names = rows.map((row, i) => imageName(row, key, i));
	const files = rows.flatMap((row, i) => {
		const source = imageSource(row, key);
		return source && 'local' in source ? [{ path: source.local, i }] : [];
	});
	const paths = new Set(files.map((f) => f.path));
	// One path in several rows is one image: nothing tells it from itself.
	if (paths.size === files.length)
		distinctNames(files).forEach((name, k) => (names[files[k].i] = name));
	return names;
}

/** Finds each row's image, as `imageSource` does one. */
export const imageSources = (rows: Image[], key: string) =>
	rows.map((row) => imageSource(row, key));

/** Returns when it was taken, as written: ISO 8601, which sorts as text but for the offset. */
const takenOf = (row: Image) =>
	typeof row.taken === 'string' ? row.taken : undefined;

/** Returns when its file last changed, as written: ISO 8601 in UTC (imageDocument). */
const modifiedOf = (row: Image) =>
	typeof row.modified === 'string' ? row.modified : undefined;

export type GalleryOrder = 'name' | 'date';

/**
 * Returns the rows' indices in the order asked: by the file's name (`IMG_2` before `IMG_10`), or by
 * date: when each was taken, else when its file last changed (a screenshot's only date), the ones
 * without either last, by name.
 */
export function galleryOrder(
	rows: Image[],
	key: string,
	order: GalleryOrder
): number[] {
	const names = imageNames(rows, key);
	const name = (i: number) => names[i];
	const byName = (a: number, b: number) => compareNames(name(a), name(b));
	const at = (i: number) => {
		const s = takenOf(rows[i]) ?? modifiedOf(rows[i]);
		const ms = s === undefined ? NaN : Date.parse(s);
		return Number.isNaN(ms) ? undefined : ms;
	};
	const indices = rows.map((_, i) => i);
	if (order === 'name') return indices.sort(byName);
	return indices.sort((a, b) => {
		const x = at(a);
		const y = at(b);
		// Undated after dated, by name among themselves.
		const order = Number(x === undefined) - Number(y === undefined);
		if (order || x === undefined || y === undefined)
			return order || byName(a, b);
		return x - y || byName(a, b);
	});
}

export const DETAIL_COLUMNS = [
	'name',
	'taken',
	'modified',
	'camera',
	'fileSize',
	'dimensions',
	'location'
].map(columnKey);

/** Builds the table under the thumbnails: one row per image, keyed by its index among them. */
export function detailRows(
	rows: Image[],
	key: string,
	o: FormatOptions
): Row[] {
	const num = (v: unknown) => (typeof v === 'number' ? v : undefined);
	const degrees = (n: number) =>
		numberFormat(o.locale, { maximumFractionDigits: 5 }).format(n);
	const names = imageNames(rows, key);
	return rows.map((row, i) => {
		const width = num(row.width);
		const height = num(row.height);
		const at = isPlainObject(row.location) ? row.location : undefined;
		const latitude = num(at?.latitude);
		const longitude = num(at?.longitude);
		const cells: Record<string, unknown> = {
			name: names[i]
		};
		const set = (k: string, v: unknown) => {
			if (v !== undefined) setOwn(cells, k, v);
		};
		set('taken', takenOf(row));
		set('modified', modifiedOf(row));
		set('camera', typeof row.camera === 'string' ? row.camera : undefined);
		set('fileSize', num(row.fileSize));
		set(
			'dimensions',
			width !== undefined && height !== undefined
				? t('images.gallery.pixels', {
						width: formatCount(width, o.locale),
						height: formatCount(height, o.locale)
					})
				: undefined
		);
		set(
			'location',
			latitude !== undefined && longitude !== undefined
				? t('images.gallery.place', {
						latitude: degrees(latitude),
						longitude: degrees(longitude)
					})
				: undefined
		);
		return { key: i, cells };
	});
}

/**
 * Builds what two images compare by: everything each row holds but the image itself, under its
 * name. Two of one name (one file twice) are told apart by their number.
 */
export function comparedDetails(
	rows: Image[],
	key: string,
	names: string[]
): Record<string, Image> {
	const keys =
		new Set(names).size === names.length
			? names
			: names.map((n, i) => `${n} (${i + 1})`);
	return Object.fromEntries(
		rows.map((row, i) => [
			keys[i],
			Object.fromEntries(Object.entries(row).filter(([k]) => k !== key))
		])
	);
}

/** Returns the table's column headings, in the reader's language. */
export const detailLabels = (): Record<string, string> => ({
	name: t('images.gallery.name'),
	taken: t('images.taken'),
	modified: t('images.gallery.modified'),
	camera: t('images.camera'),
	fileSize: t('images.gallery.fileSize'),
	dimensions: t('images.dimensions'),
	location: t('images.gallery.location')
});
