// Decides what a change asked of a value the page shows does, the same wherever the value shows: in a
// table's cell, beside an object's label, in a list. It is refused with words, flips, or opens a field.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { FieldOptions, Path } from '@arbitrary-ui/core/infer/aui';
import { periodKey } from '@arbitrary-ui/core/infer/shapes/buckets';
import { formatValue } from '@arbitrary-ui/core/infer/values';
import { shownTimes } from '@arbitrary-ui/core/infer/values/shown-time';
import {
	typedDay,
	typedNumber,
	type TypedEdit
} from '@arbitrary-ui/core/infer/values/typed-edit';
import { readTypedQuantity } from '@arbitrary-ui/core/infer/values/typed-quantity';
import {
	booleanWrittenAs,
	dayOrderOf
} from '@arbitrary-ui/core/infer/values/written-as';
import { liveWrites } from './as-typed';
import type { RenderSettings } from './context';
import type { RowEdit } from './table/row-commands';

/** Describes a value the page shows, by what a change of it needs. */
export interface ShownValue {
	path: Path;
	/** Holds it as the data does. */
	value: unknown;
	key?: string;
	parent?: unknown;
	options?: FieldOptions;
	/** Names it to a screen reader. */
	label: string;
	/** Says why it can't be changed, where its view knows: the text holds it nowhere by itself, a formula gives it. */
	why?: string;
}

/** Says what a change of a value does. */
export type Change =
	| { refused: string }
	/** Turns true into false or back: there is nothing to type. Resolves to what went wrong. */
	| { flip: () => Promise<string | undefined> }
	/**
	 * Opens a field, `written` its value as the text writes it. `place` says where the field goes, asked
	 * whether the value takes several lines only for a text.
	 */
	| {
			written: string;
			field: (
				column: string,
				place: (text: boolean) => Partial<RowEdit>
			) => RowEdit;
	  };

/** Says why the value shown at `path` can't be changed, by what is quick to tell: for a tooltip on every value. */
export function readonlyReason(
	s: RenderSettings,
	path: Path,
	shown: unknown
): string | undefined {
	if (typeof shown === 'object' && shown !== null)
		return t('table.editSeveral');
	return s.maskedAt?.(path) ? t('value.editMasked') : undefined;
}

/** Says why a value can't be changed, asking the text too; undefined where it can, with Edit on or off. */
export const refusalOf = (
	s: RenderSettings,
	{ why, path, value }: ShownValue
) =>
	why
	?? readonlyReason(s, path, value)
	?? (s.edit ?? s.canEdit)?.refused(path, value);

/** Tells whether a change of a value opens a field, where Tab stops: not on a yes or no, which flips. */
export const takesField = (s: RenderSettings, v: ShownValue) =>
	typeof v.value !== 'boolean' && refusalOf(s, v) === undefined;

/** Decides what a change asked of a value does. */
export function changeOf(s: RenderSettings, v: ShownValue): Change {
	const { path, value } = v;
	const { edit } = s;
	const refused = refusalOf(s, v);
	const written = refused === undefined ? edit?.written(path) : undefined;
	if (!edit || written === undefined)
		return { refused: refused ?? t('table.editPlace') };
	const other =
		typeof value === 'boolean' ? booleanWrittenAs(written, !value) : undefined;
	// Of the text as it is now, whatever it is by the time it is written.
	const editing = edit.started();
	if (other !== undefined) return { flip: () => editing.write(path, other) };
	const typed = isEmpty(value)
		? typedInColumn(s, v)
		: typedValue(s, v, written);
	const write = (to: string) => editing.write(path, to);
	const toWrite = (to: string) => typed?.written(to) ?? to;
	return {
		written,
		field: (column, place) => ({
			column,
			value: typed?.text ?? written,
			label: t('table.editCell', { column: v.label }),
			...place(!typed && typeof value === 'string'),
			...(typed
				&& !isEmpty(value) && { asWritten: { value: written, save: write } }),
			...(!typed && spelledInFile(s, v) && { raw: true }),
			says: (to, plain) => {
				if (typeof value !== 'number') return undefined;
				if (!editing.turnsToText(path, plain ? to : toWrite(to)))
					return undefined;
				return to
					? t('table.editTextNow', { value: to })
					: t('table.editEmptyNow');
			},
			now: () => editing.now(path),
			opened: (finish) => editing.opened(finish),
			save: (to) => write(toWrite(to)),
			live: liveWrites(editing, (to: string, plain: boolean) =>
				write(plain ? to : toWrite(to))
			)
		})
	};
}

const isEmpty = (value: unknown) =>
	value === undefined || value === null || value === '';

/** Tells whether a value shows as a date or is a number: what a reader writes another way than the file may. */
const spelledInFile = (
	{ format }: RenderSettings,
	{ key, value, parent, options }: ShownValue
) =>
	typeof value === 'number'
	|| (!isEmpty(value)
		&& formatValue(key, value, parent, format, options).kind === 'date');

/**
 * Gives the way to fill an empty value the way the reader writes one, written as the others of its column are: a day
 * in their order, a number with their separators. None in a column of moments, whose time of day nobody typed, or
 * with nothing in it to go by.
 */
export function typedInColumn(
	s: RenderSettings,
	v: Pick<ShownValue, 'path' | 'key' | 'options' | 'label'>
): TypedEdit | undefined {
	const like = s.edit?.columnSample(v.path, (x) => !isEmpty(x));
	if (!like || /\d:\d/.test(like.written)) return undefined;
	const { value, written } = like;
	const typed = typedValue(s, { ...v, value }, written);
	return typed && { ...typed, text: '' };
}

/**
 * Gives the way to change a value as the reader writes such a value, where it shows as a date or is
 * a number and its spelling in the file has a writer. None for any other, which is changed as written.
 */
function typedValue(
	{ format, edit }: RenderSettings,
	{ path, key, value, parent, options }: ShownValue,
	written: string
): TypedEdit | undefined {
	const number = typeof value === 'number' ? value : undefined;
	if (formatValue(key, value, parent, format, options).kind !== 'date')
		return number === undefined
			? undefined
			: typedNumber(written, number, format.locale, (typed) =>
					readTypedQuantity(typed, {
						key,
						value: number,
						parent,
						format,
						options
					})
				);
	const time = shownTimes(key ?? '', format, options)(value);
	if (time === undefined) return undefined;
	const year = new Date().getFullYear();
	const day = periodKey(time, 'day');
	const was = number ?? written;
	return (
		typedDay(was, day, format.locale, year)
		// Its day and month may be alike: another date of its column tells which comes first.
		?? typedDay(was, day, format.locale, year, columnOrder())
	);

	function columnOrder() {
		const proves = (v: unknown) =>
			typeof v === 'string' && /^\d{4}-(\d\d)-(?!\1)\d\d/.test(v);
		const other = edit?.columnSample(path, proves);
		return other && dayOrderOf(other.written, String(other.value).slice(0, 10));
	}
}
