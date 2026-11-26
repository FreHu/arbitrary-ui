import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Preview from './Preview.svelte';
import './layout.css';

const flagged = () =>
	[...document.querySelectorAll<HTMLElement>('.au-invalid')].map((el) => [
		el.dataset.key ?? el.textContent?.trim(),
		el.dataset.tooltip
	]);

const schema = JSON.stringify({
	type: 'array',
	items: {
		required: ['id', 'status'],
		properties: {
			id: { type: 'integer' },
			status: { enum: ['paid', 'shipped'] },
			total: { $ref: 'money.json' }
		}
	}
});
const schemaFiles = { 'money.json': JSON.stringify({ minimum: 0 }) };

describe('values that break the schema', () => {
	it('carry a flag and say why, once the worker has checked them; the rest carry nothing', async () => {
		await page.viewport(1400, 1000);
		await render(Preview, {
			value: [
				{
					id: 1,
					status: 'paid',
					total: 10
				},
				{
					id: 'two',
					status: 'lost',
					total: -5
				},
				{ id: 3, total: 1 }
			],
			schema,
			schemaFiles,
			format: { locale: 'en-US', timeZone: 'UTC' }
		});
		await expect.poll(() => flagged().length).toBe(4);
		expect(flagged()).toEqual([
			['id', 'The schema expects a whole number here, not text.'],
			['status', 'The schema allows only “paid” or “shipped” here.'],
			['total', 'The schema expects at least 0.'],
			['status', 'Missing: the schema requires it.']
		]);
	});

	it('in an object, on the field', async () => {
		await render(Preview, {
			value: { name: 'Shop', rating: 7 },
			schema: JSON.stringify({ properties: { rating: { maximum: 5 } } })
		});
		await expect
			.poll(() => flagged())
			.toEqual([['rating', 'The schema expects at most 5.']]);
	});

	it('a required column no row holds is named on the table’s header, with how many rows lack it', async () => {
		await render(Preview, {
			value: [{ id: 1 }, { id: 2 }, { id: 3, status: 'paid' }],
			schema: JSON.stringify({
				items: { required: ['id', 'status', 'total'] }
			})
		});
		const header = () =>
			document.querySelector<HTMLElement>('thead .au-missing-columns')?.dataset
				.tooltip;
		await expect
			.poll(header)
			.toBe('“total” is missing from 3 items: the schema requires it.');
		// `status` has a column: its two empty cells carry the flag.
		expect(flagged().filter(([k]) => k === 'status')).toHaveLength(2);
	});

	it('an object’s title, in red, names the fields it leaves out; the document says so above its fields', async () => {
		await render(Preview, {
			value: { name: 'Shop', address: { city: 'Brno' } },
			schema: JSON.stringify({
				required: ['name', 'owner'],
				properties: { address: { required: ['city', 'zip', 'street'] } }
			})
		});
		const title = () =>
			document.querySelector<HTMLElement>(
				'[data-key="address"] > .au-section-title.au-invalid'
			)?.dataset.tooltip;
		await expect
			.poll(title)
			.toBe('Missing “zip” and “street”: the schema requires them.');
		expect(document.querySelector('.au-missing')?.textContent?.trim()).toBe(
			'Missing “owner”: the schema requires it.'
		);
	});

	it('without a schema, nothing is checked', async () => {
		await render(Preview, { value: [{ id: 'x' }] });
		await new Promise((r) => setTimeout(r, 200));
		expect(flagged()).toEqual([]);
	});
});
