// Decides what a change asked of a value the page shows does, the same wherever the value shows: in a
// table's cell, beside an object's label, in a list. It is refused with words, flips, or opens a field.
import { dateFormat } from '@arbitrary-ui/core/i18n/intl';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { isEmpty } from '@arbitrary-ui/core/infer/guards';
import type { FieldOptions, Path } from '@arbitrary-ui/core/infer/aui';
import { isNumberList } from '@arbitrary-ui/core/infer/edit-numbers';
import { periodKey } from '@arbitrary-ui/core/infer/shapes/buckets';
import { wordsOf } from '@arbitrary-ui/core/infer/keys';
import { own } from '@arbitrary-ui/core/infer/record';
import { valueText } from '@arbitrary-ui/core/infer/table';
import { codeNamed } from '@arbitrary-ui/core/infer/value-names';
import { formatValue } from '@arbitrary-ui/core/infer/values';
import {
	dateReader,
	type DateReader
} from '@arbitrary-ui/core/infer/values/dates';
import { shownTimes } from '@arbitrary-ui/core/infer/values/shown-time';
import { DAY_MS } from '@arbitrary-ui/core/infer/values/time-units';
import { readTypedTime } from '@arbitrary-ui/core/infer/values/typed-date';
import type { Clock } from '@arbitrary-ui/core/infer/values/typed-time';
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
	const like = isEmpty(value) ? likeOthers(s, v) : undefined;
	const spelled = like ? like.typed : typedValue(s, v, written);
	const typed = withNames(s, v, spelled, written);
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
			...place(!spelled && !swaps && typeof value === 'string'),
			...(swaps && { asWritten: { value: written, save: write } }),
			...((like?.raw ?? (!spelled && !swaps && spelledInFile(s, v))) && {
				raw: true
			}),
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
	typed: ColumnEdit | undefined,
	to: string,
	write: (text: string) => Promise<string | undefined>,
	swaps = false
): Promise<string | undefined> {
	if (typed?.refused?.(to)) return Promise.resolve(refusal(typed));
	return write(typed?.written(to) ?? to);

	function refusal({ example }: ColumnEdit) {
		if (swaps) return t('table.editTime');
		if (example === undefined) return t('table.editTimeColumn');
		return readTypedTime(to, undefined)
			? t('table.editTimeOther', { example })
			: t('table.editTimeMissing', { example });
	}
}

/**
 * Lets a value be changed by the name the options give it: the field opens with the name, and a name typed goes into
 * the file as its code. Anything else typed is written as `spelled` writes it. A name that doesn't lead back to this
 * value, as two codes share it, opens as the code.
 */
function withNames(
	s: RenderSettings,
	{ path, value, options }: Pick<ShownValue, 'path' | 'value' | 'options'>,
	spelled: ColumnEdit | undefined,
	written: string
): ColumnEdit | undefined {
	const values = options?.values;
	if (!values || !Object.keys(values).length) return spelled;
	const code = isEmpty(value) ? undefined : valueText(value);
	const name = code === undefined ? undefined : own(values, code);
	const leadsBack = name !== undefined && codeNamed(values, name) === code;
	return {
		...spelled,
		text: leadsBack ? name : (spelled?.text ?? written),
		written: (typed) => {
			const to = codeNamed(values, typed);
			return to === undefined ? spelled?.written(typed) : inFile(to);
		},
		refused: (typed) =>
			codeNamed(values, typed) === undefined
			&& (spelled?.refused?.(typed) ?? false)
	};

	/** Writes a code as its column does, where the file's locale reads its texts as other values: `ja` for `true`. */
	function inFile(to: string): string {
		if (!options?.reading) return to;
		const [other] =
			s.edit?.columnSamples(path, (x) => !isEmpty(x) && valueText(x) === to)
			?? [];
		return other?.written ?? to;
	}
}

/** Tells whether a value shows as a date. */
const showsDate = (
	{ format }: RenderSettings,
	{ key, value, parent, options }: ShownValue
) =>
	!isEmpty(value)
	&& formatValue(key, value, parent, format, options).kind === 'date';

/** Tells whether a value shows as a date or is a number: what a reader writes another way than the file may. */
const spelledInFile = (s: RenderSettings, v: ShownValue) =>
	typeof v.value === 'number' || showsDate(s, v);

/** Limits how many values of a column are looked at for how it writes one: each is read out of the text. */
const LOOKED = 8;

/** Describes an empty value by its place in its column. */
type ColumnPlace = Pick<ShownValue, 'path' | 'key' | 'options' | 'label'>;

/** Changes an empty value as its column writes one. */
interface ColumnEdit extends TypedEdit {
	/** Holds one of the column's dates as the reader would type it, where they have a time. */
	example?: string;
}

type Sample = { value: unknown; written: string };

/** Holds values of a column that are written one way: days, dates with a time, numbers that don't tell, or texts. */
type Way = { kind: 'day' | 'time' | 'number' | 'text'; samples: Sample[] };

/** Gives the way most of the values are written, the first of several as common. */
const commonest = (ways: readonly Way[]) =>
	ways.reduce<Way | undefined>(
		(a, b) => (a && a.samples.length >= b.samples.length ? a : b),
		undefined
	);

/** Names the spelling a date is written in, alike for all written so: its digits apart from those of a fraction left out. */
function spellingOf({ value, written }: Sample, read: DateReader): string {
	// A number's unit: how many of it make a millisecond.
	if (typeof value === 'number')
		return String(value / (read(value)?.ms ?? value));
	return written
		.replace(/(:\d\d[.,])(\d+)/, (_, before: string, digits: string) =>
			before.concat('f'.repeat(digits.length))
		)
		.replace(/\d+/g, '0')
		.replace(/[+-](?=0(:?0)?$)/, '+')
		.replace(/P(?=M$)/, 'A')
		.replace(/p(?=m$)/, 'a');
}

/** Tells whether a date is midnight on the file's own clock, as a program writes a day that it holds as a time. */
const atMidnight = ({ value }: Sample, read: DateReader) =>
	typeof value === 'number'
		? (read(value)?.ms ?? NaN) % DAY_MS === 0
		: /[T ]00:00(:00(\.0+)?)?(Z|[+-][\d:]+)?$/.test(String(value));

/** Gives the way to fill an empty value: by a name its column's values have, else as the others are written (likeOthers). */
export function likeColumn(
	s: RenderSettings,
	v: ColumnPlace
): { typed?: ColumnEdit; raw?: boolean } {
	const { typed, raw } = likeOthers(s, v);
	return { typed: withNames(s, { ...v, value: undefined }, typed, ''), raw };
}

/**
 * Gives the way to fill an empty value the way the reader writes one, written as the others of its column are: a day
 * in their order, a time in their zone, a number with their separators. One value alone may not tell (`1.234`, a
 * thousand or a fraction), so further ones are tried; dates go by the spelling most of those looked at have, days
 * and times each by their own, whatever texts are among them. `raw`: they are dates or numbers and none tells; what
 * is typed is then written as typed.
 */
function likeOthers(
	s: RenderSettings,
	v: ColumnPlace
): { typed?: ColumnEdit; raw?: boolean } {
	/** Tells whether a number may tell: one with three decimals can be read as thousands too. */
	const tells = (x: unknown) =>
		typeof x !== 'number' || !/^-?\d{1,3}\.\d{3}$/.test(String(x));
	const ways = new Map<string, Way>();
	const readDate = dateReader(wordsOf(v.key ?? '', v.options), v.options);
	const most = () => {
		const all = [...ways.values()];
		const dates = all.some((w) => w.kind === 'day' || w.kind === 'time');
		return commonest(dates ? all.filter((w) => w.kind !== 'text') : all);
	};
	for (const fits of [tells, (x: unknown) => !tells(x)]) {
		let looked = 0;
		const samples = s.edit?.columnSamples(
			v.path,
			(x) => !isEmpty(x) && fits(x)
		);
		for (const sample of samples ?? []) {
			const { value, written } = sample;
			const at = { ...v, value };
			let kind: Way['kind'];
			if (showsDate(s, at)) kind = readDate(value)?.time ? 'time' : 'day';
			else {
				const numbers = [...ways.values()].every((w) => w.kind === 'number');
				const typed = numbers ? typedValue(s, at, written) : undefined;
				if (typed) return { typed: { ...typed, text: '' } };
				kind = typeof value === 'number' ? 'number' : 'text';
			}
			const dated = kind === 'day' || kind === 'time';
			const name = dated ? `${kind} ${spellingOf(sample, readDate)}` : kind;
			const way = ways.get(name);
			if (way) way.samples.push(sample);
			else ways.set(name, { kind, samples: [sample] });
			if (++looked === LOOKED) break;
		}
		const typed =
			most()?.kind !== 'number' && datesLike(s, v, [...ways.values()]);
		if (typed) return { typed };
	}
	const kind = most()?.kind;
	return { raw: kind !== undefined && kind !== 'text' };
}

/**
 * Gives the way to write a day as the column's days are, and a date with a time as those are; where it has only one of
 * them, that one takes both. What a spelling has no writer for goes in as typed; undefined where none has one.
 */
function datesLike(
	s: RenderSettings,
	v: ColumnPlace,
	ways: readonly Way[]
): ColumnEdit | undefined {
	const days = commonest(ways.filter((w) => w.kind === 'day'));
	const times = commonest(ways.filter((w) => w.kind === 'time'));
	const day = days && dateLike(s, v, days);
	const time = times && dateLike(s, v, times);
	if (!days || !times || (!day && !time)) return day ?? time;
	const side = (typed: string) =>
		readTypedTime(typed, s.format.locale) ? time : day;
	return {
		text: '',
		example: time?.example,
		written: (typed) => side(typed)?.written(typed),
		refused: (typed) => side(typed)?.refused?.(typed) ?? false
	};
}

/** Gives the way to write a date as the values of one way are; undefined where their spelling has no writer. */
function dateLike(
	s: RenderSettings,
	v: ColumnPlace,
	{ kind, samples }: Way
): ColumnEdit | undefined {
	const read = dateReader(wordsOf(v.key ?? '', v.options), v.options);
	const dayAlone = kind === 'day' || samples.every((x) => atMidnight(x, read));
	const timeOf = shownTimes(v.key ?? '', s.format, v.options);
	// The shortest tells whether the file pads its numbers: `9:05` shows it doesn't, `10:05` could be either.
	const shortest = [...samples].sort(
		(a, b) => a.written.length - b.written.length
	);
	for (const { value, written } of shortest) {
		const typed = typedValue(s, { ...v, value }, written, { dayAlone });
		if (!typed) continue;
		const wall = timeOf(value);
		if (wall === undefined || kind === 'day') return { ...typed, text: '' };
		// A spelling whose day alone has a writer (`1.6.2026 10.30`) would take no time at all.
		if (typed.refused?.(new Date(wall).toISOString().slice(0, 16))) continue;
		const example = dateFormat(s.format.locale, {
			timeZone: 'UTC',
			year: 'numeric',
			month: 'numeric',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit'
		}).format(wall);
		return { ...typed, text: '', example };
	}
	return undefined;
}

/**
 * Gives the way to change a value as the reader writes such a value, where it shows as a date or is
 * a number and its spelling in the file has a writer. None for any other, which is changed as written.
 * `filling`: the value is a date of the column an empty one is filled like.
 */
function typedValue(
	s: RenderSettings,
	{ path, key, value, parent, options }: ShownValue,
	written: string,
	filling?: Clock['filling']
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
		sourceZone: options?.sourceZone,
		filling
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
