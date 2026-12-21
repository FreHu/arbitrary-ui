// Reads Parquet's DECIMAL from its unscaled integer, so one wider than a double keeps its digits: the
// number stays a number, its digits remembered beside it (core's written-digits.ts).
import type { SchemaElement } from 'hyparquet';
import {
	losesDigits,
	rememberWritten
} from '@arbitrary-ui/core/infer/values/written-digits';

/**
 * Holds a DECIMAL whose digits a double can't hold: its nearest double, and its digits. Whatever puts
 * it into the document puts the number there and remembers the digits on the object holding it
 * (keepDigits).
 */
export class WideDecimal {
	readonly value: number;
	readonly text: string;
	constructor(value: number, text: string) {
		this.value = value;
		this.text = text;
	}
}

/**
 * Reads a DECIMAL from its unscaled integer and scale: a number, a BigInt when it is an integer past
 * 2^53 (as INT64 is), or a WideDecimal when its digits don't fit a double.
 */
export function decimal(
	unscaled: bigint,
	scale: number
): number | bigint | WideDecimal {
	if (scale <= 0) {
		const whole = unscaled * 10n ** BigInt(-scale);
		return BigInt(Number(whole)) === whole ? Number(whole) : whole;
	}
	const negative = unscaled < 0n;
	const digits = String(negative ? -unscaled : unscaled).padStart(
		scale + 1,
		'0'
	);
	const text = `${negative ? '-' : ''}${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
	const value = Number(text);
	return losesDigits(text, value) ? new WideDecimal(value, text) : value;
}

/**
 * Tells whether a column is a DECIMAL stored as bytes. hyparquet reads the footer's lowest and highest
 * value of such a column as bytes, where it reads those of the other decimals as numbers.
 */
export const isByteDecimal = (e: SchemaElement) =>
	e.type === 'BYTE_ARRAY'
	&& (e.converted_type === 'DECIMAL' || e.logical_type?.type === 'DECIMAL');

/** Reads a DECIMAL stored as bytes, from the column's scale as hyparquet finds it. */
export const decimalOfBytes = (bytes: Uint8Array, e: SchemaElement) =>
	decimal(
		unscaledOf(bytes),
		e.scale ?? (e.logical_type?.type === 'DECIMAL' ? e.logical_type.scale : 0)
	);

/** Reads a DECIMAL's unscaled integer from its bytes: big-endian two's complement. */
function unscaledOf(bytes: Uint8Array): bigint {
	if (!bytes.length) return 0n;
	let n = 0n;
	for (const b of bytes) n = (n << 8n) | BigInt(b);
	return bytes[0] & 0x80 ? n - (1n << BigInt(8 * bytes.length)) : n;
}

/** Returns the number a value read from the file puts into the document: a WideDecimal's double. */
export const numberOf = (read: unknown) =>
	read instanceof WideDecimal ? read.value : read;

/** Remembers a WideDecimal's digits on the object that now holds its number under `key`. */
export function keepDigits(
	holder: object,
	key: string | number,
	read: unknown
) {
	if (read instanceof WideDecimal) rememberWritten(holder, key, read.text);
}
