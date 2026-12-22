import { describe, expect, it } from 'vitest';
import { missingTexts } from './plural-forms';
import { detectShape, isComparedColumn } from './shape';

/** Lists the languages each key lacks, of translations keyed by language. */
function lacking(translations: Record<string, unknown>) {
	const shape = detectShape(translations);
	if (shape.kind !== 'table') throw new Error('not compared');
	const missing = missingTexts(
		shape.rows,
		shape.columns.filter(isComparedColumn),
		(key) => shape.segments!.get(String(key))!
	);
	return Object.fromEntries(
		[...missing].flatMap(([key, languages]) =>
			languages.size ? [[key, [...languages]]] : []
		)
	);
}

describe('missingTexts', () => {
	it('lists the languages without a text', () => {
		expect(
			lacking({ en: { hi: 'Hi', bye: 'Bye' }, cs: { hi: 'Ahoj' } })
		).toEqual({ bye: ['cs'] });
	});

	it.each([
		[
			'under one key',
			(forms: Record<string, string>) => ({ hi: 'x', items: forms })
		],
		[
			'in keys of their own',
			(forms: Record<string, string>) => ({
				hi: 'x',
				...Object.fromEntries(
					Object.entries(forms).map(([f, text]) => [`items_${f}`, text])
				)
			})
		]
	])('leaves out plural forms a language doesn’t have, %s', (_, write) => {
		expect(
			lacking({
				en: write({ one: 'an item', other: 'items' }),
				cs: write({ one: 'položka', few: 'položky', other: 'položek' }),
				ja: write({ other: '項目' })
			})
		).toEqual({});
	});

	it('says a form the language writes elsewhere', () => {
		const files = { one: 'soubor', few: 'soubory', other: 'souborů' };
		expect(
			lacking({
				en: {
					files: { one: 'a file', other: 'files' },
					items: { one: 'an item', other: 'items' }
				},
				cs: { files, items: { one: 'položka', other: 'položek' } },
				pl: { files, items: files }
			})
		).toEqual({ 'items.few': ['cs'] });
	});

	it('doesn’t ask for a form the language writes nowhere, as in projects of one and other alone', () => {
		expect(
			lacking({
				en: { items: { one: 'an item', other: 'items' } },
				cs: { items: { one: 'položka', other: 'položek' } },
				ru: {
					items: { one: 'вещь', few: 'вещи', many: 'вещей', other: 'вещи' }
				}
			})
		).toEqual({});
	});

	it('doesn’t ask for a form of fractions alone, unless the plural lacks whole', () => {
		const en = { one: 'an item', other: 'items' };
		const ru = { one: 'вещь', few: 'вещи', many: 'вещей' };
		expect(lacking({ en: { items: en }, ru: { items: ru } })).toEqual({});
		expect(
			lacking({ en: { items: en, hi: 'Hi' }, ru: { hi: 'Привет' } })
		).toEqual({ 'items.other': ['ru'] });
	});

	it('takes one text for a plural as a translation of its forms', () => {
		expect(
			lacking({
				en: { items: { one: 'an item', other: 'items' }, hi: 'Hi' },
				ja: { items: '項目', hi: 'やあ' }
			})
		).toEqual({});
		expect(
			lacking({
				en: { items_one: 'an item', items_other: 'items' },
				ja: { items: '項目' }
			})
		).toEqual({});
	});

	it('says a plural a language lacks whole', () => {
		expect(
			lacking({
				en: { items: { one: 'an item', other: 'items' }, hi: 'Hi' },
				cs: { hi: 'Ahoj' }
			})
		).toEqual({ 'items.other': ['cs'] });
	});
});
