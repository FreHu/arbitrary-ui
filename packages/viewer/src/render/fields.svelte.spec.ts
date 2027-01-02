import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Preview from './Preview.svelte';
import './layout.css';

/**
 * Finds where the first line of text in `el` sits: an empty inline-block put before it rests on that
 * line's baseline, whatever the text's size.
 */
function firstBaseline(el: Element): number {
	const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
		acceptNode: (n) =>
			n.textContent?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP
	});
	const text = walker.nextNode()!;
	const mark = document.createElement('span');
	mark.style.display = 'inline-block';
	text.parentNode!.insertBefore(mark, text);
	const y = mark.getBoundingClientRect().bottom;
	mark.remove();
	return y;
}

describe('a field list', () => {
	it('sets each label on its value’s first line', async () => {
		await page.viewport(1000, 800);
		await render(Preview, {
			value: {
				openapi: '3.1.0',
				info: {
					summary: 'Get Groups',
					status: 'active',
					description: 'Used to view `groups`.\n\nSecond paragraph.'
				}
			}
		});
		await page.getByText('Get Groups').click();
		await expect.element(page.getByText('Second paragraph.')).toBeVisible();
		// The status is a chip, which centers on the label's capitals instead (alignment.svelte.spec.ts).
		const offsets = Object.fromEntries(
			['summary', 'description'].map((key) => {
				const field = document.querySelector(`.au-field[data-key="${key}"]`)!;
				const label = field.querySelector('.au-label')!;
				const value = field.querySelector('.au-value')!;
				return [key, Math.round(firstBaseline(value) - firstBaseline(label))];
			})
		);
		expect(offsets).toEqual({
			summary: 0,
			description: 0
		});
	});

	it('opens two levels of sections; a lone row of a list is no level of its own', async () => {
		// A database export: the query, its one row, and the row's object field.
		await render(Preview, {
			value: {
				'select * from specs': [
					{ id: 1, spec: { info: { title: 'Orders API' }, paths: { a: 1 } } }
				]
			}
		});
		await expect.element(page.getByText('Orders API')).toBeVisible();
		const open = [...document.querySelectorAll('details.au-section')].map(
			(d) => `${d.getAttribute('data-key')} ${(d as HTMLDetailsElement).open}`
		);
		expect(open).toEqual([
			'select * from specs true',
			'spec true',
			'info false',
			'paths false'
		]);
	});

	it('in a pane beside an editor on a laptop, a label beside its value', async () => {
		await page.viewport(700, 844);
		await render(Preview, {
			value: {
				about: 'Arbitrary UI turns any JSON into a page you can read.',
				started: 'today'
			}
		});
		await expect.element(page.getByText('today')).toBeVisible();
		const field = document.querySelector('.au-field[data-key="about"]')!;
		const label = field.querySelector('.au-label')!.getBoundingClientRect();
		const value = field.querySelector('.au-value')!.getBoundingClientRect();
		expect(label.right).toBeLessThanOrEqual(value.left);
	});

	it('in a narrow pane: a label above its value, a section’s table as wide as the section', async () => {
		// A phone: a pane beside an editor on a laptop has room for the label beside its value.
		await page.viewport(390, 844);
		await render(Preview, {
			value: {
				about: 'Arbitrary UI turns any JSON into a page you can read.',
				started: [
					{ do: 'Paste JSON in the Data tab', see: 'The preview follows' },
					{ do: 'Open a file', see: 'It stays listed' }
				]
			}
		});
		await expect.element(page.getByText('Open a file')).toBeVisible();
		const field = document.querySelector('.au-field[data-key="about"]')!;
		const label = field.querySelector('.au-label')!.getBoundingClientRect();
		const value = field.querySelector('.au-value')!.getBoundingClientRect();
		expect(label.bottom).toBeLessThanOrEqual(value.top + 1);

		const section = document.querySelector('.au-section[data-key="started"]')!;
		const table = section
			.querySelector('.au-table-box')!
			.getBoundingClientRect();
		const card = section.getBoundingClientRect();
		// Right inside the card's 1px border, no padding between. (Its width is its content's.)
		expect(Math.round(table.left - card.left)).toBeLessThanOrEqual(1);
	});

	it('a number column’s heading ends where its numbers do, its hidden funnel aside', async () => {
		await page.viewport(1000, 800);
		await render(Preview, {
			value: [
				{
					rule: 'max-len',
					minimum: 0,
					maximum: 2
				},
				{
					rule: 'max-depth',
					minimum: 1,
					maximum: 120
				}
			]
		});
		await expect.poll(() => document.querySelector('.au-table')).toBeTruthy();
		const th = [...document.querySelectorAll('th')].find((h) =>
			h.textContent?.includes('Minimum')
		)!;
		const sort = th.querySelector('.au-th-sort')!.getBoundingClientRect();
		const cell = document.querySelector('tbody .au-td[data-key="minimum"]')!;
		const range = document.createRange();
		range.selectNodeContents(cell);
		const number = range.getBoundingClientRect();
		expect(Math.round(Math.abs(sort.right - number.right))).toBeLessThanOrEqual(
			1
		);
	});

	it('sets a closed section’s summary on its title’s line', async () => {
		await render(Preview, {
			value: {
				tags: [{ name: 'Groups' }, { name: 'Tasks' }],
				openapi: '3.1.0'
			},
			auiOptions: { tags: { collapsed: true } }
		});
		await expect
			.element(page.getByText(t('common.itemCount', { count: 2, n: '2' })))
			.toBeVisible();
		const title = document.querySelector(
			'.au-section[data-key="tags"] summary'
		)!;
		const [label, summary] = title.querySelectorAll(':scope > span');
		expect(Math.round(firstBaseline(summary) - firstBaseline(label))).toBe(0);
	});
});

describe('an object whose every field the options hide', () => {
	it('says so instead of opening empty', async () => {
		await render(Preview, {
			value: { meta: { enum: ['a', 'b'], enumDescriptions: ['A', 'B'] } },
			auiOptions: {
				enum: { hidden: true },
				enumDescriptions: { hidden: true },
				meta: { collapsed: false }
			}
		});
		await expect
			.element(page.getByText(t('value.allFieldsHidden', { count: 2, n: '2' })))
			.toBeVisible();
	});
});

describe('a list of numbers or pairs longer than shows at first', () => {
	it('shows the rest a step at a time', async () => {
		await render(Preview, {
			value: {
				samples: Array.from({ length: 2500 }, (_, i) => i),
				points: Array.from({ length: 1200 }, (_, i) => [i, i + 1])
			}
		});
		const samples = document.querySelector('[data-key="samples"]')!;
		const points = document.querySelector('[data-key="points"]')!;
		const more = (n: string) =>
			page.getByRole('button', {
				name: t('value.showMoreOf', { step: '1,000', n }),
				exact: true
			});

		await expect.element(more('1,500')).toBeVisible();
		expect(samples.textContent).not.toContain('1000,');
		await more('1,500').click();
		await expect
			.element(
				page.getByRole('button', {
					name: t('value.showMore', { n: '500', count: 500 }),
					exact: true
				})
			)
			.toBeVisible();
		expect(samples.textContent).toContain('1999,');
		await page
			.getByRole('button', {
				name: t('value.showMore', { n: '500', count: 500 }),
				exact: true
			})
			.click();
		expect(samples.textContent).toContain('2499 ]');

		await page
			.getByRole('button', {
				name: t('value.showMore', { n: '200', count: 200 }),
				exact: true
			})
			.click();
		expect(points.textContent).toContain('[1199, 1200]');
		expect(points.querySelector('button')).toBeNull();
	});
});

describe('a list mixing booleans with other values', () => {
	it('shows the booleans as written; a list of booleans alone keeps its marks', async () => {
		await render(Preview, {
			value: {
				pinned: [true, 'left', 'right', false],
				flags: [true, false, true]
			}
		});
		await expect
			.element(page.getByText('right', { exact: true }))
			.toBeVisible();
		const pinned = document.querySelector('[data-key="pinned"]')!;
		const flags = document.querySelector('[data-key="flags"]')!;
		expect(pinned.querySelectorAll('.au-boolean')).toHaveLength(0);
		expect(pinned.textContent).toContain('true');
		expect(pinned.textContent).toContain('false');
		expect(flags.querySelectorAll('.au-boolean').length).toBeGreaterThan(0);
	});
});
