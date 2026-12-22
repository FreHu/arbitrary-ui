// Turns a value the page shows into a field that changes it in the text, the same one wherever the
// value shows: in a table's cell, beside an object's label, in a list.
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
import { booleanWrittenAs } from '@arbitrary-ui/core/infer/values/written-as';
import type { RenderSettings } from './context';
import type { RowEdit } from './table/row-commands';

/** Describes a value to change: where it is, and what tells how the reader writes it. */
export interface ChangedValue {
	path: Path;
	held: unknown;
	/** Holds it as written in the text (writtenAt). */
	written: string;
	/** Names it to a screen reader. */
	label: string;
	/** Tells the day it shows, where it shows as a date: undefined for a date with no day to tell. */
	day?: { shown: string | undefined };
}

/**
 * Reads the value at `path` as written in the text, for a field to start from; undefined where it
 * can't be changed, a masked one among them: the field would show what the mask hides.
 */
export const writtenAt = (s: RenderSettings, path: Path): string | undefined =>
	s.maskedAt?.(path) ? undefined : s.edit?.written(path);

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

/** Says why the value shown at `path` can't be changed, asking the text too; undefined where it can. */
export const refusalAt = (s: RenderSettings, path: Path, shown: unknown) =>
	readonlyReason(s, path, shown) ?? s.edit?.refused(path, shown);

/** Tells the day a value shows, where it shows as a date (ChangedValue's `day`). */
export function dayOf(
	s: RenderSettings,
	key: string | undefined,
	held: unknown,
	parent: unknown,
	options: FieldOptions | undefined
): ChangedValue['day'] {
	if (formatValue(key, held, parent, s.format, options).kind !== 'date')
		return undefined;
	const time = shownTimes(key ?? '', s.format, options)(held);
	return { shown: time === undefined ? undefined : periodKey(time, 'day') };
}

/**
 * Gives the way to change a value as the reader writes such a value, where it shows as a date or is
 * a number and its spelling in the file has a writer. None for any other, which is changed as written.
 */
function typedValue(
	{ held, written, day }: ChangedValue,
	locale: string | undefined
): TypedEdit | undefined {
	if (day)
		return day.shown === undefined
			? undefined
			: typedDay(
					typeof held === 'number' ? held : written,
					day.shown,
					locale,
					new Date().getFullYear()
				);
	return typeof held === 'number'
		? typedNumber(written, held, locale)
		: undefined;
}

/**
 * Turns true into false or back, written as the file writes it: there is nothing to type. Resolves
 * to what went wrong; undefined for a value that is neither, which takes a field.
 */
export function flipped(
	s: RenderSettings,
	{ path, held, written }: ChangedValue
): Promise<string | undefined> | undefined {
	if (typeof held !== 'boolean') return undefined;
	const other = booleanWrittenAs(written, !held);
	return other === undefined ? undefined : s.edit?.write(path, other);
}

/**
 * Makes the field for a value: a date or a number in the reader's spelling, written back in the
 * file's, anything else as written. `place` says where the field goes, asked whether the value takes
 * several lines only for a text.
 */
export function valueEdit(
	s: RenderSettings,
	v: ChangedValue,
	column: string,
	place: (text: boolean) => Partial<RowEdit>
): RowEdit {
	const { path, written, label } = v;
	const typed = typedValue(v, s.format.locale);
	// Of the text as it is now, whatever it is by the time the field closes.
	const editing = s.edit?.started();
	const write = (to: string) =>
		editing?.write(path, to) ?? Promise.resolve(t('table.editPlace'));
	return {
		column,
		value: typed?.text ?? written,
		label: t('table.editCell', { column: label }),
		...place(!typed && typeof v.held === 'string'),
		...(typed && { asWritten: { value: written, save: write } }),
		now: () => editing?.now(path),
		save: (to) => write(typed?.written(to) ?? to)
	};
}
