import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { expect, it } from 'vitest';
import { show } from '../table-testing';

it.each([
	['translations', { en: { hi: 'Hi' }, cs: { hi: 'Ahoj' } }],
	['two files side by side', { a: { hi: 'Hi' }, b: { hi: 'Ahoj' } }]
])('a comparison of %s says what it leaves out', async (_, value) => {
	await show(value, { $: { view: 'pivot' } }, undefined, {
		rulesFrom: { names: [], count: 0, leftOut: ['Not compared: bool.rtl.'] }
	});
	const notes = () =>
		[...document.querySelectorAll('.au-left-out')].map((e) =>
			e.textContent?.trim()
		);
	await expect.poll(notes).toEqual(['Not compared: bool.rtl.']);
	expect(document.querySelector('.au-rules-from')).toBeNull();
});

it.each([
	['alike in data, not in text', { x: 1 }, { x: 1 }, ['compare.sameData']],
	['different', { x: 1 }, { x: 2 }, []],
	[
		'a number in one, its text in the other',
		{ x: 1, n: null },
		{ x: '1', n: '' },
		['compare.sameText']
	]
] as const)('two files %s', async (_, a, b, said) => {
	await show({ a, b }, { $: { view: 'pivot' } }, undefined, {
		rulesFrom: { names: [], count: 0, textsDiffer: true }
	});
	const notes = () =>
		[...document.querySelectorAll('.au-same-data, .au-same-text')].map((e) =>
			e.textContent?.trim()
		);
	await expect
		.poll(notes)
		.toEqual(
			said.map((key) =>
				key === 'compare.sameText' ? t(key, { count: 2, n: '2' }) : t(key)
			)
		);
});
