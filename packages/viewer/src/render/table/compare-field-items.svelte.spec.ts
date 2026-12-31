// A comparison's Compare section in a field's menu: the rules that would let its differences pass,
// with how many, and Save view writing them on the field by its name.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import first from '@arbitrary-ui/examples/fixtures/api-responses-without-rules/get-order.first-call.json?raw';
import second from '@arbitrary-ui/examples/fixtures/api-responses-without-rules/get-order.second-call.json?raw';
import {
	auiOf,
	closeMenu,
	heading,
	menuLines,
	renderOnce,
	rightClick,
	settled,
	show,
	text
} from '../table-testing';

/** Right-clicks the pivot line whose key reads `key`, in its last column, and waits for the menu. */
async function lineMenu(key: string) {
	const tr = [...document.querySelectorAll('.au-table tbody tr')].find((r) =>
		r
			.querySelector('.au-td')
			?.textContent?.trim()
			.toLowerCase()
			.startsWith(key.toLowerCase())
	);
	if (!tr) throw new Error(`no line "${key}"`);
	rightClick(tr.querySelector('.au-td:last-child')!);
	await expect.element(page.getByRole('menu')).toBeVisible();
	await settled();
}

const pick = (name: string) =>
	userEvent.click(page.getByRole('menuitemcheckbox', { name, exact: false }));

describe('a pivot line’s Compare section', () => {
	let edits: AuiEdit[] = [];
	renderOnce(() =>
		show(
			{
				first: { status: 'Shipped', total: 10, requestId: 'a1' },
				second: { status: 'SHIPPED', total: 10.004, requestId: 'b2' }
			},
			auiOf('{ "$": { "view": "pivot" } }'),
			undefined,
			{ onviewedits: (e) => (edits = e) }
		)
	);

	it('offers what would let the line’s values pass, and leaving the field out', async () => {
		await expect
			.poll(() => text())
			.toContain(t('table.differencesOnly', { n: '3' }));
		await lineMenu('Status');
		const lines = menuLines();
		expect(lines).toContain(
			`» ${t('compare.fieldHeading', { field: 'Status' })}`
		);
		expect(lines.join('\n')).toContain(t('compare.ruleIgnoreCase'));
		expect(lines.join('\n')).toContain(t('compare.ruleOff'));
		await closeMenu();
	});

	it('sizes a tolerance to the two numbers, offered as a choice', async () => {
		await lineMenu('Total');
		await userEvent.click(page.getByRole('menuitemradio', { name: '± 0.005' }));
		await expect
			.poll(() => text())
			.toContain(t('table.differencesOnly', { n: '2' }));
	});

	it('Don’t compare leaves the field out, and Save view writes each rule on its field by name', async () => {
		await lineMenu('Status');
		await pick(t('compare.ruleIgnoreCase'));
		await closeMenu();
		await lineMenu('Request');
		await pick(t('compare.ruleOff'));
		await closeMenu();
		await expect
			.poll(() => text())
			.not.toContain(t('table.differencesOnly', { n: '1' }));
		expect(edits).toEqual([
			{ pattern: 'total', option: 'compare', value: { tolerance: 0.005 } },
			{ pattern: 'status', option: 'compare', value: { ignoreCase: true } },
			{ pattern: 'requestId', option: 'compare', value: false }
		]);
	});

	it('Ignore… lists the rules on fields, those not saved marked, each with a way to take it away', async () => {
		await userEvent.click(
			page.getByRole('button', { name: t('compare.ignore'), exact: false })
		);
		const dialog = page.getByRole('dialog', { name: t('compare.ignoreMenu') });
		await expect.element(dialog).toBeVisible();
		expect(dialog.element().textContent).toContain(t('compare.fieldsHeading'));
		expect(dialog.element().textContent).toContain(t('compare.notSaved'));
		const line = [...dialog.element().querySelectorAll('li')].find((l) =>
			/request/i.test(l.textContent ?? '')
		)!;
		const remove = line.querySelector('button')!;
		expect(remove.getAttribute('aria-label')).toMatch(/request/i);
		await userEvent.click(remove);
		await userEvent.keyboard('{Escape}');
		expect(edits.map((e) => e.pattern)).toEqual(['total', 'status']);
	});

	it('a rule set shows ticked, and unticking takes it away', async () => {
		await lineMenu('Status');
		await pick(t('compare.ruleIgnoreCase'));
		await closeMenu();
		expect(edits.map((e) => e.pattern)).toEqual(['total']);
	});
});

describe('a diff column’s Compare section', () => {
	renderOnce(() =>
		show(
			{
				before: [
					{ sku: 'A', price: 1 },
					{ sku: 'B', price: 2 },
					{ sku: 'C', price: 3 }
				],
				after: [
					{ sku: 'A', price: 1.001 },
					{ sku: 'B', price: 2.001 },
					{ sku: 'C', price: 9 }
				]
			},
			auiOf('{ "$": { "view": "diff" } }')
		)
	);

	it('counts how many changed items each rule lets pass, and one outlier stays a change', async () => {
		await expect
			.poll(() => text())
			.toContain(t('diff.count.changed', { count: 3, n: '3' }));
		rightClick(heading('Price'));
		await expect.element(page.getByRole('menu')).toBeVisible();
		await settled();
		await expect
			.element(page.getByRole('menuitemradio', { name: '± 0.001' }))
			.toBeVisible();
		await userEvent.fill(page.getByLabelText(t('compare.tolerance')), '0,5');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => document.querySelector('[role=menu]')).toBeNull();
		await expect
			.poll(() => text())
			.toContain(t('diff.count.changed', { count: 1, n: '1' }));
	});
});

/** Finds the strip that offers to leave out the fields that always differ. */
const strip = () => document.querySelector('.au-always-differ');

describe('the fields that always differ', () => {
	it('two calls of one API: the request’s id and time are offered, and the offer leaves them out', async () => {
		let edits: AuiEdit[] = [];
		const c = combineFiles([
			{ name: 'get-order.first-call.json', text: first },
			{ name: 'get-order.second-call.json', text: second }
		]);
		await show(parseJson(c.text), auiOf(c.auiText!), undefined, {
			onviewedits: (e) => (edits = e)
		});
		await expect.poll(strip).toBeTruthy();
		expect(strip()!.textContent).toMatch(/request/i);
		expect(strip()!.textContent).toMatch(/timestamp/i);
		expect(strip()!.textContent).toContain(
			t('compare.changesEveryCall', { fields: '', count: 2 }).trim()
		);
		await userEvent.click(
			page.getByRole('button', {
				name: t('compare.alwaysDifferApply', { count: 2 })
			})
		);
		await expect.poll(strip).toBeNull();
		expect(edits).toEqual([
			{ pattern: 'requestId', option: 'compare', value: false },
			{ pattern: 'timestamp', option: 'compare', value: false }
		]);
	});

	it('a diff of two lists: a time changed in every item is offered, a price changed in every item isn’t; Keep comparing hides the offer', async () => {
		const item = (sku: string, price: number, hour: number) => ({
			sku,
			price,
			syncedAt: `2026-11-10T${String(hour).padStart(2, '0')}:00:00Z`
		});
		await show(
			{
				before: ['A', 'B', 'C'].map((k, i) => item(k, i + 1, 9)),
				after: ['A', 'B', 'C'].map((k, i) => item(k, i + 2, 10))
			},
			auiOf('{ "$": { "view": "diff" } }')
		);
		await expect.poll(strip).toBeTruthy();
		expect(strip()!.textContent).toMatch(/synced/i);
		expect(strip()!.textContent).toContain(
			t('compare.timesEveryItem', { fields: '', count: 1 }).trim()
		);
		expect(strip()!.textContent).not.toMatch(/price/i);
		await userEvent.click(
			page.getByRole('button', { name: t('compare.alwaysDifferKeep') })
		);
		await expect.poll(strip).toBeNull();
	});
});

describe('where a comparison’s rules come from', () => {
	/** Shows a pivot under rules brought from `names`, and returns what says where they come from. */
	async function saidFrom(
		data: Record<string, object>,
		rules: string,
		names: string[],
		count: number
	): Promise<string> {
		await show(data, auiOf(rules), undefined, {
			rulesFrom: { names, count }
		});
		const note = () => document.querySelector('.au-rules-from');
		await expect.poll(note).toBeTruthy();
		return note()!.textContent.trim();
	}

	it('a rules file brought with the files says how many rules it holds, and where they are listed', async () => {
		expect(
			await saidFrom(
				{ first: { a: 1 }, second: { a: 2 } },
				'{ "$": { "view": "pivot" }, "a": { "compare": false } }',
				['api-rules.aui.json'],
				1
			)
		).toBe(
			t('compare.rulesFrom', { files: 'api-rules.aui.json', count: 1, n: '1' })
		);
	});

	it('a rule whose path matches nothing says so, in a pivot and in a diff', async () => {
		const notes = () =>
			[...document.querySelectorAll('.au-rule-unmatched')].map((n) =>
				n.textContent.trim()
			);
		await show(
			{
				first: { requestId: 'a', total: 1 },
				second: { requestId: 'b', total: 9 }
			},
			auiOf(
				'{ "$": { "view": "pivot" }, "$.requestId": { "compare": false }, "$.*.total": { "compare": { "tolerance": 5 } } }'
			)
		);
		await expect.poll(notes).toEqual([
			t('compare.unmatchedRuleHint', {
				path: '$.requestId',
				hint: '$.*.requestId'
			})
		]);
		document.body.replaceChildren();
		await show(
			{ before: [{ sku: 'A', price: 1 }], after: [{ sku: 'A', price: 20 }] },
			auiOf(
				'{ "$": { "view": "diff" }, "$.*[].price": { "compare": { "tolerance": 5 } }, "$.*[].gone": { "compare": false } }'
			)
		);
		await expect
			.poll(notes)
			.toEqual([t('compare.unmatchedRule', { path: '$.*[].gone' })]);
	});

	it('rules from several aui files name every one of them', async () => {
		expect(
			await saidFrom(
				{ first: { a: 1, b: 1 }, second: { a: 2, b: 2 } },
				'{ "$": { "view": "pivot" }, "a": { "compare": false }, "b": { "compare": false } }',
				['api-rules.aui.json', 'first.aui.json'],
				2
			)
		).toBe(
			t('compare.rulesFrom', {
				files: 'api-rules.aui.json and first.aui.json',
				count: 2,
				n: '2'
			})
		);
	});
});

describe('what the rules let pass', () => {
	const passedCells = () => [...document.querySelectorAll('.au-td.au-passed')];
	const note = () => document.querySelector('.au-rules-passed');

	it('a pivot: a value within the tolerance shows faintly, says what it differs from, and is counted', async () => {
		await show(
			{
				first: { total: 10, name: 'Tea' },
				second: { total: 10.004, name: 'Tea' }
			},
			auiOf(
				'{ "$": { "view": "pivot" }, "total": { "compare": { "tolerance": 0.01 } } }'
			)
		);
		await expect.poll(() => passedCells().length).toBe(2);
		expect(note()!.textContent.trim()).toBe(
			t('compare.passedCount', { count: 1, n: '1' })
		);
		expect(document.querySelector('.au-td.au-diff')).toBeNull();
	});

	it('a diff of two lists: an item a rule lets pass is unchanged, counted, and faint once unchanged items show', async () => {
		await show(
			{
				before: [
					{ sku: 'A', price: 1 },
					{ sku: 'B', price: 2 }
				],
				after: [
					{ sku: 'A', price: 1.004 },
					{ sku: 'B', price: 3 }
				]
			},
			auiOf(
				'{ "$": { "view": "diff" }, "price": { "compare": { "tolerance": 0.01 } } }'
			)
		);
		await expect.poll(note).toBeTruthy();
		expect(note()!.textContent.trim()).toBe(
			t('compare.passedCount', { count: 1, n: '1' })
		);
		await userEvent.click(
			page.getByRole('button', { name: t('diff.showSame') })
		);
		await expect.poll(() => passedCells().length).toBe(1);
	});
});

describe('where a field’s rule applies', () => {
	let edits: AuiEdit[] = [];
	renderOnce(() =>
		show(
			{
				first: { order: { id: 'A1', total: 1 }, customer: { id: 'C1' } },
				second: { order: { id: 'B2', total: 1 }, customer: { id: 'C2' } }
			},
			auiOf('{ "$": { "view": "pivot" } }'),
			undefined,
			{ onviewedits: (e) => (edits = e) }
		)
	);

	/** Right-clicks the `n`th line shown whose key reads id, in its last column. */
	async function idMenu(n: number) {
		const lines = [...document.querySelectorAll('.au-table tbody tr')].filter(
			(r) =>
				/(^|›\s*)id$/i.test(
					r.querySelector('.au-td')?.textContent?.trim() ?? ''
				)
		);
		rightClick(lines[n].querySelector('.au-td:last-child')!);
		await expect.element(page.getByRole('menu')).toBeVisible();
		await settled();
	}

	it('a name at several places asks where, only here by default, and a rule there leaves the other place compared', async () => {
		await expect
			.poll(() => text())
			.toContain(t('table.differencesOnly', { n: '2' }));
		await idMenu(0);
		await expect
			.element(page.getByRole('menuitemradio', { name: t('compare.onlyHere') }))
			.toHaveAttribute('aria-checked', 'true');
		await pick(t('compare.ruleOff'));
		await closeMenu();
		await expect
			.poll(() => text())
			.toContain(t('table.differencesOnly', { n: '1' }));
		expect(edits).toEqual([
			{ pattern: '$.*.order.id', option: 'compare', value: false }
		]);
	});

	it('Every … puts the rule on the name, and the menu stays open to set it', async () => {
		await idMenu(0);
		await userEvent.click(
			page.getByRole('menuitemradio', {
				name: t('compare.anywhere', { field: '' }).split('“')[0],
				exact: false
			})
		);
		await expect.element(page.getByRole('menu')).toBeVisible();
		await pick(t('compare.ruleOff'));
		await closeMenu();
		expect(edits.map((e) => e.pattern)).toEqual(['$.*.order.id', 'id']);
	});
});

describe('what a list’s items match by', () => {
	let edits: AuiEdit[] = [];
	const item = (sku: string, name: string, qty: number) => ({ qty, name, sku });
	const a = { lines: [item('A', 'Pen', 1), item('B', 'Ink', 2)] };
	const b = {
		lines: [item('N', 'Cap', 9), item('A', 'Pen', 1), item('B', 'Ink', 3)]
	};
	const choice = (name: string) =>
		page.getByRole('menuitemradio', { name, exact: true });
	const openOn = async (value: string) => {
		const cell = [...document.querySelectorAll('.au-table tbody .au-td')]
			.filter((c) => c.textContent?.trim() === value)
			.at(-1);
		rightClick(cell!);
		await expect.element(page.getByRole('menu')).toBeVisible();
		await settled();
	};

	it('is picked on a line inside it, and Save view writes the field as `by`', async () => {
		await show({ a, b }, auiOf('{ "$": { "view": "pivot" } }'), undefined, {
			onviewedits: (e) => (edits = e)
		});
		await openOn('9');
		expect(menuLines().join('\n')).toContain(t('compare.matchItemsBy'));
		// The best first, then what is no field.
		const order = [...document.querySelectorAll('[role="menuitemradio"]')].map(
			(o) => o.textContent.trim()
		);
		const from = order.indexOf('SKU');
		expect(order.slice(from, from + 5)).toEqual([
			'SKU',
			'Name',
			'Qty',
			t('diff.byValues'),
			t('diff.byPosition')
		]);
		await userEvent.click(choice('Name'));
		await expect
			.poll(() => edits)
			.toEqual([
				expect.objectContaining({
					pattern: 'lines',
					option: 'compare',
					value: { by: 'name' }
				}) as AuiEdit
			]);
	});

	it('is the place for this view alone', async () => {
		edits = [];
		await show({ a, b }, auiOf('{ "$": { "view": "pivot" } }'), undefined, {
			onviewedits: (e) => (edits = e)
		});
		await expect
			.poll(() => text())
			.toContain(t('table.differencesOnly', { n: '4' }));
		await openOn('9');
		await userEvent.click(choice(t('diff.byPosition')));
		await expect
			.poll(() => text())
			.toContain(t('table.differencesOnly', { n: '9' }));
		expect(edits).toEqual([]);
	});

	it('is offered on a diff’s column of lists', async () => {
		await show(
			{ a: [{ id: 1, ...a }], b: [{ id: 1, ...b }] },
			auiOf('{ "$": { "view": "diff" } }'),
			undefined,
			{ onviewedits: (e) => (edits = e) }
		);
		const cells = [...document.querySelectorAll('.au-table tbody tr .au-td')];
		rightClick(cells.at(-1)!);
		await expect.element(page.getByRole('menu')).toBeVisible();
		await userEvent.click(choice('Name'));
		await expect
			.poll(() => edits)
			.toEqual([
				expect.objectContaining({
					pattern: 'lines',
					value: { by: 'name' }
				}) as AuiEdit
			]);
	});
});

describe('a line of a list inside, its items matched by their key', () => {
	let edits: AuiEdit[] = [];
	const lines = [
		{ sku: 'A-1', price: 10 },
		{ sku: 'B-2', price: 20 }
	];
	renderOnce(() =>
		show(
			{
				first: { price: 1, lines },
				second: {
					price: 1,
					lines: [{ sku: 'N-0', price: 5 }, { sku: 'A-1', price: 11 }, lines[1]]
				}
			},
			auiOf('{ "$": { "view": "pivot" } }'),
			undefined,
			{ onviewedits: (e) => (edits = e) }
		)
	);

	it('shows one added and one changed as three lines that differ', async () => {
		await expect
			.poll(() => text())
			.toContain(t('table.differencesOnly', { n: '3' }));
	});

	it('Only here writes the rule for the field of every item', async () => {
		const tr = [...document.querySelectorAll('.au-table tbody tr')].find((r) =>
			r.textContent?.includes('11')
		)!;
		rightClick(tr.querySelector('.au-td:last-child')!);
		await expect.element(page.getByRole('menu')).toBeVisible();
		await pick(t('compare.ruleOff'));
		await expect
			.poll(() => edits)
			.toEqual([
				expect.objectContaining({
					pattern: '$.*.lines[].price',
					value: false
				}) as AuiEdit
			]);
	});
});

describe('a rule on a field called value, in a markdown document', () => {
	const DOC = [
		'```json #cmp',
		'{"first": {"value": "Shipped", "id": "a"}, "second": {"value": "SHIPPED", "id": "b"}}',
		'```'
	].join('\n');
	const PIVOT = { '$.blocks.cmp': { view: 'pivot' } };

	/** Shows the comparison under `aui`, and gives what Save view would write. */
	async function shown(aui: object) {
		let edits: readonly AuiEdit[] = [];
		await show(
			parseResponse(DOC, 'a.md').value,
			auiOf(JSON.stringify({ ...PIVOT, ...aui })),
			undefined,
			{ onviewedits: (e: readonly AuiEdit[]) => (edits = e) }
		);
		return () => edits;
	}
	const checked = (name: string) =>
		expect.poll(() =>
			page
				.getByRole('menuitemcheckbox', { name, exact: false })
				.element()
				.getAttribute('aria-checked')
		);

	it('is compared again once the file’s Do not compare is taken off', async () => {
		const edits = await shown({ value: { compare: false } });
		await lineMenu('Value');
		await checked(t('compare.ruleOff')).toBe('true');
		await pick(t('compare.ruleOff'));
		await checked(t('compare.ruleOff')).toBe('false');
		await expect
			.poll(edits)
			.toEqual([{ pattern: 'value', option: 'compare', value: undefined }]);
		await pick(t('compare.ruleOff'));
		await expect.poll(edits).toEqual([]);
		await closeMenu();
	});

	it('comes and goes with its tick, and leaves nothing to save', async () => {
		const edits = await shown({});
		await lineMenu('Value');
		await pick(t('compare.ruleIgnoreCase'));
		await checked(t('compare.ruleIgnoreCase')).toBe('true');
		await expect
			.poll(edits)
			.toEqual([
				{ pattern: 'value', option: 'compare', value: { ignoreCase: true } }
			]);
		await pick(t('compare.ruleIgnoreCase'));
		await checked(t('compare.ruleIgnoreCase')).toBe('false');
		await expect.poll(edits).toEqual([]);
		await closeMenu();
	});
});
