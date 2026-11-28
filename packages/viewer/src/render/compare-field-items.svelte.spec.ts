// A comparison's Compare section in a field's menu: the rules that would let its differences pass,
// with how many, and Save view writing them on the field by its name.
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
	text
} from './table-testing';

/** Right-clicks the pivot line whose key reads `key`, in its last column, and waits for the menu. */
async function lineMenu(key: string) {
	const tr = [...document.querySelectorAll('.au-table tbody tr')].find((r) =>
		r
			.querySelector('td')
			?.textContent?.trim()
			.toLowerCase()
			.startsWith(key.toLowerCase())
	);
	if (!tr) throw new Error(`no line "${key}"`);
	rightClick(tr.querySelector('td:last-child')!);
	await expect.element(page.getByRole('menu')).toBeVisible();
	await settled();
}

const pick = (name: string) =>
	userEvent.click(page.getByRole('menuitemcheckbox', { name, exact: false }));

describe('a pivot line’s Compare section', () => {
	let edits: AuiEdit[] = [];
	renderOnce(() =>
		show(
			{
				first: { status: 'Shipped', total: 10, requestId: 'a1' },
				second: { status: 'SHIPPED', total: 10.004, requestId: 'b2' }
			},
			auiOf('{ "$": { "view": "pivot" } }'),
			undefined,
			{ onviewedits: (e) => (edits = e) }
		)
	);

	it('offers what would let the line’s values pass, and leaving the field out', async () => {
		await expect
			.poll(() => text())
			.toContain(t('table.differencesOnly', { n: '3' }));
		await lineMenu('Status');
		const lines = menuLines();
		expect(lines).toContain(
			`» ${t('compare.fieldHeading', { field: 'Status' })}`
		);
		expect(lines.join('\n')).toContain(t('compare.ruleIgnoreCase'));
		expect(lines.join('\n')).toContain(t('compare.ruleOff'));
		await closeMenu();
	});

	it('sizes a tolerance to the two numbers, offered as a choice', async () => {
		await lineMenu('Total');
		await userEvent.click(page.getByRole('menuitemradio', { name: '± 0.005' }));
		await expect
			.poll(() => text())
			.toContain(t('table.differencesOnly', { n: '2' }));
	});

	it('Don’t compare leaves the field out, and Save view writes each rule on its field by name', async () => {
		await lineMenu('Status');
		await pick(t('compare.ruleIgnoreCase'));
		await closeMenu();
		await lineMenu('Request');
		await pick(t('compare.ruleOff'));
		await closeMenu();
		await expect
			.poll(() => text())
			.not.toContain(t('table.differencesOnly', { n: '1' }));
		expect(edits).toEqual([
			{ pattern: 'total', option: 'compare', value: { tolerance: 0.005 } },
			{ pattern: 'status', option: 'compare', value: { ignoreCase: true } },
			{ pattern: 'requestId', option: 'compare', value: false }
		]);
	});

	it('Ignore… lists the rules on fields, those not saved marked, each with a way to take it away', async () => {
		await userEvent.click(
			page.getByRole('button', { name: t('compare.ignore'), exact: false })
		);
		const dialog = page.getByRole('dialog', { name: t('compare.ignoreMenu') });
		await expect.element(dialog).toBeVisible();
		expect(dialog.element().textContent).toContain(t('compare.fieldsHeading'));
		expect(dialog.element().textContent).toContain(t('compare.notSaved'));
		const line = [...dialog.element().querySelectorAll('li')].find((l) =>
			/request/i.test(l.textContent ?? '')
		)!;
		const remove = line.querySelector('button')!;
		expect(remove.getAttribute('aria-label')).toMatch(/request/i);
		await userEvent.click(remove);
		await userEvent.keyboard('{Escape}');
		expect(edits.map((e) => e.pattern)).toEqual(['total', 'status']);
	});

	it('a rule set shows ticked, and unticking takes it away', async () => {
		await lineMenu('Status');
		await pick(t('compare.ruleIgnoreCase'));
		await closeMenu();
		expect(edits.map((e) => e.pattern)).toEqual(['total']);
	});
});

describe('a diff column’s Compare section', () => {
	renderOnce(() =>
		show(
			{
				before: [
					{ sku: 'A', price: 1 },
					{ sku: 'B', price: 2 },
					{ sku: 'C', price: 3 }
				],
				after: [
					{ sku: 'A', price: 1.001 },
					{ sku: 'B', price: 2.001 },
					{ sku: 'C', price: 9 }
				]
			},
			auiOf('{ "$": { "view": "diff" } }')
		)
	);

	it('counts how many changed items each rule lets pass, and one outlier stays a change', async () => {
		await expect
			.poll(() => text())
			.toContain(t('diff.count.changed', { count: 3, n: '3' }));
		rightClick(heading('Price'));
		await expect.element(page.getByRole('menu')).toBeVisible();
		await settled();
		await expect
			.element(page.getByRole('menuitemradio', { name: '± 0.001' }))
			.toBeVisible();
		await userEvent.fill(page.getByLabelText(t('compare.tolerance')), '0,5');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => document.querySelector('[role=menu]')).toBeNull();
		await expect
			.poll(() => text())
			.toContain(t('diff.count.changed', { count: 1, n: '1' }));
	});
});
