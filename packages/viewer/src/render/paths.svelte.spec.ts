import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { locate } from '@arbitrary-ui/core/infer/locate';
import Preview from './Preview.svelte';
import './layout.css';

const text = `{
	"title": "Shop",
	"tags": ["a", { "k": 1 }],
	"defs": { "money": { "type": "number", "minimum": 0 } },
	"orders": [
		{ "id": 1, "amount": 5, "price": { "$ref": "#/defs/money" } },
		{ "id": 2, "amount": 7, "price": { "$ref": "#/defs/money" } },
		{ "id": 3, "amount": 9, "price": { "$ref": "#/defs/money" } }
	]
}`;

/** Returns the text a rendered element's path points at. */
const source = (el: Element | null) => {
	const path = el?.closest<HTMLElement>('[data-path]')?.dataset.path;
	if (!path) return undefined;
	const r = locate(text, JSON.parse(path));
	return r && text.slice(r.start, r.end);
};

describe('revealing a path from the editor', () => {
	const doc = {
		settings: { a: 1, deep: { b: 2, deeper: { c: 3, target: { x: 'here' } } } },
		orders: Array.from({ length: 60 }, (_, i) => ({ id: i, amount: i * 2 })),
		tags: Array.from(
			{ length: 30 },
			(_, i) => `Note number ${i}, written out as a whole sentence.`
		)
	};
	const flashed = () =>
		document.querySelector<HTMLElement>('.au-flash')?.dataset.path;

	it('pages a table to the row, opens closed sections, shows list items past the first', async () => {
		const { rerender } = await render(Preview, { value: doc, markPaths: true });
		await expect.poll(() => document.querySelector('.au-td')).toBeTruthy();

		await rerender({ reveal: { path: ['orders', 47, 'amount'], seq: 1 } });
		await expect.poll(flashed).toBe(JSON.stringify(['orders', 47, 'amount']));
		expect(document.body.textContent).toContain('26–50 of 60');

		await rerender({
			reveal: { path: ['settings', 'deep', 'deeper', 'target', 'x'], seq: 2 }
		});
		await expect
			.poll(flashed)
			.toBe(JSON.stringify(['settings', 'deep', 'deeper', 'target', 'x']));

		await rerender({ reveal: { path: ['tags', 25], seq: 3 } });
		await expect.poll(flashed).toBe(JSON.stringify(['tags', 25]));
	});
});

describe('rendered values know where they came from', () => {
	it('fields, list items, table cells and opened references point back at their text', async () => {
		await render(Preview, { value: JSON.parse(text), markPaths: true });
		await expect.poll(() => document.querySelector('.au-td')).toBeTruthy();

		expect(source(document.querySelector('.au-field[data-key="title"]'))).toBe(
			'"title": "Shop"'
		);
		expect(source(document.querySelectorAll('.au-item')[1])).toBe('{ "k": 1 }');
		const amount = [
			...document.querySelectorAll('.au-td[data-key="amount"]')
		][1];
		expect(source(amount)).toBe('"amount": 7');

		document.querySelector<HTMLButtonElement>('button.au-ref')!.click();
		await expect.poll(() => document.querySelector('td[colspan]')).toBeTruthy();
		// What a reference opens is the definition it points at, not the reference.
		expect(
			source(
				document.querySelector('td[colspan] .au-field[data-key="minimum"]')
			)
		).toBe('"minimum": 0');
	});

	it('carry no paths where nothing maps them back to text', async () => {
		await render(Preview, { value: JSON.parse(text) });
		await expect.poll(() => document.querySelector('.au-td')).toBeTruthy();
		expect(document.querySelector('[data-path]')).toBeNull();
	});
});
