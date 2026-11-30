// Masking a column from its menu: each mask previews the right-clicked value as the file writes it,
// the pick masks the whole document at once and goes to Save view as the column's `mask`.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import {
	auiOf,
	closeMenu,
	heading,
	menuLines,
	renderOnce,
	rightClick,
	settled,
	show,
	table
} from './table-testing';

const payments = [
	{ id: 'pay_1', card: '4242 4242 4242 4242', amount: 30 },
	{ id: 'pay_2', card: '5555 5555 5555 4444', amount: 10 },
	{ id: 'pay_3', card: '3782 822463 10005', amount: 20 }
];

/** Lists the column's cells as shown, top to bottom. */
const cells = (key: string) =>
	[...table().querySelectorAll(`tbody td[data-key="${key}"]`)].map((td) =>
		td.textContent?.trim()
	);

/** Right-clicks the first row's cell in `key` and opens the menu's Mask group. */
async function openMask(key: string) {
	rightClick(table().querySelector(`tbody td[data-key="${key}"]`)!);
	await expect.element(page.getByRole('menu')).toBeVisible();
	await userEvent.click(page.getByRole('menuitem', { name: t('menu.mask') }));
	await settled();
}

/** Finds the menu line of the mask labelled `label`, with its preview. */
const maskLine = (label: string) =>
	menuLines().find((l) => l.startsWith(label));

/** Picks the mask labelled `label`: its name runs on into its preview. */
const pick = (label: string) =>
	userEvent.click(
		page.getByRole('menuitemcheckbox', {
			name: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)
		})
	);

describe('masking a column from its menu', () => {
	let edits: AuiEdit[] = [];
	renderOnce(() =>
		show(payments, {}, undefined, { onviewedits: (e) => (edits = e) })
	);

	it('each mask shows the right-clicked value masked that way', async () => {
		await openMask('card');
		expect(maskLine(t('menu.maskNone'))).toBe(
			`${t('menu.maskNone')} 4242 4242 4242 4242 [x]`
		);
		expect(maskLine(t('menu.maskEnds'))).toBe(
			`${t('menu.maskEnds')} •••• •••• •••• 4242`
		);
		expect(maskLine(t('menu.maskEmail'))).toBe(
			`${t('menu.maskEmail')} ••••••••`
		);
		await closeMenu();
	});

	it('a mask picked masks every row at once, keeps the sort, and goes to Save view', async () => {
		await userEvent.click(heading('Amount').querySelector('button')!);
		await expect.poll(() => cells('id')).toEqual(['pay_2', 'pay_3', 'pay_1']);

		await openMask('card');
		await pick(t('menu.maskEnds'));
		await expect
			.poll(() => cells('card'))
			.toEqual([
				'•••• •••• •••• 4444',
				'•••• •••••• ••005',
				'•••• •••• •••• 4242'
			]);
		expect(cells('id')).toEqual(['pay_2', 'pay_3', 'pay_1']);
		expect(edits).toContainEqual({
			pattern: '$[].card',
			option: 'mask',
			value: 'ends'
		});
	});
});

describe('a mask the aui file sets', () => {
	let edits: AuiEdit[] = [];
	renderOnce(() =>
		show(payments, auiOf('{ "card": { "mask": "redact" } }'), undefined, {
			onviewedits: (e) => (edits = e)
		})
	);

	it('is ticked, and the previews still show the value as the file writes it', async () => {
		await openMask('card');
		expect(maskLine(t('menu.maskRedact'))).toBe(
			`${t('menu.maskRedact')} •••••••• [x]`
		);
		expect(maskLine(t('menu.maskEnds'))).toBe(
			`${t('menu.maskEnds')} •••• •••• •••• 4242`
		);
	});

	it('turned off from the menu, shows the values and takes the option out of the file', async () => {
		await pick(t('menu.maskNone'));
		await expect.poll(() => cells('card')[0]).toBe('4242 4242 4242 4242');
		expect(edits).toEqual([
			{ pattern: 'card', option: 'mask', value: undefined }
		]);
	});
});

describe('where nothing can save the view', () => {
	renderOnce(() => show(payments));

	it('the menu offers no masks', async () => {
		rightClick(table().querySelector('tbody td[data-key="card"]')!);
		await expect.element(page.getByRole('menu')).toBeVisible();
		expect(menuLines().some((l) => l.startsWith(t('menu.mask')))).toBe(false);
		await closeMenu();
	});
});
