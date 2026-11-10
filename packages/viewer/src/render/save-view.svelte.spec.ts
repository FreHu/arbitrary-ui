import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import orders from '@arbitrary-ui/examples/01-tables/01-orders.json';
import type { HintEdit } from '@arbitrary-ui/core/infer/hints-edit';
import { bodyRows, heading, hintsOf, show } from './table-testing';

/** The edits the preview last reported, read when asked. */
async function showReporting(hints = '{}') {
	let edits: HintEdit[] = [];
	await show(orders, hintsOf(hints), undefined, {
		onviewedits: (e) => (edits = e)
	});
	return () => edits;
}

/** Right-clicks a body cell of the column keyed `key` and clicks the menu choice `label`. */
async function fromCell(key: string, label: string) {
	const td = bodyRows()[0].querySelector(`td[data-key="${key}"]`)!;
	const r = td.getBoundingClientRect();
	td.dispatchEvent(
		new MouseEvent('contextmenu', {
			bubbles: true,
			cancelable: true,
			clientX: r.left + 5,
			clientY: r.top + 5
		})
	);
	await expect.element(page.getByRole('menu')).toBeVisible();
	[...document.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]')]
		.find((b) => b.textContent?.trim() === label)!
		.click();
}

describe('the view as edits to the hints', () => {
	it('a sort and a filter clicked are written on the table and the column', async () => {
		const edits = await showReporting();
		expect(edits()).toEqual([]);
		await userEvent.click(heading('Items').querySelector('button')!);
		await fromCell('city', 'Only this value');
		await expect.poll(edits).toEqual([
			{ pattern: '$', option: 'sort', value: { by: 'items', dir: 'asc' } },
			{ pattern: '$[].city', option: 'filter', value: ['Vienna'] }
		]);
	});

	it('a column hidden or shown is written as far as it differs from the rare-column rule', async () => {
		// 60 rows, one with a note: rare, so hidden without a word from the hints.
		const rows = Array.from({ length: 60 }, (_, i) => ({
			id: i,
			city: 'Brno',
			...(i === 0 && { note: 'fragile' })
		}));
		let edits: HintEdit[] = [];
		await show(rows, {}, undefined, { onviewedits: (e) => (edits = e) });
		await page.getByRole('button', { name: 'Choose columns' }).click();
		await page.getByRole('menuitemcheckbox', { name: 'City' }).click();
		await page.getByRole('button', { name: 'Choose columns' }).click();
		await page.getByRole('menuitemcheckbox', { name: 'Note' }).click();
		await expect
			.poll(() => edits)
			.toEqual([
				{ pattern: '$[].city', option: 'hidden', value: true },
				{ pattern: '$[].note', option: 'hidden', value: false }
			]);
		// Hidden again, the note is as the rule has it: nothing to write.
		await page.getByRole('button', { name: 'Choose columns' }).click();
		await page.getByRole('menuitemcheckbox', { name: 'Note' }).click();
		await expect
			.poll(() => edits)
			.toEqual([{ pattern: '$[].city', option: 'hidden', value: true }]);
	});

	it('a pin and a grouping are written too', async () => {
		const edits = await showReporting();
		/** Right-clicks a heading and clicks the menu's item named `name`. */
		const choose = async (text: string, name: string) => {
			const th = heading(text);
			const r = th.getBoundingClientRect();
			th.dispatchEvent(
				new MouseEvent('contextmenu', {
					bubbles: true,
					cancelable: true,
					clientX: r.left + 5,
					clientY: r.top + 5
				})
			);
			await expect.element(page.getByRole('menu')).toBeVisible();
			[...document.querySelectorAll<HTMLElement>('[role^=menuitem]')]
				.find(
					(b) =>
						b.getAttribute('aria-label') === name
						|| b.textContent?.trim() === name
				)!
				.click();
		};
		await choose('Customer', 'Pin left');
		await choose('City', 'Group');
		await expect.poll(edits).toEqual([
			{ pattern: '$', option: 'groupBy', value: 'city' },
			{ pattern: '$[].customer', option: 'pinned', value: 'left' }
		]);
	});

	it('what the hints already say is no edit; turning a hinted option off takes it off its key', async () => {
		const edits = await showReporting(
			'{ "$": { "sort": "items" }, "city": { "filter": ["Vienna"] } }'
		);
		expect(edits()).toEqual([]);
		// Ascending, the hinted sort: one click makes it descending.
		await userEvent.click(heading('Items').querySelector('button')!);
		await page.getByRole('button', { name: 'Remove the City filter' }).click();
		await expect.poll(edits).toEqual([
			{ pattern: '$', option: 'sort', value: { by: 'items', dir: 'desc' } },
			{ pattern: 'city', option: 'filter', value: undefined }
		]);
	});
});
