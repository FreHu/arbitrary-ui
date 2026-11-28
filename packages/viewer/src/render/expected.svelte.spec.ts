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
} from './table-testing';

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
		const cell = document.querySelector('td.au-expected')!;
		expect(cell.closest('tr')!.textContent).toContain('E17');
		expect(text()).toContain(t('diff.count.changed', { count: 1, n: '1' }));
	});

	it('an expected change that didn’t happen is said', () => {
		expect(
			document.querySelector('.au-expected-missed')?.textContent
		).toContain('E20');
	});

	it('a change marked as expected from its menu, with its reason, is no longer counted, for Save view', async () => {
		const row = [...document.querySelectorAll('.au-table tbody tr')].find((r) =>
			r.textContent?.includes('E04')
		)!;
		rightClick(row.querySelector('td[data-key="salary"]')!);
		await expect.element(page.getByRole('menu')).toBeVisible();
		await settled();
		await userEvent.click(
			page.getByRole('menuitem', { name: t('compare.expectedAdd') })
		);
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
		const row = [...document.querySelectorAll('.au-table tbody tr')].find((r) =>
			r.textContent?.includes('E17')
		)!;
		rightClick(row.querySelector('td[data-key="salary"]')!);
		await expect.element(page.getByRole('menu')).toBeVisible();
		await settled();
		await userEvent.click(
			page.getByRole('menuitem', { name: t('notes.addItem') })
		);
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
			/carrier/i.test(r.querySelector('td')?.textContent ?? '')
		)!;
		rightClick(row.querySelector('td:last-child')!);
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
