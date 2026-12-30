import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { listOf, t } from '@arbitrary-ui/core/i18n/language.svelte';
import { schemaOptionsOf } from '@arbitrary-ui/core/infer/schema/schema';
import webhooks from '@arbitrary-ui/examples/api-responses/webhook-deliveries.json';
import webhooksSchema from '@arbitrary-ui/examples/api-responses/webhook-deliveries.schema.json?raw';
import Preview from './Preview.svelte';
import './layout.css';

const schema = JSON.stringify({
	properties: {
		method: {
			title: 'Payment method',
			oneOf: [
				{
					title: 'Card',
					description: 'Charged to a payment card',
					required: ['type', 'last4'],
					properties: {
						type: { const: 'card' },
						last4: { type: 'string', title: 'Last four digits' }
					}
				},
				{
					required: ['type', 'iban'],
					properties: {
						type: { const: 'bank_transfer' },
						iban: { type: 'string', title: 'IBAN' },
						holder: { type: 'string', title: 'Account holder' }
					}
				},
				{ $ref: '#/$defs/PayPal' }
			]
		}
	},
	$defs: {
		PayPal: {
			required: ['email'],
			properties: { email: { type: 'string', format: 'email' } },
			additionalProperties: false
		}
	}
});

const tabs = () => [
	...document.querySelectorAll<HTMLElement>('.au-variants [role="tab"]')
];
const tabState = () =>
	tabs().map((el) => [
		el.textContent?.trim(),
		el.getAttribute('aria-selected'),
		el.getAttribute('aria-disabled')
	]);

describe('the forms a schema’s oneOf allows', () => {
	it('show as tabs named by title, tag or definition, the one the value takes open and the others not to be opened', async () => {
		await render(Preview, {
			value: { id: 'PAY-1', method: { type: 'card', last4: '4242' } },
			schema,
			schemaOptions: schemaOptionsOf(schema)
		});
		await expect.poll(tabState).toEqual([
			['Card', 'true', 'false'],
			['Bank Transfer', 'false', 'true'],
			['Pay Pal', 'false', 'true']
		]);
		const [card, bank] = tabs();
		expect(card.getAttribute('aria-description')).toBe(
			'Charged to a payment card'
		);
		expect(bank.getAttribute('aria-description')).toBe(
			t('variants.otherForm', { other: 'yes' })
		);
		// The open tab names the fields below it; a click on another opens nothing.
		const panel = document.querySelector('[role="tabpanel"]')!;
		expect(panel.getAttribute('aria-labelledby')).toBe(card.id);
		expect(panel.textContent).toContain('Last four digits');
		bank.click();
		await new Promise((r) => requestAnimationFrame(r));
		expect(tabState()[0][1]).toBe('true');
	});

	it('a tooltip says what the form is, that the value has another only where it has, and the fields of one nothing names', async () => {
		const about = () => tabs().map((el) => el.getAttribute('aria-description'));
		const forms = JSON.stringify({
			properties: {
				m: {
					oneOf: [
						{
							title: 'A',
							description: 'The first',
							required: ['a'],
							properties: { a: {} }
						},
						{ required: ['b', 'c'], properties: { b: {}, c: {} } },
						{ required: ['c', 'b', 'a'], properties: { a: {}, b: {}, c: {} } }
					]
				}
			}
		});
		const { rerender } = await render(Preview, {
			value: { m: { a: 1 } },
			schema: forms
		});
		const said = 'One of the forms the schema allows';
		await expect
			.poll(about)
			.toEqual([
				'The first',
				`${said}, with B and C. This value has a different one.`,
				expect.stringMatching(/different one\.$/)
			]);
		// It takes none, so it has no other either.
		await rerender({ value: { m: { x: 1 } } });
		await expect
			.poll(() => about().slice(0, 2))
			.toEqual([`The first\n${said}.`, `${said}, with B and C.`]);
	});

	it('the arrows move along every tab, the ones not open too; Tab lands on the open one', async () => {
		await render(Preview, {
			value: {
				method: {
					type: 'bank_transfer',
					iban: 'CZ65',
					holder: 'Jo'
				}
			},
			schema
		});
		await expect.poll(() => tabs().length).toBe(3);
		expect(tabs().map((tab) => tab.tabIndex)).toEqual([-1, 0, -1]);
		tabs()[1].focus();
		await userEvent.keyboard('{ArrowRight}');
		expect(document.activeElement).toBe(tabs()[2]);
		await userEvent.keyboard('{ArrowRight}');
		expect(document.activeElement).toBe(tabs()[0]);
		await userEvent.keyboard('{End}');
		expect(document.activeElement).toBe(tabs()[2]);
	});

	it('a value that takes none of the forms, or several, has none open and says so', async () => {
		const { rerender } = await render(Preview, {
			value: { method: { type: 'cash' } },
			schema
		});
		await expect
			.poll(() =>
				document.querySelector('.au-variant-none')?.textContent?.trim()
			)
			.toBe(t('variants.none'));
		expect(tabState().every(([, selected]) => selected === 'false')).toBe(true);
		expect(document.querySelector('[role="tabpanel"]')).toBeNull();

		await rerender({
			value: { m: { a: 1, b: 2 } },
			schema: JSON.stringify({
				properties: {
					m: {
						oneOf: [
							{ title: 'Has A', required: ['a'] },
							{ title: 'Has B', required: ['b'] }
						]
					}
				}
			})
		});
		await expect
			.poll(() =>
				document.querySelector('.au-variant-none')?.textContent?.trim()
			)
			.toBe(
				t('variants.several', {
					forms: listOf(
						['Has A', 'Has B'].map((value) => t('common.quoted', { value })),
						'conjunction'
					)
				})
			);
		const note = document.querySelector('.au-variant-none')!;
		expect(
			document
				.querySelector('.au-variants [role="tablist"]')!
				.getAttribute('aria-describedby')
		).toBe(note.id);
		expect(note.getBoundingClientRect().top).toBeLessThan(
			tabs()[1].getBoundingClientRect().bottom
		);
	});

	it('the note that no form fits stands after the last tab, under the tabs where there is no room, and is no tab', async () => {
		await page.viewport(900, 600);
		await render(Preview, {
			value: { method: { type: 'cash' } },
			schema
		});
		const note = () => document.querySelector<HTMLElement>('.au-variant-none')!;
		await expect.poll(note).not.toBeNull();
		const list = document.querySelector('.au-variants [role="tablist"]')!;
		expect(list.contains(note())).toBe(false);
		expect(list.getAttribute('aria-describedby')).toBe(note().id);
		expect(note().tabIndex).toBe(-1);
		const box = (el: Element) => el.getBoundingClientRect();
		const last = () => box(tabs().at(-1)!);
		expect(box(note()).left).toBeGreaterThanOrEqual(last().right);
		expect(box(note()).top).toBeLessThan(last().bottom);

		await page.viewport(340, 600);
		await expect
			.poll(() => box(note()).top)
			.toBeGreaterThanOrEqual(last().bottom - 1);
		expect(note().scrollWidth).toBeLessThanOrEqual(note().clientWidth);
		// The tabs stand as they do without the note.
		expect(new Set(tabs().map((el) => box(el).top)).size).toBe(1);
	});

	it('the Webhook deliveries example: the sample event’s type is open; an event of a type the schema doesn’t know has none', async () => {
		await page.viewport(1200, 900);
		await render(Preview, {
			value: webhooks,
			schema: webhooksSchema,
			schemaOptions: schemaOptionsOf(webhooksSchema)
		});
		await expect
			.poll(() => tabState().find(([, selected]) => selected === 'true'))
			.toEqual(['Order paid', 'true', 'false']);
		expect(tabState().map(([name]) => name)).toEqual([
			'Order paid',
			'Order shipped',
			'Refund created',
			'Customer updated'
		]);
		// Delivery 10 carries `order.cancelled`: its row opens to tabs with none open.
		const cancelled = webhooks.deliveries.findIndex(
			(d) => d.event.type === 'order.cancelled'
		);
		const row = document.querySelectorAll('tbody tr.au-row')[cancelled];
		row
			.querySelector<HTMLElement>('.au-td[data-key="event"] .au-expand')!
			.click();
		await expect
			.poll(() =>
				[...document.querySelectorAll('.au-variant-none')].map((el) =>
					el.textContent?.trim()
				)
			)
			.toEqual([t('variants.none')]);
	});

	it('in a table, a cell names the form its object takes, unless its summary already does; the tabs show when it opens', async () => {
		await page.viewport(1200, 800);
		await render(Preview, {
			value: [
				{ id: 'PAY-1', method: { type: 'card', last4: '4242' } },
				{ id: 'PAY-2', method: { email: 'jo@example.com' } }
			],
			schema: JSON.stringify({
				items: JSON.parse(schema),
				$defs: JSON.parse(schema).$defs
			})
		});
		await expect
			.poll(() =>
				[...document.querySelectorAll('.au-td .au-variant-name')].map((el) =>
					el.textContent?.trim()
				)
			)
			.toEqual(['Pay Pal ·']);
		// The card reads as its `type`, "card": "Card · card" would say it twice.
		expect(document.querySelector('.au-td .au-expand')?.textContent).toContain(
			'card'
		);
		expect(tabs()).toHaveLength(0);
		await userEvent.click(
			document.querySelector<HTMLElement>('.au-td .au-expand')!
		);
		await expect.poll(() => tabState()[0]).toEqual(['Card', 'true', 'false']);
	});
});
