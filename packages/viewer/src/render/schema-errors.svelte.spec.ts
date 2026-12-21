import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { listOf, t } from '@arbitrary-ui/core/i18n/language.svelte';
import { missingFieldsText } from '@arbitrary-ui/core/infer/schema/schema-errors';
import Preview from './Preview.svelte';
import { withPlugin } from './table-testing';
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
			[
				'id',
				t('schemaError.type', {
					expected: t('schemaError.typeInteger'),
					actual: t('common.text')
				})
			],
			[
				'status',
				t('schemaError.enum', {
					allowed: listOf(
						['paid', 'shipped'].map((value) => t('common.quoted', { value })),
						'disjunction'
					)
				})
			],
			['total', t('schemaError.minimum', { limit: 0 })],
			['status', t('schemaError.required')]
		]);
	});

	it('in an object, on the field', async () => {
		await render(Preview, {
			value: { name: 'Shop', rating: 7 },
			schema: JSON.stringify({ properties: { rating: { maximum: 5 } } })
		});
		await expect
			.poll(() => flagged())
			.toEqual([['rating', t('schemaError.maximum', { limit: 5 })]]);
	});

	describe('in an object, on a field a plugin puts aside', () => {
		withPlugin({
			name: 'aside-for-specs',
			objectLayout: () => () => ({ aside: 'notes' })
		});
		it('as on the others', async () => {
			await render(Preview, {
				value: { name: 'Shop', notes: 'Open late' },
				schema: JSON.stringify({ properties: { notes: { maxLength: 3 } } })
			});
			await expect.poll(() => document.querySelector('.au-aside')).toBeTruthy();
			await expect
				.poll(() => flagged())
				.toEqual([['notes', t('schemaError.maxLength', { count: 3 })]]);
		});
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
		await expect.poll(header).toBe(
			t('schemaError.missingColumn', {
				column: t('common.quoted', { value: 'total' }),
				count: 3
			})
		);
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
		await expect.poll(title).toBe(
			t('schemaError.missingFields', {
				fields: listOf(
					['zip', 'street'].map((value) => t('common.quoted', { value })),
					'conjunction'
				),
				count: 2
			})
		);
		expect(document.querySelector('.au-missing')?.textContent?.trim()).toBe(
			t('schemaError.missingFields', {
				fields: t('common.quoted', { value: 'owner' }),
				count: 1
			})
		);
	});

	it('a table cell holding an object names the required fields it leaves out', async () => {
		await render(Preview, {
			value: [
				{ id: 1, customer: { name: 'Ann', email: 'ann@example.com' } },
				{ id: 2, customer: { name: 'Bob' } },
				{ id: 3, customer: { name: 'Cy', email: 'cy@example.com' } }
			],
			schema: JSON.stringify({
				type: 'array',
				items: {
					properties: {
						customer: { type: 'object', required: ['name', 'email'] }
					}
				}
			})
		});
		await expect
			.poll(flagged)
			.toEqual([['customer', missingFieldsText(['email'])]]);
	});

	it('without a schema, nothing is checked', async () => {
		await render(Preview, { value: [{ id: 'x' }] });
		await new Promise((r) => setTimeout(r, 200));
		expect(flagged()).toEqual([]);
	});
});
