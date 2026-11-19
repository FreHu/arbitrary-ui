// Covers a comparison's rules (the `compare` hints and the Ignore… menu): what always differs leaves the
// differences that matter.
import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import first from '@arbitrary-ui/examples/04-comparisons/71-api-responses-with-comparison-rules/get-order.first-call.json?raw';
import second from '@arbitrary-ui/examples/04-comparisons/71-api-responses-with-comparison-rules/get-order.second-call.json?raw';
import rules from '@arbitrary-ui/examples/04-comparisons/71-api-responses-with-comparison-rules/get-order.hints.json?raw';
import type { HintEdit } from '@arbitrary-ui/core/infer/hints-edit';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { hintsOf, renderOnce, show, text } from './table-testing';
import { focused, tabTo } from './keyboard-testing';

/** Opens the two calls together, with the hints file beside them or without it. */
function opened(withRules: boolean) {
	const c = combineFiles([
		{ name: 'get-order.first-call.json', text: first },
		{ name: 'get-order.second-call.json', text: second },
		...(withRules ? [{ name: 'get-order.hints.json', text: rules }] : [])
	]);
	return { value: parseJson(c.text), hints: hintsOf(c.hints!) };
}

/** Lists the keys of the rows whose cells are marked as differing. */
const differing = () =>
	[...document.querySelectorAll('.au-table tbody tr')]
		.filter((tr) => tr.querySelector('td.au-diff'))
		.map((tr) => tr.querySelector('td')!.textContent.trim());

/** Opens Copy differences… and picks `item`; what went to the clipboard. */
async function copied(item: string) {
	const write = vi
		.spyOn(navigator.clipboard, 'writeText')
		.mockResolvedValue(undefined);
	await userEvent.click(
		page.getByRole('button', { name: 'Copy differences…' })
	);
	await userEvent.click(page.getByRole('menuitem', { name: item }));
	await expect.poll(() => write.mock.calls.length).toBe(1);
	const [[text]] = write.mock.calls;
	write.mockRestore();
	return text;
}

const menu = () => document.querySelector('[role=menu]');

describe('comparison rules, with the example’s hints', () => {
	renderOnce(() => {
		const { value, hints } = opened(true);
		return show(value, hints);
	});

	it('the example’s hints leave the one real difference, the rest shown as not compared', async () => {
		await expect.poll(() => text()).toContain('Differences only (1)');
		expect(differing()).toEqual([expect.stringContaining('estimatedDelivery')]);
		const requestId = [...document.querySelectorAll('.au-table tbody tr')].find(
			(tr) => tr.textContent?.includes('requestId')
		)!;
		expect(requestId.querySelector('.au-not-compared')?.textContent).toContain(
			'not compared'
		);
	});

	it('copies the one difference as a list for a ticket, and as a JSON Patch', async () => {
		expect(await copied('Markdown, a list for a ticket')).toBe(
			'**Differences from first to second**\n\n- `order.shipping.estimatedDelivery`: `2026-11-12` → `2026-11-14`\n'
		);
		expect(JSON.parse(await copied('JSON Patch (RFC 6902)'))).toEqual([
			{
				op: 'replace',
				path: '/order/shipping/estimatedDelivery',
				value: '2026-11-14'
			}
		]);
	});
});

describe('comparison rules, without the hints', () => {
	let edits: HintEdit[] = [];
	renderOnce(() => {
		const { value, hints } = opened(false);
		return show(value, hints, undefined, { onviewedits: (e) => (edits = e) });
	});

	it('every one of those differences counts', async () => {
		// requestId, timestamp, status, note, warehouses, the mug's price, total, estimatedDelivery.
		await expect.poll(() => text()).toContain('Differences only (8)');
		expect(document.querySelector('.au-not-compared')).toBeNull();
	});

	it('Ignore… from the keyboard: Enter opens it on its first choice, Esc closes it, focus back on its button', async () => {
		const button = () =>
			document.querySelector<HTMLButtonElement>('.au-compare-menu');
		await tabTo(button);
		await userEvent.keyboard('{Enter}');
		const dialog = page.getByRole('dialog', { name: 'Differences to ignore' });
		await expect.element(dialog).toBeVisible();
		await expect.poll(focused).toBe(dialog.element().querySelector('input'));
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => dialog.query()).toBeNull();
		expect(focused()).toBe(button());
	});

	it('Copy differences… from the keyboard: Enter opens it on its first choice, arrows move, Esc closes it, focus back on its button', async () => {
		const button = () =>
			page.getByRole('button', { name: 'Copy differences…' }).element();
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
	it('the Ignore… menu turns a rule on, and Save to hints would write it on the comparison', async () => {
		await userEvent.click(page.getByRole('button', { name: 'Ignore…' }));
		await userEvent.click(page.getByLabelText('Letter case'));
		await expect.poll(() => text()).toContain('Differences only (7)');
		await userEvent.click(page.getByLabelText('The order of lists'));
		await expect.poll(() => text()).toContain('Differences only (6)');
		await userEvent.fill(
			page.getByLabelText('Differences in numbers up to'),
			'0.01'
		);
		await userEvent.keyboard('{Tab}');
		await expect.poll(() => text()).toContain('Differences only (4)');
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
			hintsOf(
				JSON.stringify({
					$: { view: 'diff', compare: { tolerance: 0.01 } },
					syncedAt: { compare: false }
				})
			)
		);
		await expect.poll(() => text()).toContain('1 changed · 1 the same');
		expect(text()).toContain('Synced At (not compared)');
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
			hintsOf('{"$": {"view": "diff"}}')
		);
		expect(JSON.parse(await copied('JSON Patch (RFC 6902)'))).toEqual([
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
