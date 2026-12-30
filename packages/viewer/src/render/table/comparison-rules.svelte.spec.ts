// A comparison's rules (the `compare` options and the Ignore… menu): what always differs leaves the
// differences that matter.
import { watchCopies } from '../clipboard-testing';
import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { page, userEvent } from 'vitest/browser';
import first from '@arbitrary-ui/examples/comparisons/api-responses-and-their-noise/get-order.first-call.json?raw';
import second from '@arbitrary-ui/examples/comparisons/api-responses-and-their-noise/get-order.second-call.json?raw';
import rules from '@arbitrary-ui/examples/comparisons/api-responses-and-their-noise/get-order.aui.json?raw';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { auiOf, renderOnce, show, text } from '../table-testing';
import { focused, tabTo } from '../keyboard-testing';

/** Opens the two calls together, with the aui file beside them or without it. */
function opened(withRules: boolean) {
	const c = combineFiles([
		{ name: 'get-order.first-call.json', text: first },
		{ name: 'get-order.second-call.json', text: second },
		...(withRules ? [{ name: 'get-order.aui.json', text: rules }] : [])
	]);
	return { value: parseJson(c.text), auiOptions: auiOf(c.auiText!) };
}

/** Lists the keys of the rows whose cells are marked as differing. */
const differing = () =>
	[...document.querySelectorAll('.au-table tbody tr')]
		.filter((tr) => tr.querySelector('.au-td.au-diff'))
		.map((tr) => tr.querySelector('.au-td')!.textContent.trim());

/** Lists the fields the example's options leave a difference out of. */
const LEFT_OUT =
	'requestId, timestamp, order.status, order.note, order.warehouses, order.lines[].price, and order.total';

/** Opens Copy differences… and picks `item`; what went to the clipboard. */
async function copied(item: string) {
	const copies = watchCopies();
	await userEvent.click(page.getByRole('button', { name: t('patch.copy') }));
	await userEvent.click(page.getByRole('menuitem', { name: item }));
	await expect.poll(() => copies.copies.length).toBe(1);
	copies.restore();
	return copies.lastText()!;
}

const menu = () => document.querySelector('[role=menu]');

describe('comparison rules, with the example’s options', () => {
	renderOnce(() => {
		const { value, auiOptions } = opened(true);
		return show(value, auiOptions);
	});

	it('the example’s options leave the one real difference, the rest shown as not compared', async () => {
		await expect
			.poll(() => text())
			.toContain(t('table.differencesOnly', { n: '1' }));
		expect(differing()).toEqual([expect.stringContaining('estimatedDelivery')]);
		const requestId = [...document.querySelectorAll('.au-table tbody tr')].find(
			(tr) => tr.textContent?.includes('requestId')
		)!;
		expect(requestId.querySelector('.au-not-compared')?.textContent).toContain(
			t('compare.notCompared')
		);
	});

	it('copies the one difference as a list for a ticket, and as a JSON Patch', async () => {
		expect(await copied(t('patch.asMarkdown'))).toBe(
			`**${t('patch.heading', { before: 'first', after: 'second' })}**\n\n- ${t('patch.changed', { path: '`order.shipping.estimatedDelivery`', before: '`2026-11-12`', after: '`2026-11-14`' })}\n\n${t('compare.leftOutByRules', { count: 7, n: '7', names: LEFT_OUT })}\n`
		);
		expect(JSON.parse(await copied(t('patch.asJsonPatch')))).toEqual([
			{
				op: 'replace',
				path: '/order/shipping/estimatedDelivery',
				value: '2026-11-14'
			}
		]);
	});
});

describe('comparison rules, without the options', () => {
	let edits: AuiEdit[] = [];
	renderOnce(() => {
		const { value, auiOptions } = opened(false);
		return show(value, auiOptions, undefined, {
			onviewedits: (e) => (edits = e)
		});
	});

	it('every one of those differences counts', async () => {
		// requestId, timestamp, status, note, warehouses, the mug's price, total, estimatedDelivery.
		await expect
			.poll(() => text())
			.toContain(t('table.differencesOnly', { n: '8' }));
		expect(document.querySelector('.au-not-compared')).toBeNull();
	});

	it('Ignore… from the keyboard: Enter opens it on its first choice, Esc closes it, focus back on its button', async () => {
		const button = () =>
			document.querySelector<HTMLButtonElement>('.au-compare-menu');
		await tabTo(button);
		await userEvent.keyboard('{Enter}');
		const dialog = page.getByRole('dialog', { name: t('compare.ignoreMenu') });
		await expect.element(dialog).toBeVisible();
		await expect.poll(focused).toBe(dialog.element().querySelector('input'));
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => dialog.query()).toBeNull();
		expect(focused()).toBe(button());
	});

	it('Copy differences… from the keyboard: Enter opens it on its first choice, arrows move, Esc closes it, focus back on its button', async () => {
		const button = () =>
			page.getByRole('button', { name: t('patch.copy') }).element();
		await tabTo(button);
		await userEvent.keyboard('{Enter}');
		await expect.poll(menu).toBeTruthy();
		await expect.poll(() => focused()?.getAttribute('role')).toBe('menuitem');
		const firstItem = focused();
		await userEvent.keyboard('{ArrowDown}');
		expect(focused()).not.toBe(firstItem);
		expect(focused()?.getAttribute('role')).toBe('menuitem');
		await userEvent.keyboard('{Escape}');
		await expect.poll(menu).toBeNull();
		expect(focused()).toBe(button());
	});

	// Turns rules on: last.
	it('the Ignore… menu turns a rule on, and Save view would write it on the comparison', async () => {
		await userEvent.click(
			page.getByRole('button', { name: t('compare.ignore') })
		);
		await userEvent.click(page.getByLabelText(t('compare.ignoreCase')));
		await expect
			.poll(() => text())
			.toContain(t('table.differencesOnly', { n: '7' }));
		await userEvent.click(page.getByLabelText(t('compare.unordered')));
		await expect
			.poll(() => text())
			.toContain(t('table.differencesOnly', { n: '6' }));
		await userEvent.fill(page.getByLabelText(t('compare.tolerance')), '0.01');
		await userEvent.keyboard('{Tab}');
		await expect
			.poll(() => text())
			.toContain(t('table.differencesOnly', { n: '4' }));
		expect(edits).toEqual([
			{
				pattern: '$',
				option: 'compare',
				value: {
					ignoreCase: true,
					tolerance: 0.01,
					unordered: true
				}
			}
		]);
	});
});

describe('comparison rules', () => {
	it('a diff of two lists leaves out a column not compared and lets a price within the tolerance pass', async () => {
		const value = {
			before: [
				{
					sku: 'A',
					price: 1,
					syncedAt: '09:00'
				},
				{
					sku: 'B',
					price: 2,
					syncedAt: '09:00'
				}
			],
			after: [
				{
					sku: 'A',
					price: 1.001,
					syncedAt: '10:00'
				},
				{
					sku: 'B',
					price: 3,
					syncedAt: '10:00'
				}
			]
		};
		await show(
			value,
			auiOf(
				JSON.stringify({
					$: { view: 'diff', compare: { tolerance: 0.01 } },
					syncedAt: { compare: false }
				})
			)
		);
		await expect
			.poll(() => text())
			.toContain(
				[
					t('diff.count.changed', { count: 1, n: '1' }),
					t('diff.count.same', { count: 1, n: '1' })
				].join(' · ')
			);
		expect(text()).toContain(
			t('compare.columnNotCompared', { column: 'Synced At' })
		);
	});
});

describe('copying the differences', () => {
	it('a diff of two lists hands on its rows by their key', async () => {
		await show(
			{
				before: [{ sku: 'A', price: 1 }],
				after: [
					{ sku: 'A', price: 2 },
					{ sku: 'B', price: 3 }
				]
			},
			auiOf('{"$": {"view": "diff"}}')
		);
		expect(JSON.parse(await copied(t('patch.asJsonPatch')))).toEqual([
			{
				op: 'replace',
				path: '/0/price',
				value: 2
			},
			{
				op: 'add',
				path: '/-',
				value: { sku: 'B', price: 3 }
			}
		]);
	});
});
