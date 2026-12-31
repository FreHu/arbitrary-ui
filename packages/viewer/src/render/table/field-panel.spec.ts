import { columnType } from '@arbitrary-ui/core/infer/column-type';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { describe, expect, it, vi } from 'vitest';
import {
	hasSettings,
	settingsPanel,
	type FieldChoices,
	type FieldSettings
} from './field-panel';

const nothing = () => {};
const choices = (over: Partial<FieldChoices> = {}): FieldChoices => ({
	set: nothing,
	setUnless: nothing,
	putBack: nothing,
	...over
});

/** Describes a price; `column` says it is a table's, with these looks. */
const price = (
	over: Partial<FieldSettings> = {},
	column?: { looks: string[] }
): FieldSettings => ({
	id: 'price',
	title: 'Price',
	label: 'Price',
	kind: 'number',
	own: undefined,
	choices: choices(),
	values: () => ({
		key: 'price',
		type: columnType([{ key: 0, cells: { price: 3 } }], 'price', undefined),
		sample: { value: 3, parent: { price: 3 } },
		writtenSample: 3,
		format: { locale: 'en-US', timeZone: 'UTC' }
	}),
	labelled: false,
	column: column && {
		looks: () => column.looks.map((label) => ({ label, onclick: nothing })),
		namesItems: { on: false, toggle: nothing }
	},
	...over
});

/** Lists the panel's sections: each one's heading and the names of its lines. */
const sections = (f: FieldSettings) =>
	settingsPanel(f)?.sections.map((s) => [
		s.heading,
		...s.items.flatMap((i) => {
			if ('group' in i) return [i.group];
			return 'label' in i ? [i.label] : [];
		})
	]);

const VALUES = ['format', 'unit', 'number', 'text', 'mask'].map((k) =>
	t(`menu.${k as 'format'}`)
);

describe('settingsPanel', () => {
	it('gives a column and a field the same settings of their values, a column its place in the table too', () => {
		expect(sections(price({ labelled: true }))).toEqual([
			[undefined, ...VALUES, t('menu.showLabel')]
		]);
		expect(sections(price({ labelled: true }, { looks: ['Color'] }))).toEqual([
			[undefined, ...VALUES, 'Color'],
			[t('columnSettings.inTable'), t('menu.namesItems'), t('menu.showLabel')]
		]);
	});

	it('is none where nothing can be set, its values never read', () => {
		const values = vi.fn<FieldSettings['values']>();
		for (const f of [
			price({ choices: undefined, values }),
			price({ choices: undefined, values }, { looks: [] })
		]) {
			expect(hasSettings(f)).toBe(false);
			expect(settingsPanel(f)).toBeUndefined();
		}
		expect(values).not.toHaveBeenCalled();
	});

	it('holds a column’s looks alone where its options can’t be set', () => {
		const f = price({ choices: undefined }, { looks: ['Color'] });
		expect(hasSettings(f)).toBe(true);
		expect(settingsPanel(f)).toMatchObject({
			label: undefined,
			description: undefined
		});
		expect(sections(f)).toEqual([[undefined, 'Color']]);
	});

	it('takes the label away once its text is emptied', () => {
		const set = vi.fn();
		settingsPanel(price({ choices: choices({ set }) }))?.label?.set('');
		expect(set).toHaveBeenCalledWith('label', undefined);
	});

	it('keeps Dates while a style is set, though no value is a date', () => {
		const f = price({ own: { dateFormat: 'iso' } });
		expect(sections(f)?.[0]).toContain(t('menu.dates'));
	});
});
