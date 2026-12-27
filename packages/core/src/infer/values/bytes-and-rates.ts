// Formats sizes and rates: bytes in decimal units, bits per second, basis points.
import type { BitrateUnit, FieldOptions, SourceUnit } from '../aui';
import type { Formatted, FormatOptions } from '../values';
import { asWritten, decimalsOf, percentText } from './number-format';
import { unitKind, unitRatio } from './unit-table';
import { numberFormat } from '../../i18n/intl';
import { t } from '../../i18n/language.svelte';

/**
 * Writes bytes in decimal units, as their names say: 1,000,000,000 is 1 GB, as macOS and disk makers
 * write it. Scaling by 1024 under these names would read 953.7 MB, 7% short at GB.
 */
export function formatBytes(n: number, locale?: string): string {
	const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
	let i = 0;
	let v = Math.abs(n);
	while (v >= 1000 && i < units.length - 1) {
		v /= 1000;
		i++;
	}
	// Past the largest unit (a sentinel or a corrupted value): bytes in scientific notation, as
	// numbers do, instead of hundreds of digits.
	if (v >= 1000) {
		const sci = numberFormat(locale, {
			notation: 'scientific',
			maximumFractionDigits: 4
		}).format(n);
		return `${sci} B`;
	}
	const s = numberFormat(locale, {
		maximumFractionDigits: i === 0 ? 0 : 1
	}).format(v);
	return `${n < 0 ? '-' : ''}${s} ${units[i]}`;
}

export const bytesText = (
	n: number,
	raw: string,
	o: FormatOptions
): Formatted => ({
	kind: 'bytes',
	text: formatBytes(n, o.locale),
	title: raw,
	align: 'right'
});

const BYTES_LAST = new Set(['bytes', 'filesize']);
/**
 * Lists what a `size` is in bytes only after: `fileSize`, `diskSize`, `downloadSize`. A bare `size` is
 * GitHub's repository size in KB, an Elasticsearch page of hits, a shoe: shown as written.
 * `contentLength` is HTTP's, which states bytes.
 */
const STORED_ANY = new Set([
	'file',
	'disk',
	'memory',
	'download',
	'upload',
	'object',
	'blob',
	'attachment',
	'image',
	'video',
	'audio',
	'archive',
	'backup',
	'payload',
	'body',
	'response',
	'request'
]);

/** Decides whether a number's key says it counts bytes: `bytes`, `fileSize`, `contentLength`. */
export const namesBytes = (words: readonly string[]): boolean => {
	const last = words.at(-1) ?? '';
	return (
		BYTES_LAST.has(last)
		|| (words.length === 2 && words[0] === 'content' && last === 'length')
		|| (last === 'size' && words.length > 1 && STORED_ANY.has(words[0]))
	);
};

const BIT_ANY = new Set(['bit', 'bits']);
const isBitrateUnit = (u: SourceUnit | undefined): u is BitrateUnit =>
	u !== undefined && unitKind(u) === 'bitrate';

/**
 * Finds the unit a key states for a bitrate: `bitsPerSecond`, `bitrateKbps`, `downlinkMbps`. A bare
 * `bps` is not one: it is bits per second or basis points, so the value stays as written.
 */
export function statedBitrate(
	words: readonly string[]
): BitrateUnit | undefined {
	const last = words.at(-1);
	if (last === 'kbps') return 'kbps';
	if (last === 'mbps') return 'Mbps';
	if (
		last === 'second'
		&& words.includes('per')
		&& words.some((w) => BIT_ANY.has(w))
	)
		return 'bps';
	return undefined;
}

/** Decides whether a key may be basis points: `basisPoints` (unambiguous), an option, or a bare `bp` (base pairs too). */
const isBasisPoint = (
	words: readonly string[],
	fieldOptions?: FieldOptions
): boolean => convertsBasisPoints(words, fieldOptions) || words.at(-1) === 'bp';

/** Decides whether a key says it counts basis points: `basisPoints`. */
export const namesBasisPoints = (words: readonly string[]): boolean =>
	words.includes('basis') && words.includes('points');

/** Decides whether the value is known to be basis points, not just written with the `bp` unit. */
function convertsBasisPoints(
	words: readonly string[],
	fieldOptions?: FieldOptions
): boolean {
	return fieldOptions?.sourceUnit === 'bp' || namesBasisPoints(words);
}

/** Writes bits per second in the largest unit that keeps the number at least 1: 32.4 kb/s, 1.2 Mb/s. */
function formatBitrate(n: number, locale?: string): string {
	const units = [
		[1e9, 'gigabit-per-second'],
		[1e6, 'megabit-per-second'],
		[1e3, 'kilobit-per-second'],
		[1, 'bit-per-second']
	] as const;
	const [scale, unit] =
		units.find(([s]) => Math.abs(n) >= s) ?? units[units.length - 1];
	return numberFormat(locale, {
		style: 'unit',
		unit,
		unitDisplay: 'short',
		maximumFractionDigits: 1
	}).format(n / scale);
}

/** Writes `30 bp`, with the percent it means on hover when the key or option says basis points. */
function basisPointText(
	n: number,
	raw: string,
	o: FormatOptions,
	fieldOptions: FieldOptions | undefined,
	convert: boolean
): Formatted {
	return {
		kind: 'number',
		stated: true,
		text: `${numberFormat(o.locale, decimalsOf(fieldOptions, 6)).format(n)} bp`,
		title: convert
			? percentText(n / 100, 'percent', raw, o, {
					minimumFractionDigits: 2,
					maximumFractionDigits: 4
				}).text
			: raw,
		align: 'right'
	};
}

/** Reads a bitrate in the unit its key or option states; a bare `bitrate` may be bps or kbps. */
export function bitrateOf(
	n: number,
	raw: string,
	words: readonly string[],
	o: FormatOptions,
	fieldOptions: FieldOptions | undefined
): Formatted | undefined {
	const last = words.at(-1) ?? '';
	const bitUnit = isBitrateUnit(fieldOptions?.sourceUnit)
		? fieldOptions.sourceUnit
		: statedBitrate(words);
	if (bitUnit)
		return {
			kind: 'number',
			stated: true,
			text: formatBitrate(n * unitRatio(bitUnit, 'bps')!, o.locale),
			title: raw,
			align: 'right'
		};
	if (
		last === 'bitrate'
		|| (last === 'rate' && words.some((w) => BIT_ANY.has(w)))
	) {
		return asWritten(n, t('value.bitrateUnitUnclear'), o, {
			option: 'sourceUnit',
			values: ['bps', 'kbps', 'Mbps']
		});
	}
	return undefined;
}

/** Reads basis points, when the key or option may mean them. */
export function basisPointsOf(
	n: number,
	raw: string,
	words: readonly string[],
	o: FormatOptions,
	fieldOptions: FieldOptions | undefined
): Formatted | undefined {
	return isBasisPoint(words, fieldOptions)
		? basisPointText(
				n,
				raw,
				o,
				fieldOptions,
				convertsBasisPoints(words, fieldOptions)
			)
		: undefined;
}
