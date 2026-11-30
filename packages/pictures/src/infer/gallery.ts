// Reads rows that each hold a picture, for a gallery: which field holds it, in which order,
// and what the table under the thumbnails says of each.
import { isPlainObject, keyInEveryRow } from '@arbitrary-ui/core/infer/guards';
import {
	formatValue,
	type FormatOptions
} from '@arbitrary-ui/core/infer/values';
import { formatCount, numberFormat } from '@arbitrary-ui/core/i18n/intl';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import { t } from '../i18n/index';

type Picture = Record<string, unknown>;

/** Describes a picture as an image the page may show: from the opened folder by its path, or in the data. */
export type PictureSource = { local: string } | { inline: string };

/** Finds where a row's picture comes from; one on the web isn't shown, as showing it would fetch it. */
export function pictureSource(
	row: unknown,
	key: string
): PictureSource | undefined {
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
 * Finds the key every row holds its picture under, by a path in the opened folder or in the data
 * itself (a data URI, base64): what a gallery shows. Else undefined.
 */
export const pictureColumn = (rows: unknown): string | undefined =>
	keyInEveryRow(rows, (r, k) => !!pictureSource(r, k));

/**
 * Returns what a picture is called: its file's name without the folders before it, else (one in the
 * data) the row's name or title, else its number.
 */
export function pictureName(row: Picture, key: string, i: number): string {
	const source = pictureSource(row, key);
	if (source && 'local' in source) return baseName(source.local);
	for (const k of ['name', 'title'])
		if (typeof row[k] === 'string' && row[k]) return row[k];
	return String(i + 1);
}

/** Names each row's picture, as `pictureName` does one. */
export const pictureNames = (rows: Picture[], key: string) =>
	rows.map((row, i) => pictureName(row, key, i));

/** Finds each row's picture, as `pictureSource` does one. */
export const pictureSources = (rows: Picture[], key: string) =>
	rows.map((row) => pictureSource(row, key));

/** Returns when it was taken, as written: ISO 8601, which sorts as text but for the offset. */
const takenOf = (row: Picture) =>
	typeof row.taken === 'string' ? row.taken : undefined;

/** Returns when its file last changed, as written: ISO 8601 in UTC (pictureDocument). */
const modifiedOf = (row: Picture) =>
	typeof row.modified === 'string' ? row.modified : undefined;

export type GalleryOrder = 'name' | 'date';

/**
 * Returns the rows' indices in the order asked: by the file's name (`IMG_2` before `IMG_10`), or by
 * date: when each was taken, else when its file last changed (a screenshot's only date), the ones
 * without either last, by name.
 */
export function galleryOrder(
	rows: Picture[],
	key: string,
	order: GalleryOrder
): number[] {
	const names = rows.map((r, i) => pictureName(r, key, i));
	const name = (i: number) => names[i];
	const byName = (a: number, b: number) =>
		name(a).localeCompare(name(b), undefined, { numeric: true });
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

/** Builds the table under the thumbnails: one row per picture, keyed by its index among them. */
export function detailRows(
	rows: Picture[],
	key: string,
	o: FormatOptions
): Row[] {
	const num = (v: unknown) => (typeof v === 'number' ? v : undefined);
	const degrees = (n: number) =>
		numberFormat(o.locale, { maximumFractionDigits: 5 }).format(n);
	return rows.map((row, i) => {
		const width = num(row.width);
		const height = num(row.height);
		const at = isPlainObject(row.location) ? row.location : undefined;
		const latitude = num(at?.latitude);
		const longitude = num(at?.longitude);
		const cells: Record<string, unknown> = {
			name: pictureName(row, key, i)
		};
		const set = (k: string, v: unknown) => {
			if (v !== undefined) cells[k] = v;
		};
		set('taken', takenOf(row));
		set('modified', modifiedOf(row));
		set('camera', typeof row.camera === 'string' ? row.camera : undefined);
		set('fileSize', num(row.fileSize));
		set(
			'dimensions',
			width !== undefined && height !== undefined
				? t('pictures.gallery.pixels', {
						width: formatCount(width, o.locale),
						height: formatCount(height, o.locale)
					})
				: undefined
		);
		set(
			'location',
			latitude !== undefined && longitude !== undefined
				? t('pictures.gallery.place', {
						latitude: degrees(latitude),
						longitude: degrees(longitude)
					})
				: undefined
		);
		return { key: i, cells };
	});
}

/**
 * Builds what two pictures compare by: everything each row holds but the picture itself, under its
 * name. Two of one name (a file against its earlier version) are told apart by their number.
 */
export function comparedDetails(
	rows: Picture[],
	key: string,
	names: string[]
): Record<string, Picture> {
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
	name: t('pictures.gallery.name'),
	taken: t('pictures.gallery.taken'),
	modified: t('pictures.gallery.modified'),
	camera: t('pictures.gallery.camera'),
	fileSize: t('pictures.gallery.fileSize'),
	dimensions: t('pictures.gallery.dimensions'),
	location: t('pictures.gallery.location')
});
