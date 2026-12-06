// The `labelHidden` option: no name beside the value where one sits beside it (cards, a row's
// detail, an object's fields), the name kept for screen readers; a table's header stays.
import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { inLanguage, readAui } from '@arbitrary-ui/core/infer/aui';
import {
	auiOf,
	heading,
	openSettings,
	panelChoices,
	panelClick,
	settled,
	show,
	showReporting,
	table
} from './table-testing';

const options = [
	{
		option: 'label',
		kind: 'text',
		description: 'Shows this name for the field or column instead of its key.'
	},
	{
		option: 'hidden',
		kind: 'flag',
		description: 'Hides the field; a table column starts hidden.'
	}
];

/** Finds the first row's detail field `key`: in a card, or on its line under the row. */
const detailField = (key: string) =>
	table().querySelector<HTMLElement>(
		`tr.au-detail .details > [data-key="${key}"]`
	)!;

/** Tells whether an element shows only to screen readers. */
const screenReaderOnly = (el: Element) => el.classList.contains('sr-only');

describe('a hidden label', () => {
	it('in a card, leaves the value the card’s width; screen readers still hear the name', async () => {
		await show(
			options,
			auiOf('{ "$": { "cards": true }, "option": { "labelHidden": true } }')
		);
		const label = detailField('option').querySelector('.detail-label')!;
		expect(screenReaderOnly(label)).toBe(true);
		expect(label.textContent?.trim()).toBe('Option');
		// The value starts where the other fields' labels do: the label column is its own.
		const value = detailField('option').querySelector('.detail-value')!;
		const otherLabel = detailField('kind').querySelector('.detail-label')!;
		expect(
			Math.abs(
				value.getBoundingClientRect().left
					- otherLabel.getBoundingClientRect().left
			)
		).toBeLessThan(1);
		expect(
			screenReaderOnly(detailField('kind').querySelector('.detail-label')!)
		).toBe(false);
	});

	it('in a row’s detail, hides the name beside the value', async () => {
		await show(
			options,
			auiOf(
				'{ "kind": { "detail": true, "labelHidden": true }, "description": { "detail": true } }'
			)
		);
		expect(
			screenReaderOnly(detailField('kind').querySelector('.detail-label')!)
		).toBe(true);
		expect(
			screenReaderOnly(
				detailField('description').querySelector('.detail-label')!
			)
		).toBe(false);
	});

	it('in table mode, keeps the column’s header, which sorts and opens its menu', async () => {
		await show(options, auiOf('{ "option": { "labelHidden": true } }'));
		expect(heading('Option').textContent).toContain('Option');
	});

	it('among an object’s fields, gives the value the row, its name left to screen readers', async () => {
		await show(
			{ title: 'Every option', owner: 'docs', options },
			auiOf('{ "title": { "labelHidden": true } }')
		);
		const field = document.querySelector('.au-field[data-key="title"]')!;
		expect(field.classList.contains('au-field-block')).toBe(true);
		const dt = field.querySelector('dt')!;
		expect(screenReaderOnly(dt)).toBe(true);
		expect(dt.textContent?.trim()).toBe('Title');
		const owner = document.querySelector('.au-field[data-key="owner"] dt')!;
		expect(screenReaderOnly(owner)).toBe(false);
	});

	it('keeps its text in the reader’s language for screen readers', async () => {
		const { file } = readAui(
			'{ "$": { "cards": true }, "option": { "labelHidden": true, "label": { "en": "Option", "cs": "Volba" } } }'
		);
		await show(options, inLanguage(file, 'cs'));
		const label = detailField('option').querySelector('.detail-label')!;
		expect(screenReaderOnly(label)).toBe(true);
		expect(label.textContent?.trim()).toBe('Volba');
	});
});

describe('Show label in a column’s settings', () => {
	it('among cards, turns the label off and on, and Save view writes it', async () => {
		const edits = await showReporting(options, '{ "$": { "cards": true } }');
		await openSettings(detailField('option'));
		expect(panelChoices()).toContain(`${t('menu.showLabel')} [x]`);

		await panelClick(t('menu.showLabel'));
		await expect.poll(edits).toContainEqual({
			pattern: '$[].option',
			option: 'labelHidden',
			value: true
		});
		await expect
			.poll(() =>
				screenReaderOnly(detailField('option').querySelector('.detail-label')!)
			)
			.toBe(true);
		expect(panelChoices()).toContain(t('menu.showLabel'));

		await panelClick(t('menu.showLabel'));
		await expect
			.poll(() => edits().some((e) => e.option === 'labelHidden'))
			.toBe(false);
		await settled();
		expect(
			screenReaderOnly(detailField('option').querySelector('.detail-label')!)
		).toBe(false);
	});

	it('isn’t offered for a column under its header, where no label sits beside the value', async () => {
		await showReporting(options);
		await openSettings(heading('Option'));
		expect(panelChoices().some((c) => c.startsWith(t('menu.showLabel')))).toBe(
			false
		);
	});
});
