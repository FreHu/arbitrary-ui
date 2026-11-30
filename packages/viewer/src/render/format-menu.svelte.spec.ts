// Picking a column's format from its menu: each format previews the right-clicked value, one that
// can't show it is off, and the pick goes to Save view as the column's `format`.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import {
	closeMenu,
	menuLines,
	renderOnce,
	rightClick,
	settled,
	show,
	table
} from './table-testing';

const payments = [
	{ id: 'pay_1', amount: 30, payer: 'ann@example.com' },
	{ id: 'pay_2', amount: 10, payer: 'bob@example.com' }
];

/** Lists the column's cells as shown, top to bottom. */
const cells = (key: string) =>
	[...table().querySelectorAll(`tbody td[data-key="${key}"]`)].map((td) =>
		td.textContent?.trim()
	);

/** Right-clicks the first row's cell in `key` and opens the menu's Format group. */
async function openFormat(key: string) {
	rightClick(table().querySelector(`tbody td[data-key="${key}"]`)!);
	await expect.element(page.getByRole('menu')).toBeVisible();
	await userEvent.click(page.getByRole('menuitem', { name: t('menu.format') }));
	await settled();
}

const name = (format: 'percent' | 'bytes' | 'email') =>
	t('menu.formatName', { format });
/** Finds the menu line of a format, with its preview. */
const line = (label: string) => menuLines().find((l) => l.startsWith(label));

describe('picking a format from a column’s menu', () => {
	let edits: AuiEdit[] = [];
	renderOnce(() =>
		show(payments, {}, undefined, { onviewedits: (e) => (edits = e) })
	);

	it('each format shows the right-clicked value so, and one that can’t is off', async () => {
		await openFormat('amount');
		expect(line(t('menu.formatAuto'))).toBe(`${t('menu.formatAuto')} 30 [x]`);
		expect(line(name('percent'))).toBe(`${name('percent')} 30%`);
		expect(line(name('bytes'))).toBe(`${name('bytes')} 30 B`);
		expect(line(name('email'))).toBe(
			`${name('email')} ${t('menu.formatCant')} (off)`
		);
		// The formats that fit come first; those that don't follow, after a line.
		const all = menuLines();
		const lines = all.slice(
			all.findIndex((l) => l.startsWith(t('menu.formatAuto'))),
			all.findIndex((l) => l.startsWith(t('menu.mask')))
		);
		const firstOff = lines.findIndex((l) => l.endsWith('(off)'));
		expect(lines[firstOff - 1]).toBe('—');
		expect(lines.slice(firstOff).every((l) => l.endsWith('(off)'))).toBe(true);
		await closeMenu();
	});

	it('a format picked shows in every row and goes to Save view', async () => {
		await openFormat('amount');
		await userEvent.click(
			page.getByRole('menuitemcheckbox', {
				name: new RegExp(`^${name('percent')}`)
			})
		);
		await expect.poll(() => cells('amount')).toEqual(['30%', '10%']);
		expect(edits).toContainEqual({
			pattern: '$[].amount',
			option: 'format',
			value: 'percent'
		});
	});
});
