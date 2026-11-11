// A comparison's rules (the `compare` hints and the Ignore… menu): what always differs leaves the
// differences that matter.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import first from '@arbitrary-ui/examples/04-comparisons/71-api-responses-with-comparison-rules/get-order.first-call.json?raw';
import second from '@arbitrary-ui/examples/04-comparisons/71-api-responses-with-comparison-rules/get-order.second-call.json?raw';
import rules from '@arbitrary-ui/examples/04-comparisons/71-api-responses-with-comparison-rules/get-order.hints.json?raw';
import type { HintEdit } from '@arbitrary-ui/core/infer/hints-edit';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { hintsOf, show, text } from './table-testing';

/** The two calls opened together, with the hints file beside them or without it. */
function opened(withRules: boolean) {
	const c = combineFiles([
		{ name: 'get-order.first-call.json', text: first },
		{ name: 'get-order.second-call.json', text: second },
		...(withRules ? [{ name: 'get-order.hints.json', text: rules }] : [])
	]);
	return { value: parseJson(c.text), hints: hintsOf(c.hints!) };
}

/** The keys of the rows whose cells are marked as differing. */
const differing = () =>
	[...document.querySelectorAll('.au-table tbody tr')]
		.filter((tr) => tr.querySelector('td.au-diff'))
		.map((tr) => tr.querySelector('td')!.textContent.trim());

describe('comparison rules', () => {
	it('the example’s hints leave the one real difference, the rest shown as not compared', async () => {
		const { value, hints } = opened(true);
		await show(value, hints);
		await expect.poll(() => text()).toContain('Differences only (1)');
		expect(differing()).toEqual([expect.stringContaining('estimatedDelivery')]);
		const requestId = [...document.querySelectorAll('.au-table tbody tr')].find(
			(tr) => tr.textContent?.includes('requestId')
		)!;
		expect(requestId.querySelector('.au-not-compared')?.textContent).toContain(
			'not compared'
		);
	});

	it('without them, every one of those differences counts', async () => {
		const { value, hints } = opened(false);
		await show(value, hints);
		// requestId, timestamp, status, note, warehouses, the mug's price, total, estimatedDelivery.
		await expect.poll(() => text()).toContain('Differences only (8)');
		expect(document.querySelector('.au-not-compared')).toBeNull();
	});

	it('the Ignore… menu turns a rule on, and Save to hints would write it on the comparison', async () => {
		const { value, hints } = opened(false);
		let edits: HintEdit[] = [];
		await show(value, hints, undefined, { onviewedits: (e) => (edits = e) });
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
				value: { ignoreCase: true, tolerance: 0.01, unordered: true }
			}
		]);
	});

	it('a diff of two lists leaves out a column not compared and lets a price within the tolerance pass', async () => {
		const value = {
			before: [
				{ sku: 'A', price: 1, syncedAt: '09:00' },
				{ sku: 'B', price: 2, syncedAt: '09:00' }
			],
			after: [
				{ sku: 'A', price: 1.001, syncedAt: '10:00' },
				{ sku: 'B', price: 3, syncedAt: '10:00' }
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
