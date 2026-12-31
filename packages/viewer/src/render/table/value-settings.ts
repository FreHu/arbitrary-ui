/*
 * Builds the settings of a field's values from what is known of one field. Each group is about one thing (the unit, the
 * number, the dates) and says first what the file has, then what shows. It takes: its options, a value of it, how to set an option. A table's
 * column and an object's field both build theirs here, so the two can't drift apart.
 */
import { isMeasure } from '@arbitrary-ui/core/infer/values/measures';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { MessageArgs } from '@arbitrary-ui/core/i18n/message-args';
import { PERCENT_SCALES } from '@arbitrary-ui/core/infer/aui-options';
import {
	unitsLike,
	type FieldOptions,
	type Mask
} from '@arbitrary-ui/core/infer/aui';
import { CLOCK_READINGS } from '@arbitrary-ui/core/infer/values/durations';
import { unitLabel } from '@arbitrary-ui/core/infer/values/units';
import { columnUnit } from '@arbitrary-ui/core/infer/values/column-unit';
import { isPrimitive } from '@arbitrary-ui/core/infer/shape';
import { moneyOf } from '@arbitrary-ui/core/infer/values/money';
import {
	formatValue,
	type FormatOptions,
	type UnclearFix
} from '@arbitrary-ui/core/infer/values';
import { fieldKind, type FieldKind } from '../field-kinds';
import type { MenuItem } from '../menu';
import {
	datesItem,
	formatItem,
	maskItem,
	numberItem,
	settleItem,
	textItem,
	unitItem,
	type DateStyling
} from './table-menu';

/** Sets one of a field's options, or takes it away with undefined. */
export type OptionSetter = <O extends keyof FieldOptions>(
	option: O,
	value: FieldOptions[O] | undefined
) => void;

/** Says how a column shown away from its data is masked there. */
export interface MaskInData {
	/** Holds the mask in force, the reader's unsaved one included. */
	current: Mask | undefined;
	/** Says a file sets it on another key or beside another document, where this can't change it. */
	elsewhere: boolean;
}

/** Describes the field whose settings are built. */
export interface ValueField {
	/** Names the field, for what its name says of its values (`price_cents`). */
	key: string | undefined;
	/** Holds the options that apply to it now, the reader's unsaved ones included. */
	own: FieldOptions | undefined;
	/** Holds a value of it as shown, with the object it sits in; none where no value is filled. */
	sample: { value: unknown; parent: unknown } | undefined;
	/** Holds a value of it as written in the file, before any mask, for the masks' previews. */
	writtenSample: string | number | undefined;
	format: FormatOptions;
	/** Tells whether its values are amounts: Number is offered. */
	numbers: boolean;
	/** Tells whether they are money: Currency is offered. */
	money: boolean;
	/** Names what would settle an unclear value; unset, read from the sample. */
	unclearFix?: UnclearFix;
	/** Names the field that states the unit of each of its numbers, where one does. */
	unitField?: string;
	/** Says how its dates show, and sets it; unset where it holds none. */
	dates?: DateStyling;
	set: OptionSetter;
	/** Holds its mask where `own` doesn't tell it: the table shows it away from its data. 'none' offers no mask. */
	maskInData?: MaskInData | 'none';
	/** Says its numbers are read from text, so the decimal separator they are written with can be stated. */
	fromText?: boolean;
	/** Undoes what the reader set of an option: the file's own value again (see ViewChoices.putBack). */
	putBack: (option: keyof FieldOptions) => void;
}

/**
 * Lists the field's settings of its values. A field of lists or objects gets no format or
 * text style, which can't show a structure, unless one is set; a mask still redacts it.
 */
export function valueSettings(f: ValueField): MenuItem[] {
	const { own, sample, set } = f;
	const picked = pickedOf(own);
	const formatted = (options: FieldOptions) =>
		formatValue(f.key, sample!.value, sample!.parent, f.format, options);
	// Money that states its currency (`{ amount, currency }`) reads as an amount, not a structure,
	// and takes no format, scale or currency but its own.
	const stated = sample !== undefined && moneyOf(sample.value) !== undefined;
	const structure =
		sample !== undefined && !isPrimitive(sample.value) && !stated;
	const items: MenuItem[] = [];
	if (!structure || picked?.format)
		items.push(
			formatItem({
				current: picked?.format,
				preview:
					sample
					&& ((format) => {
						const shown = formatted({ ...own, format });
						// A format that can't show the value leaves it as detected, of another kind.
						return format === undefined || (!stated && shown.kind === format)
							? shown.text
							: undefined;
					}),
				set: (format) => set('format', format),
				detected: detectedName(f),
				language: {
					current: own?.language,
					set: (lang) => set('language', lang)
				}
			})
		);
	/** Tells whether the values would ask for a unit without the one stated: a few choices settle it. */
	const asksUnit = () =>
		sample !== undefined
		&& formatted({ ...own, sourceUnit: undefined }).unclearFix?.option
			=== 'sourceUnit';
	const unsettled = settleOf(
		f.unclearFix ?? (sample && formatted(own ?? {}).unclearFix),
		picked,
		asksUnit
	);
	/** Builds the line that settles what the values leave open, where it is one of `options`. */
	const settling = (...options: UnclearFix['option'][]) =>
		unsettled && options.includes(unsettled.option)
			? settle(unsettled)
			: undefined;
	const settle = (fix: UnclearFix) =>
		settleItem({
			fix,
			current: picked?.[fix.option],
			zone:
				f.format.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
			set: (value) =>
				value === undefined ? f.putBack(fix.option) : set(fix.option, value)
		});
	const unit = settling('sourceUnit', 'sourceClock');
	const clocks = own?.settledBy?.sourceClock !== undefined;
	const percent =
		sample !== undefined && formatted(own ?? {}).kind === 'percent';
	let only: MenuItem | undefined;
	if (clocks) only = settle({ option: 'sourceClock', values: CLOCK_READINGS });
	else if (percent)
		only = settle({ option: 'sourceUnit', values: PERCENT_SCALES });
	// Money and dates say what they count.
	const measured =
		(own?.sourceUnit ?? only) !== undefined
		|| (f.numbers && !f.money && !own?.currency && own?.format !== 'percent');
	if (unit ?? (measured && !stated))
		items.push(
			unitItem({
				settle: unit,
				only,
				current: clocks ? picked?.sourceClock : picked?.sourceUnit,
				byDefault: unitByDefault(f),
				set: (to) => set('sourceUnit', to)
			})
		);
	const asksSeparator = unsettled?.option === SEPARATOR.option;
	const separator =
		asksSeparator || (f.fromText && (f.numbers || own?.sourceDecimalSeparator))
			? settle(SEPARATOR)
			: undefined;
	if (f.numbers || separator)
		items.push(
			numberItem({
				own,
				money: f.money,
				numbers: f.numbers,
				stated,
				separator,
				asks: asksSeparator,
				preview: sample && ((options) => formatted(options).text),
				set
			})
		);
	const zone = settling('sourceZone');
	if (f.dates ?? zone) items.push(datesItem(f.dates, zone));
	if (!structure || own?.text || own?.ellipsis)
		items.push(
			textItem({
				styles: own?.text ?? [],
				ellipsis: own?.ellipsis,
				set: (styles) => set('text', styles),
				setEllipsis: (e) => set('ellipsis', e)
			})
		);
	if (f.maskInData !== 'none')
		items.push(
			maskItem({
				current: f.maskInData ? f.maskInData.current : own?.mask,
				elsewhere: f.maskInData?.elsewhere,
				sample: f.writtenSample,
				set: (mask) => set('mask', mask)
			})
		);
	return items;
}

/**
 * Names what settles a field's values where the data doesn't: what its unclear values ask for, or the
 * option that already settles them, so it can be changed back.
 */
function settleOf(
	fix: UnclearFix | undefined,
	own: FieldOptions | undefined,
	asksUnit: () => boolean
): UnclearFix | undefined {
	if (fix) return fix;
	if (own?.sourceZone) return { option: 'sourceZone' };
	if (own?.sourceClock)
		return { option: 'sourceClock', values: CLOCK_READINGS };
	const unit = own?.sourceUnit;
	if (unit && !isMeasure(unit) && (isScaleOfShare(unit) || asksUnit()))
		return { option: 'sourceUnit', values: unitsLike(unit) };
	if (own?.sourceDecimalSeparator) return SEPARATOR;
	return undefined;
}

/** Gives a field's options without those the app settled itself: what the reader or the aui file picked. */
function pickedOf(own: FieldOptions | undefined): FieldOptions | undefined {
	if (!own?.settledBy) return own;
	const settled = own.settledBy;
	return Object.fromEntries(
		Object.entries(own).filter(([o]) => !(o in settled) && o !== 'settledBy')
	);
}

/** Names what a field's numbers count while no unit is picked. */
function unitByDefault({ key, own, sample, format, unitField }: ValueField) {
	const { sourceUnit, sourceClock } = own?.settledBy ?? {};
	if (sourceUnit)
		return t('menu.unitFrom', {
			unit:
				own?.sourceUnit === 'percent'
					? t('menu.unitPercent')
					: String(own?.sourceUnit),
			from: sourceUnit
		});
	if (sourceClock)
		return t('menu.unitFrom', {
			unit: String(own?.sourceClock),
			from: sourceClock
		});
	const options = { ...own, sourceUnit: undefined };
	const named = key === undefined ? undefined : columnUnit(key, options);
	if (named)
		return t('menu.unitFrom', {
			unit: named.unit === 'us' ? 'µs' : unitLabel(named.unit),
			from: 'name'
		});
	if (unitField !== undefined)
		return t('menu.unitBeside', { field: unitField });
	const plain =
		!sample
		|| formatValue(key, sample.value, sample.parent, format, options).kind
			=== 'number';
	return t(plain ? 'menu.unitNone' : 'menu.unitAuto');
}

/** Tells whether a unit says how a percentage is written, which the Unit group doesn't offer. */
const isScaleOfShare = (unit: string) =>
	['fraction', 'percent', 'bp'].includes(unit);

/** Settles which mark stands before a number's decimals. */
const SEPARATOR: UnclearFix = { option: 'sourceDecimalSeparator' };

/** Names the kind a field's value is read as without a format option, and what made it so: "Money, from the name". */
function detectedName({ key, own, sample, format }: ValueField) {
	if (!sample) return undefined;
	const options = { ...own, format: undefined };
	const read = (
		name: string | undefined,
		by: FieldOptions,
		parent: unknown = sample.parent
	) => fieldKind(name, sample.value, parent, format, by);
	const kind = read(key, options);
	if (!kind) return undefined;
	// Read again without the one or the other: what changes the answer made it.
	let from: MessageArgs['menu.formatFrom']['from'] = 'values';
	if (
		own?.sourceUnit
		&& read(key, { ...options, sourceUnit: undefined }) !== kind
	)
		from = own.settledBy?.sourceUnit ?? 'unit';
	else if (
		own?.currency
		&& read(key, { ...options, currency: undefined }) !== kind
	)
		from = 'currency';
	else if (read(key, options, {}) !== kind)
		from = kind === 'money' ? 'currencyBeside' : 'beside';
	else if (read(undefined, options) !== kind) from = 'name';
	return t('menu.formatFrom', {
		// The `other` kind takes the message's own `other` line, which its arguments' type doesn't list.
		kind: t('value.fieldKind', { kind: kind as Exclude<FieldKind, 'other'> }),
		from
	});
}
