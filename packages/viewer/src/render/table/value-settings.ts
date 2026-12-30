/*
 * Builds the settings for how a field's values read (format, number, what an unclear value means, text,
 * mask) from what is known of one field: its options, a value of it, how to set an option. A table's
 * column and an object's field both build theirs here, so the two can't drift apart.
 */
import { isMeasure } from '@arbitrary-ui/core/infer/values/measures';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { unitsLike, type FieldOptions } from '@arbitrary-ui/core/infer/aui';
import { CLOCK_READINGS } from '@arbitrary-ui/core/infer/values/durations';
import { unitOf } from '@arbitrary-ui/core/infer/values/units';
import { keyWords } from '@arbitrary-ui/core/infer/keys';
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
	formatItem,
	maskItem,
	numberItem,
	settleItem,
	textItem,
	unitItem
} from './table-menu';

/** Sets one of a field's options, or takes it away with undefined. */
export type OptionSetter = <O extends keyof FieldOptions>(
	option: O,
	value: FieldOptions[O] | undefined
) => void;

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
	set: OptionSetter;
	/** Says its numbers are read from text, so the decimal separator they are written with can be stated. */
	fromText?: boolean;
	/** Undoes what the reader set of an option: the file's own value again (see ViewChoices.putBack). */
	putBack: (option: keyof FieldOptions) => void;
}

/**
 * Lists the field's settings for how its values read. A field of lists or objects gets no format or
 * text style, which can't show a structure, unless one is set; a mask still redacts it.
 */
export function valueSettings(f: ValueField): MenuItem[] {
	const { own, sample, set } = f;
	const formatted = (options: FieldOptions) =>
		formatValue(f.key, sample!.value, sample!.parent, f.format, options);
	// Money that states its currency (`{ amount, currency }`) reads as an amount, not a structure,
	// and takes no format, scale or currency but its own.
	const stated = sample !== undefined && moneyOf(sample.value) !== undefined;
	const structure =
		sample !== undefined && !isPrimitive(sample.value) && !stated;
	const items: MenuItem[] = [];
	if (!structure || own?.format)
		items.push(
			formatItem({
				current: own?.format,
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
	if (f.numbers)
		items.push(
			numberItem({
				own,
				money: f.money,
				stated,
				preview: sample && ((options) => formatted(options).text),
				set
			})
		);
	const marked = f.fromText && (f.numbers || own?.sourceDecimalSeparator);
	/** Tells whether the values would ask for a unit without the one stated: a few choices settle it. */
	const asksUnit = () =>
		sample !== undefined
		&& formatted({ ...own, sourceUnit: undefined }).unclearFix?.option
			=== 'sourceUnit';
	const unsettled = settleOf(
		f.unclearFix ?? (sample && formatted(own ?? {}).unclearFix),
		own,
		asksUnit
	);
	// Money and dates say what they count.
	const measured =
		own?.sourceUnit !== undefined
		|| (f.numbers && !f.money && !own?.currency && own?.format !== 'percent');
	if (measured && !stated && unsettled?.option !== 'sourceUnit')
		items.push(
			unitItem({
				current: own?.sourceUnit,
				preview: sample && formatted({ ...own, sourceUnit: undefined }).text,
				set: (unit) => set('sourceUnit', unit)
			})
		);
	for (const fix of [
		...(unsettled && !(marked && unsettled.option === SEPARATOR.option)
			? [unsettled]
			: []),
		...(marked ? [SEPARATOR] : [])
	])
		items.push(
			settleItem({
				fix,
				current: own?.[fix.option],
				zone:
					f.format.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
				set: (value) =>
					value === undefined ? f.putBack(fix.option) : set(fix.option, value)
			})
		);
	if (!structure || own?.text || own?.ellipsis)
		items.push(
			textItem({
				styles: own?.text ?? [],
				ellipsis: own?.ellipsis,
				set: (styles) => set('text', styles),
				setEllipsis: (e) => set('ellipsis', e)
			})
		);
	items.push(
		maskItem({
			current: own?.mask,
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

/** Tells whether a unit says how a percentage is written, which the Unit group doesn't offer. */
const isScaleOfShare = (unit: string) =>
	['fraction', 'percent', 'bp'].includes(unit);

/** Settles which mark stands before a number's decimals. */
const SEPARATOR: UnclearFix = { option: 'sourceDecimalSeparator' };

/** Names the kind a field's value is read as without a format option, as its icon names it: "Date and time". */
function detectedName(f: ValueField): string | undefined {
	if (!f.sample) return undefined;
	const kind = fieldKind(f.key, f.sample.value, f.sample.parent, f.format, {
		...f.own,
		format: undefined
	});
	if (!kind) return undefined;
	// The `other` kind takes the message's own `other` line, which its arguments' type doesn't list.
	const name = t('value.fieldKind', {
		kind: kind as Exclude<FieldKind, 'other'>
	});
	// A unit the name ends in (`distance_km`) shows after each number: Auto says where it came from.
	const unit =
		kind === 'number' && f.key && !f.own?.sourceUnit
			? unitOf(keyWords(f.key))
			: undefined;
	if (!unit) return name;
	const shown =
		'label' in unit
			? unit.label
			: new Intl.NumberFormat(f.format.locale, {
					style: 'unit',
					unit: unit.intl,
					unitDisplay: 'long'
				})
					.formatToParts(2)
					.filter((p) => p.type === 'unit')
					.map((p) => p.value)
					.join('');
	return t('menu.formatKindInUnit', { kind: name, unit: shown });
}
