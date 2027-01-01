// Expected changes in a diff of two lists: a change approved with its reason doesn't count, another
// change to the value does, and one that didn't happen is said.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import {
	auiOf,
	renderOnce,
	rightClick,
	settled,
	show,
	text
} from '../table-testing';

const runs = {
	october: [
		{ id: 'E04', salary: 2800 },
		{ id: 'E17', salary: 3000 },
		{ id: 'E20', salary: 3100 }
	],
	november: [
		{ id: 'E04', salary: 2950 },
		{ id: 'E17', salary: 3300 },
		{ id: 'E20', salary: 3100 }
	]
};

/** Picks `item` from the menu of the salary cell on the line that holds `id`. */
const fromSalaryMenu = async (id: string, item: string) => {
	const row = [...document.querySelectorAll('.au-table tbody tr')].find((r) =>
		r.textContent?.includes(id)
	)!;
	rightClick(row.querySelector('.au-td[data-key="salary"]')!);
	await expect.element(page.getByRole('menu')).toBeVisible();
	await settled();
	await userEvent.click(
		page
			.getByRole('menuitem', { name: item })
			.or(page.getByRole('menuitemradio', { name: item }))
	);
};

describe('a field the aui file names, in a comparison', () => {
	const label = 'Gross pay';
	const aui = (view: 'diff' | 'pivot', rest = {}) =>
		auiOf(JSON.stringify({ $: { view, ...rest }, salary: { label } }));
	const expected = { E20: { salary: { from: 3100, to: 3400 } } };

	it('has that name in a diff’s notes, rules, menu and headings', async () => {
		await show(runs, {
			...aui('diff', { expected }),
			salary: { label, compare: { tolerance: 1 } },
			id: { label: 'Person' }
		});
		await expect.poll(() => text()).toContain(`E20 ${label}`);
		expect(text()).not.toContain('Salary');
		expect(document.querySelector('.au-diff-view select')?.textContent).toMatch(
			/Person/
		);
		document.querySelector<HTMLElement>('.au-compare-menu')!.click();
		await expect
			.element(page.getByRole('dialog').getByText(label))
			.toBeVisible();
		await userEvent.keyboard('{Escape}');
		rightClick(document.querySelector('.au-td[data-key="salary"]')!);
		await expect
			.element(
				page
					.getByRole('menu')
					.getByText(t('compare.fieldHeading', { field: label }))
			)
			.toBeVisible();
	});

	it('has it in a diff where one list lacks the field', async () => {
		const [october] = Object.values(runs);
		await show(
			{ october, november: october.slice(1).map(({ id }) => ({ id })) },
			aui('diff')
		);
		await expect
			.poll(() => text())
			.toContain(t('diff.columnRemoved', { column: label }));
		expect(text()).toContain(t('patch.columnRemoved', { column: label }));
	});

	it('is not given to a rule on every field of its name, where others are named apart', async () => {
		const side = (name: string) => ({ customer: { name }, order: { name } });
		await show(
			{ before: side('a'), after: side('b') },
			auiOf(
				JSON.stringify({
					$: { view: 'pivot' },
					'$.*.customer.name': { label: 'Customer name' },
					'$.*.order.name': { label: 'Order name' }
				})
			)
		);
		rightClick(document.querySelector('.au-table tbody .au-td:last-child')!);
		const menu = page.getByRole('menu');
		await expect
			.element(
				menu.getByText(t('compare.fieldHeading', { field: 'Customer name' }))
			)
			.toBeVisible();
		await expect
			.element(
				menu.getByText(t('compare.anywhere', { field: 'Name' }), {
					exact: true
				})
			)
			.toBeVisible();
	});

	it('is not given to such a rule in a diff either, where a field inside another has the name', async () => {
		const row = (name: string) => ({ id: 1, name, order: { name } });
		await show(
			{ before: [row('a')], after: [row('b')] },
			auiOf(
				JSON.stringify({
					$: { view: 'diff' },
					'$[].name': { label: 'Customer name' }
				})
			)
		);
		rightClick(document.querySelector('.au-td[data-key="name"]')!);
		await expect
			.element(
				page
					.getByRole('menu')
					.getByText(t('compare.anywhere', { field: 'Name' }), { exact: true })
			)
			.toBeVisible();
	});

	it('has it in the note on a key that can’t be used, as the bar above says it', async () => {
		const note = () =>
			[...document.querySelectorAll('.au-key-unused')].at(-1)?.textContent;
		const rows = (codes: number[]) =>
			codes.map((code, i) => ({ code, nr: i + 1, qty: code }));
		const lists = { before: rows([1, 1]), after: rows([1, 2]) };
		const aui = (by: string) =>
			auiOf(
				JSON.stringify({
					$: { view: 'diff', compare: { by } },
					code: { label: 'Article no.' },
					nr: { label: 'Line no.' }
				})
			);
		await show(lists, aui('code'));
		await expect
			.poll(note)
			.toContain(t('compare.matchedByField', { field: 'Line no.' }));
		expect(note()).toContain('“Article no.”');
		// One no list has is a name to correct in the aui file: as written there.
		await show(lists, aui('artcile_no'));
		await expect.poll(note).toContain('“artcile_no”');
	});

	it('has it in the menu of two objects side by side', async () => {
		await show(
			{ october: { salary: 1 }, november: { salary: 2 } },
			aui('pivot')
		);
		rightClick(document.querySelector('.au-table tbody .au-td:last-child')!);
		await expect
			.element(
				page
					.getByRole('menu')
					.getByText(t('compare.fieldHeading', { field: label }))
			)
			.toBeVisible();
	});
});

describe('expected changes in a diff', () => {
	let edits: AuiEdit[] = [];
	renderOnce(() =>
		show(
			runs,
			auiOf(
				JSON.stringify({
					$: {
						view: 'diff',
						expected: {
							E17: {
								salary: { from: 3000, to: 3300, note: 'Raise, HR ticket 412.' }
							},
							E20: { salary: { from: 3100, to: 3400 } }
						}
					}
				})
			),
			undefined,
			{ onviewedits: (e) => (edits = e) }
		)
	);

	it('a change as expected is counted as expected, its reason on hover', async () => {
		await expect
			.poll(() => text())
			.toContain(t('diff.count.expected', { count: 1, n: '1' }));
		const cell = document.querySelector('.au-td.au-expected')!;
		expect(cell.closest('tr')!.textContent).toContain('E17');
		expect(text()).toContain(t('diff.count.changed', { count: 1, n: '1' }));
	});

	it('a change marked as expected from its menu, with its reason, is no longer counted, for Save view', async () => {
		await fromSalaryMenu('E04', t('compare.expectedAdd'));
		const box = page.getByRole('dialog').getByRole('textbox');
		await userEvent.fill(box, 'New pay scale.');
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => text())
			.toContain(t('diff.count.expected', { count: 2, n: '2' }));
		expect(edits).toContainEqual({
			pattern: '$',
			option: 'expected',
			value: expect.objectContaining({
				E04: { salary: { from: 2800, to: 2950, note: 'New pay scale.' } }
			})
		});
	});
});

describe('notes in a diff', () => {
	it('show on the item, kept by the column the items are matched by, and are written there', async () => {
		let edits: AuiEdit[] = [];
		await show(
			runs,
			auiOf(
				'{ "$": { "view": "diff", "notes": { "E04": "New pay scale." } } }'
			),
			undefined,
			{ onviewedits: (e) => (edits = e) }
		);
		const marks = () => [...document.querySelectorAll('.au-note-mark')];
		await expect.poll(() => marks().length).toBe(1);
		expect(marks()[0].closest('tr')!.textContent).toContain('E04');
		await fromSalaryMenu('E17', t('notes.onThisItem'));
		await userEvent.fill(
			page.getByRole('dialog').getByRole('textbox'),
			'Raise.'
		);
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => marks().length).toBe(2);
		expect(edits).toContainEqual({
			pattern: '$',
			option: 'notes',
			value: { E04: 'New pay scale.', E17: 'Raise.' }
		});
	});
});

describe('expected changes in files opened together', () => {
	let edits: AuiEdit[] = [];
	renderOnce(() =>
		show(
			{
				first: { order: { eta: '2026-11-12', carrier: 'PPL', total: 52 } },
				second: { order: { eta: '2026-11-14', carrier: 'DPD', total: 52 } }
			},
			auiOf(
				JSON.stringify({
					$: {
						view: 'pivot',
						expected: {
							'$.order': {
								eta: {
									from: '2026-11-12',
									to: '2026-11-14',
									note: 'Carrier delay.'
								},
								total: { from: 52, to: 60 }
							}
						}
					}
				})
			),
			undefined,
			{ onviewedits: (e) => (edits = e) }
		)
	);

	it('a change as expected isn’t a difference, its reason on hover, and one that didn’t happen is said', async () => {
		await expect
			.poll(() => text())
			.toContain(t('table.differencesOnly', { n: '1' }));
		expect(document.querySelector('.au-expected-missed')?.textContent).toMatch(
			/total/i
		);
	});

	it('a change marked as expected from its line’s menu is kept by its place', async () => {
		const row = [...document.querySelectorAll('.au-table tbody tr')].find((r) =>
			/carrier/i.test(r.querySelector('.au-td')?.textContent ?? '')
		)!;
		rightClick(row.querySelector('.au-td:last-child')!);
		await expect.element(page.getByRole('menu')).toBeVisible();
		await settled();
		await userEvent.click(
			page.getByRole('menuitem', { name: t('compare.expectedAdd') })
		);
		await userEvent.fill(
			page.getByRole('dialog').getByRole('textbox'),
			'New carrier.'
		);
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => text()).toContain(t('table.noDifferences'));
		expect(edits).toContainEqual({
			pattern: '$',
			option: 'expected',
			value: {
				'$.order': expect.objectContaining({
					carrier: { from: 'PPL', to: 'DPD', note: 'New carrier.' }
				})
			}
		});
	});
});
