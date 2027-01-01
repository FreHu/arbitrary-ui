/*
 * Builds the settings panel of a field, a table's column and an object's field alike. Whoever opens the panel describes
 * the field (FieldSettings, given to PanelSource); the side panel builds it here, so nobody lays out one of their own.
 */
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	resolveOptions,
	writtenKey,
	type FieldOptions,
	type Path,
	optionsAt
} from '@arbitrary-ui/core/infer/aui';
import type { ColumnType } from '@arbitrary-ui/core/infer/column-type';
import { choiceBase } from '../../document/view-choices.svelte';
import { type RenderSettings } from '../context';
import type { FieldKind } from '../field-kinds';
import type { MenuItem } from '../menu';
import type { SettingsPanel } from '../side-panel.svelte';
import {
	valueSettings,
	type MaskInData,
	type OptionSetter,
	type ValueField
} from './value-settings';

/** Sets the options of one field, kept until Save view writes them. */
export interface FieldChoices {
	set: OptionSetter;
	/** Sets an option, `isDefault` saying the view does so without it (see ViewChoices.setUnless). */
	setUnless: <O extends keyof FieldOptions>(
		isDefault: boolean,
		option: O,
		value: NonNullable<FieldOptions[O]>
	) => void;
	/** Undoes what the reader set of an option (see ViewChoices.putBack). */
	putBack: (option: keyof FieldOptions) => void;
	/** Holds the mask of a column shown away from its data (MaskPlace), which its options in the table don't tell; 'none' where no mask can hide it. */
	maskInData?: MaskInData | 'none';
}

/** Says where a column's mask goes when its table shows it at a path the data doesn't have: two lists compared, lists split into rows. */
export interface MaskPlace {
	/** Names the column in the aui file so that the mask reaches its data. */
	key: string;
	/** Holds where its values sit in the data. */
	at: Path;
}

/** Finds the mask on such a column, and whether something other than its key in the document's own aui file sets it. */
function maskInData(s: RenderSettings, { key, at }: MaskPlace): MaskInData {
	const isOwn = Object.entries(s.ownKeys ?? {}).some(
		([k, options]) => writtenKey(k) === key && options.includes('mask')
	);
	return {
		current: optionsAt(s, at)?.mask,
		elsewhere: !isOwn && !!resolveOptions(s.fileOptions, at)?.mask
	};
}

/**
 * Makes what sets the options of the field at `at`; undefined where the view can't be saved. A mask goes to
 * `maskPlace` where given, as the data has nothing at `at`; 'none' offers no mask.
 */
export function fieldChoices(
	s: RenderSettings,
	at: Path,
	maskPlace?: MaskPlace | 'none'
): FieldChoices | undefined {
	const { choices } = s;
	if (!choices || !s.savesView) return undefined;
	const place = maskPlace === 'none' ? undefined : maskPlace;
	const where = (option: keyof FieldOptions) =>
		option === 'mask' ? { key: place?.key } : {};
	return {
		...(maskPlace && {
			maskInData: place ? maskInData(s, place) : 'none'
		}),
		set: (option, value) =>
			choices.set(at, option, value ?? null, where(option)),
		setUnless: (isDefault, option, value) =>
			choices.setUnless(isDefault, at, option, value, choiceBase(s)),
		putBack: (option) =>
			choices.putBack(at, option, choiceBase(s), where(option))
	};
}

/** Says what a field's values are, for the settings of how they read. */
export interface FieldValues extends Pick<
	ValueField,
	'key' | 'sample' | 'writtenSample' | 'format' | 'fromText' | 'unclearFix'
> {
	/** Holds the type of the values: a column's from all its rows, a field's from its one value. */
	type: ColumnType | undefined;
}

/** Describes a field whose settings can be opened. */
export interface FieldSettings {
	/** Tells the field from the others the panel may show: the column's key, or the field's path. */
	id: string;
	/** Names the field above its settings: a field in an object with the way to it. */
	title: string;
	/** Says what the settings apply to: "In every item of Orders". */
	subtitle?: string;
	/** Holds the field's own name as it shows, which **Label** changes. */
	label: string;
	kind: FieldKind | undefined;
	/** Holds the options that apply to it now, the reader's unsaved ones included. */
	own: FieldOptions | undefined;
	/** Sets its options; undefined where it has none to set, or the view can't be saved. */
	choices: FieldChoices | undefined;
	/** Reads what its values are, only once the panel is built: a big column takes a moment. */
	values: () => FieldValues;
	/** Says its name shows beside its value, so it can be hidden there: not under a heading. */
	labelled: boolean;
	/** Adds what only a table's column has. */
	column?: {
		/** Lists how its values look in the table, with what can be set without saving the view: its colors. */
		looks: () => MenuItem[];
		/** Holds whether the column names the table's items (the `title` option), and how to change it. */
		namesItems: { on: boolean; toggle: () => void };
	};
}

/** Tells whether a field's settings have anything in them: they are offered only then. */
export const hasSettings = (f: FieldSettings): boolean =>
	!!f.choices || !!f.column?.looks().length;

/** Builds a field's settings panel, a section with nothing in it left out; none where all of them are. */
export function settingsPanel(f: FieldSettings): SettingsPanel | undefined {
	if (!hasSettings(f)) return undefined;
	const { choices, column, own } = f;
	const items = [
		...(choices ? valueItems(f, choices) : []),
		...(column?.looks() ?? [])
	];
	const named = choices && f.labelled ? [labelItem(own, choices)] : [];
	const sections = column
		? [
				{ items },
				{
					heading: t('columnSettings.inTable'),
					items: choices
						? [
								{
									label: t('menu.namesItems'),
									checked: column.namesItems.on,
									onclick: column.namesItems.toggle
								},
								...named
							]
						: []
				}
			]
		: [{ items: [...items, ...named] }];
	return {
		column: f.id,
		title: f.title,
		subtitle: f.subtitle,
		kind: f.kind,
		label: choices && {
			value: f.label,
			set: (text) => choices.set('label', text || undefined)
		},
		description: choices && {
			value: own?.description ?? '',
			set: (text) => choices.set('description', text.trim() || undefined)
		},
		sections: sections.filter((section) => section.items.length)
	};
}

/** Lists the settings of the field's values, by what their type says they are. */
function valueItems(f: FieldSettings, choices: FieldChoices): MenuItem[] {
	const { own } = f;
	const { type, ...values } = f.values();
	return valueSettings({
		...values,
		own,
		numbers: !!type && (type.numeric || type.offers.includes('measure')),
		money: f.kind === 'money',
		unitField: type?.reads.units?.field,
		// A style that is set stays listed though no value is a date, so it can be taken off.
		dates:
			own?.dateFormat !== undefined || type?.dated
				? {
						current: own?.dateFormat ?? 'auto',
						set: (style) =>
							choices.setUnless(style === 'auto', 'dateFormat', style)
					}
				: undefined,
		set: choices.set,
		maskInData: choices.maskInData,
		putBack: choices.putBack
	});
}

/** Builds the line that shows the field's name beside its value, or hides it. */
function labelItem(
	own: FieldOptions | undefined,
	choices: FieldChoices
): MenuItem {
	const shown = !own?.labelHidden;
	return {
		label: t('menu.showLabel'),
		checked: shown,
		onclick: () => choices.setUnless(!shown, 'labelHidden', shown)
	};
}
