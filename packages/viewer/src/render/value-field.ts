// Decides what a change asked of a value the page shows does, the same wherever the value shows: in a
// table's cell, beside an object's label, in a list. It is refused with words, flips, or opens a field.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { isEmpty } from '@arbitrary-ui/core/infer/guards';
import type { FieldOptions, Path } from '@arbitrary-ui/core/infer/aui';
import { isNumberList } from '@arbitrary-ui/core/infer/edit-numbers';
import { periodKey } from '@arbitrary-ui/core/infer/shapes/buckets';
import { formatValue } from '@arbitrary-ui/core/infer/values';
import { shownTimes } from '@arbitrary-ui/core/infer/values/shown-time';
import {
	typedDay,
	typedNumber,
	type TypedEdit
} from '@arbitrary-ui/core/infer/values/typed-edit';
import {
	decimalOf,
	sourceReader,
	type SourceWriting
} from '@arbitrary-ui/core/infer/values/source-locale';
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
	if (typeof shown === 'object' && shown !== null && !isNumberList(shown))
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
		typeof value === 'boolean'
			? booleanWrittenAs(written, !value, sourceReader(writingIn(s, v)).words)
			: undefined;
	// Of the text as it is now, whatever it is by the time it is written.
	const editing = edit.started();
	if (other !== undefined) return { flip: () => editing.write(path, other) };
	if (isNumberList(value)) {
		const save = (to: string) => editing.write(path, to);
		return {
			written,
			field: (column, place) => ({
				column,
				value: written,
				label: t('table.editCell', { column: v.label }),
				...place(true),
				now: () => editing.now(path),
				opened: (finish) => editing.opened(finish),
				save,
				live: liveWrites(editing, save)
			})
		};
	}
	const like = isEmpty(value) ? likeColumn(s, v) : undefined;
	const typed = like ? like.typed : typedValue(s, v, written);
	const write = (to: string) => editing.write(path, to);
	const toWrite = (to: string) => typed?.written(to) ?? to;
	// Written the reader's way in the file too, there is nothing for F2 to swap to.
	const swaps = !!typed && !isEmpty(value) && typed.text !== written;
	const save = (to: string) => saveTyped(typed, to, write, swaps);
	return {
		written,
		field: (column, place) => ({
			column,
			value: typed?.text ?? written,
			label: t('table.editCell', { column: v.label }),
			...place(!typed && typeof value === 'string'),
			...(swaps && { asWritten: { value: written, save: write } }),
			...((like?.raw ?? (!typed && spelledInFile(s, v))) && { raw: true }),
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
			save,
			live: liveWrites(editing, (to: string, plain: boolean) =>
				plain ? write(to) : save(to)
			)
		})
	};
}

/** Gives how the file is stated to write a value's numbers and dates: its locale, and the field's own decimal separator. */
const writingIn = (
	{ auiOptions }: RenderSettings,
	{ options }: Pick<ShownValue, 'options'>
): SourceWriting => ({
	locale: auiOptions?.$?.sourceLocale,
	decimal: options?.sourceDecimalSeparator
});

/** Gives the decimal separator the text of a value is stated to have; undefined for a number a JSON file writes as one. */
function statedMark(
	s: RenderSettings,
	path: Path,
	options: FieldOptions | undefined
) {
	const mark = decimalOf(writingIn(s, { options }));
	return mark && s.edit?.started().turnsToText(path, 'x') ? undefined : mark;
}

/**
 * Writes what was typed in the spelling of the value it is for; refuses a time of day that has no place in it, which
 * would be lost. `swaps`: F2 shows the value as written in the file.
 */
export function saveTyped(
	typed: TypedEdit | undefined,
	to: string,
	write: (text: string) => Promise<string | undefined>,
	swaps = false
): Promise<string | undefined> {
	if (typed?.refused?.(to))
		return Promise.resolve(
			t(swaps ? 'table.editTime' : 'table.editTimeColumn')
		);
	return write(typed?.written(to) ?? to);
}

/** Tells whether a value shows as a date or is a number: what a reader writes another way than the file may. */
const spelledInFile = (
	{ format }: RenderSettings,
	{ key, value, parent, options }: ShownValue
) =>
	typeof value === 'number'
	|| (!isEmpty(value)
		&& formatValue(key, value, parent, format, options).kind === 'date');

/** Limits how many values of a column are looked at for how it writes one: each is read out of the text. */
const LOOKED = 8;

/**
 * Gives the way to fill an empty value the way the reader writes one, written as the others of its column are: a day
 * in their order, a number with their separators. One value alone may not tell (`1.234`, a thousand or a fraction),
 * so further ones are tried. `raw`: they are dates or numbers and none tells, or they are moments, whose time of day
 * a day alone doesn't give; what is typed is then written as typed.
 */
export function likeColumn(
	s: RenderSettings,
	v: Pick<ShownValue, 'path' | 'key' | 'options' | 'label'>
): { typed?: TypedEdit; raw?: boolean } {
	/** Tells whether a number may tell: one with three decimals can be read as thousands too. */
	const tells = (x: unknown) =>
		typeof x !== 'number' || !/^-?\d{1,3}\.\d{3}$/.test(String(x));
	let raw = false;
	for (const fits of [tells, (x: unknown) => !tells(x)]) {
		let looked = 0;
		const samples = s.edit?.columnSamples(
			v.path,
			(x) => !isEmpty(x) && fits(x)
		);
		for (const { value, written } of samples ?? []) {
			const typed = /\d:\d/.test(written)
				? undefined
				: typedValue(s, { ...v, value }, written);
			if (typed) return { typed: { ...typed, text: '' } };
			raw ||= spelledInFile(s, { ...v, value });
			if (!raw || ++looked === LOOKED) break;
		}
	}
	return { raw };
}

/**
 * Gives the way to change a value as the reader writes such a value, where it shows as a date or is
 * a number and its spelling in the file has a writer. None for any other, which is changed as written.
 */
function typedValue(
	s: RenderSettings,
	{ path, key, value, parent, options }: ShownValue,
	written: string
): TypedEdit | undefined {
	const { format, edit } = s;
	const shown = formatValue(key, value, parent, format, options);
	const number = typeof value === 'number' ? value : undefined;
	if (shown.kind !== 'date') {
		const n = number ?? shown.amount;
		return n === undefined
			? undefined
			: typedNumber(
					written,
					n,
					format.locale,
					(typed) =>
						readTypedQuantity(typed, {
							key,
							value: n,
							parent,
							format,
							options
						}),
					statedMark(s, path, options)
				);
	}
	const time = shownTimes(key ?? '', format, options)(value);
	if (time === undefined) return undefined;
	const clock = {
		wall: time,
		timeZone: format.timeZone,
		sourceZone: options?.sourceZone
	};
	const year = new Date().getFullYear();
	const day = periodKey(time, 'day');
	const was = number ?? written;
	return (
		typedDay(was, day, format.locale, year, undefined, clock)
		// Its day and month may be alike: another date of its column tells which comes first.
		?? typedDay(was, day, format.locale, year, columnOrder(), clock)
	);

	function columnOrder() {
		const proves = (v: unknown) =>
			typeof v === 'string' && /^\d{4}-(\d\d)-(?!\1)\d\d/.test(v);
		const [other] = edit?.columnSamples(path, proves) ?? [];
		return other && dayOrderOf(other.written, String(other.value).slice(0, 10));
	}
}
