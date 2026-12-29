// A host that writes the document's text lets the reader edit a table's cell in place: the field
// holds the value as written in the file, and the host gets the one range to replace.
import { beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import { EditorView } from '@codemirror/view';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import '../render/layout.css';
import { mountViewer } from '../mount.svelte';
import { viewerDoc } from './doc-testing';
import { editing } from './value-edits-testing';
import { pass, pollClock, stopClock } from '../render/clock-testing';
import { heading, rightClick, withPlugin } from '../render/table-testing';
import FenceTesting from '../render/FenceTesting.svelte';

const CSV = 'sku,price,note\nA-1,10.50,"big, red"\nB-2,20.00,\nC-3,30.00,x\n';

const cell = (row: number, key: string) =>
	document.querySelectorAll<HTMLElement>(
		`.au-table tbody td[data-key="${key}"]`
	)[row];
const field = (column: string) =>
	page.getByRole('textbox', { name: t('table.editCell', { column }) });

// A message at the bottom stays for a while after the test that made it.
beforeEach(() => {
	for (const old of document.querySelectorAll('.au-toast')) old.remove();
});

/** Shows the CSV and changes its first price, as typing it and Enter do. */
async function priceChanged() {
	const shown = editing(CSV);
	await expect.poll(() => cell(0, 'price')).toBeTruthy();
	cell(0, 'price').click();
	await userEvent.fill(field('Price'), '11.25');
	await userEvent.keyboard('{Enter}');
	const changed = CSV.replace('10.50', '11.25');
	await expect.poll(() => shown.host.text).toBe(changed);
	return { ...shown, changed };
}

describe('editing a table’s cell', () => {
	it('opens the cell as a field holding the value as written in the file, and writes the one range', async () => {
		const { changes, host } = editing(CSV);
		await expect.poll(() => cell(0, 'price')).toBeTruthy();
		cell(0, 'price').click();
		await expect.element(field('Price')).toHaveValue('10.50');
		await userEvent.fill(field('Price'), '11.25');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => host.text).toBe(CSV.replace('10.50', '11.25'));
		expect(changes).toEqual([
			{
				start: 19,
				end: 24,
				text: '11.25',
				was: '10.50',
				row: { start: 15, end: 35 }
			}
		]);
		await expect.poll(() => cell(0, 'price').textContent?.trim()).toBe('11.25');
	});

	it('lays the field over the cell: the column keeps its width, and a long value shows whole', async () => {
		editing('id,when\n1,2026-07-12T00:00:00Z\n2,2026-07-08T03:29:00Z\n');
		await expect.poll(() => cell(0, 'when')).toBeTruthy();
		const widths = () =>
			[...document.querySelectorAll('.au-table thead th')].map(
				(th) => th.getBoundingClientRect().width
			);
		const before = widths();
		cell(0, 'id').click();
		await expect.element(field('ID')).toHaveValue('1');
		expect(widths()).toEqual(before);
		await userEvent.keyboard('{Escape}');
		cell(0, 'when').click();
		await expect.element(field('When')).toBeVisible();
		const when = field('When').element() as HTMLInputElement;
		// A date starts as the reader writes one; F2 shows it as written in the file, which is longer.
		expect(when.value).toBe('7/12/2026');
		await userEvent.keyboard('{F2}');
		expect(when.value).toBe('2026-07-12T00:00:00Z');
		expect(widths()).toEqual(before);
		// Nothing of the value is cut off: the field is as wide as what it holds.
		expect(when.scrollWidth).toBeLessThanOrEqual(when.clientWidth);
		// F2 again swaps it back, and the hint says which way F2 goes next.
		await expect.element(page.getByText(t('table.editYourWay'))).toBeVisible();
		await userEvent.keyboard('{F2}');
		expect(when.value).toBe('7/12/2026');
		await expect
			.element(page.getByText(t('table.editAsWritten')))
			.toBeVisible();
	});

	it('shows a quoted field without its quotes, and quotes what needs it', async () => {
		const { host } = editing(CSV);
		await expect.poll(() => cell(0, 'note')).toBeTruthy();
		cell(0, 'note').click();
		await expect.element(field('Note')).toHaveValue('big, red');
		await userEvent.fill(field('Note'), 'big, "very" red');
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => host.text)
			.toBe(CSV.replace('"big, red"', '"big, ""very"" red"'));
	});

	it('fills a cell the file leaves empty', async () => {
		const { host } = editing(CSV);
		await expect.poll(() => cell(1, 'note')).toBeTruthy();
		cell(1, 'note').click();
		await expect.element(field('Note')).toHaveValue('');
		await userEvent.fill(field('Note'), 'new');
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => host.text)
			.toBe(CSV.replace('20.00,\n', '20.00,new\n'));
	});

	it('leaves the cell as it was on Esc, and writes nothing', async () => {
		const { changes } = editing(CSV);
		await expect.poll(() => cell(0, 'sku')).toBeTruthy();
		cell(0, 'sku').click();
		await userEvent.fill(field('SKU'), 'Z-9');
		await userEvent.keyboard('{Escape}');
		await expect.element(field('SKU')).not.toBeInTheDocument();
		expect(changes).toEqual([]);
		expect(cell(0, 'sku').textContent?.trim()).toBe('A-1');
	});

	it('takes the last change back on Ctrl+Z, and makes it again on Ctrl+Shift+Z', async () => {
		const { host } = editing(CSV);
		await expect.poll(() => cell(0, 'sku')).toBeTruthy();
		cell(0, 'sku').click();
		await userEvent.fill(field('SKU'), 'Z-9');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => host.text).toBe(CSV.replace('A-1', 'Z-9'));
		await expect.element(field('SKU')).not.toBeInTheDocument();
		await userEvent.keyboard('{Control>}z{/Control}');
		await expect.poll(() => host.text).toBe(CSV);
		await userEvent.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
		await expect.poll(() => host.text).toBe(CSV.replace('A-1', 'Z-9'));
	});

	it('takes a link in a cell as its text: a click on it opens the field', async () => {
		editing('name,email\nAnn,ann@example.com\nBob,bob@example.com\n');
		await expect.poll(() => cell(0, 'email')?.querySelector('a')).toBeTruthy();
		const link = cell(0, 'email').querySelector('a')!;
		expect(getComputedStyle(link).pointerEvents).toBe('none');
		await userEvent.click(cell(0, 'email'));
		await expect.element(field('Email')).toHaveValue('ann@example.com');
	});

	it.each([
		[
			'stock.json',
			'[{"sku": "A-1", "sold": true}, {"sku": "B-2", "sold": false}]'
		],
		['stock.csv', 'sku,sold\nA-1,true\nB-2,false\n']
	])(
		'says why a yes or no the host refuses stayed as it was, in %s',
		async (name, text) => {
			editing(text, name, true, {
				writeText: () => Promise.resolve('The file is locked.')
			});
			await expect.poll(() => cell(0, 'sold')).toBeTruthy();
			cell(0, 'sold').click();
			await expect
				.element(page.getByRole('alert'))
				.toHaveTextContent('The file is locked.');
			expect(page.getByText('The file is locked.').elements()).toHaveLength(1);
		}
	);

	it('says on the cells of a table inside JSON kept in a text that they can’t be changed', async () => {
		const inner = JSON.stringify([
			{ sku: 'A-1', qty: 1 },
			{ sku: 'B-2', qty: 2 }
		]);
		editing(JSON.stringify({ id: 1, payload: inner }), 'log.json');
		await expect.poll(() => cell(0, 'sku')).toBeTruthy();
		expect(cell(0, 'sku').classList.contains('au-readonly')).toBe(true);
		expect(cell(0, 'sku').dataset.tooltip).toBe(t('table.editNested'));
	});

	it('says why a computed column’s cell can’t be changed, and opens no field on it', async () => {
		const target = document.createElement('div');
		document.body.append(target);
		const v = mountViewer(
			target,
			viewerDoc('qty,price\n2,10\n3,5\n', {
				name: 'lines.csv',
				editing: true,
				writeText: () => Promise.resolve(undefined),
				auiOptions: { $: { compute: { total: 'qty * price' } } }
			})
		);
		onTestFinished(async () => {
			await v.destroy();
			target.remove();
		});
		await expect.poll(() => cell(0, 'total')).toBeTruthy();
		const total = cell(0, 'total');
		expect(total.classList.contains('au-readonly')).toBe(true);
		expect(total.dataset.tooltip).toBe(t('table.editComputed'));
		expect(getComputedStyle(total).cursor).toBe('not-allowed');
		expect(getComputedStyle(cell(0, 'qty')).cursor).toBe('text');
		total.click();
		await expect.element(field('Total')).not.toBeInTheDocument();
	});

	it('tells the host a CSV can be edited and YAML can’t, though it writes the text of both', async () => {
		const told: boolean[] = [];
		const target = document.createElement('div');
		document.body.append(target);
		const doc = (text: string, name: string) =>
			viewerDoc(text, {
				name,
				editing: true,
				writeText: () => Promise.resolve(undefined)
			});
		const v = mountViewer(target, doc(CSV, 'stock.csv'), {
			canEdit: (on) => told.push(on)
		});
		onTestFinished(async () => {
			await v.destroy();
			target.remove();
		});
		await expect.poll(() => told.at(-1)).toBe(true);
		// From the first: a "can't" before it can would turn the host's Edit off as it opens.
		expect(told).not.toContain(false);
		expect(document.querySelector('.au-table.au-editing')).not.toBeNull();
		// Editing turned off and on, the text sent again, a value written: never a moment it can't,
		// which would turn the host's Edit off.
		const before = told.length;
		v.update({ editing: false });
		v.update({ editing: true, text: CSV });
		v.update({ text: CSV.replace('10.50', '11.00') });
		await new Promise((r) => setTimeout(r, 200));
		expect(told.slice(before)).not.toContain(false);
		v.update(
			doc('- sku: Z-9\n  price: 1\n- sku: Y-8\n  price: 2\n', 'stock.yaml')
		);
		await expect.poll(() => told.at(-1)).toBe(false);
		// Its table shows, as one whose cells don't open.
		await expect.poll(() => cell(0, 'sku')?.textContent?.trim()).toBe('Z-9');
		expect(document.querySelector('.au-table.au-editing')).toBeNull();
	});

	it('opens no field on a click while editing is off', async () => {
		editing(CSV, 'stock.csv', false);
		await expect.poll(() => cell(0, 'sku')).toBeTruthy();
		cell(0, 'sku').click();
		await expect.element(field('SKU')).not.toBeInTheDocument();
	});

	// Wider than its values need, the table shares the room out by what each column holds: a field
	// that took its cell's place would claim that share for its column, and the others would shrink.
	it('keeps every column’s width while a field is open, in a table wider than its values', async () => {
		const ORDERS = [
			'Order,Placed,Customer,Email,Zip,Total,Currency,Paid,Tags,Metadata',
			'#1201,2026-07-01T18:28:00Z,Ann Novak,ann.novak@example.com,10115,20.61,USD,false,priority,"{""source"":""search""}"',
			'#1202,2026-07-05T04:57:00Z,Cleo Müller,cleo.muller@example.com,00100,356.92,USD,true,,"{""source"":""social""}"',
			'#1203,2026-07-05T15:48:00Z,Cleo Novak,cleo.novak@example.com,60601,102.21,EUR,true,gift,',
			''
		].join('\n');
		const { target } = editing(ORDERS, 'orders.csv');
		target.style.width = '1800px';
		const widths = () =>
			[...document.querySelectorAll('.au-table thead tr:first-child th')]
				.map((th) => th.getBoundingClientRect().width.toFixed(2))
				.join(' ');
		let last = '';
		await expect
			.poll(
				() => {
					const now = widths();
					const steady = now === last && cell(0, 'Order') !== undefined;
					last = now;
					return steady;
				},
				{ interval: 200 }
			)
			.toBe(true);
		for (const column of ['Order', 'Email', 'Total', 'Tags', 'Metadata']) {
			cell(1, column).click();
			await expect.poll(() => document.activeElement?.tagName).toBe('TEXTAREA');
			expect(widths(), column).toBe(last);
			await userEvent.keyboard('{Escape}');
		}
	});
});

describe('a double-click with Edit off', () => {
	it('selects a word and opens nothing, on a text, a list or a computed value', async () => {
		const { changes } = editing(CSV, undefined, false, {
			auiOptions: { $: { compute: { double: 'price * 2' } } }
		});
		await expect.poll(() => cell(0, 'double')).toBeTruthy();
		for (const key of ['note', 'price', 'double']) {
			await page
				.elementLocator(cell(0, key))
				.dblClick({ position: { x: 16, y: 14 } });
			await new Promise((r) => setTimeout(r, 100));
			expect(document.querySelector('.rename')).toBeNull();
			expect(document.querySelector('.au-tooltip')).toBeNull();
			expect(getSelection()?.toString().trim()).not.toBe('');
		}
		expect(changes).toEqual([]);
	});
});

describe('a cut-off cell with Edit off', () => {
	const LONG = 'Leave it with the porter, not at the door. '.repeat(20).trim();
	const ROWS = JSON.stringify([
		{ id: 1, note: LONG, size: { w: 10, h: 20 } },
		{ id: 2, note: 'Oak', size: { w: 20, h: 30 } }
	]);
	const opened = () => document.querySelectorAll('[aria-expanded=true]').length;

	it('stays open on a double-click, which selects a word in a text', async () => {
		editing(ROWS, 'items.json', false);
		await expect.poll(() => cell(0, 'note')).toBeTruthy();
		await expect
			.poll(() => cell(0, 'note').querySelector('[data-cut]'))
			.toBeTruthy();
		await page
			.elementLocator(cell(0, 'note'))
			.dblClick({ position: { x: 40, y: 14 } });
		await expect.poll(opened).toBe(1);
		expect(getSelection()?.toString().trim()).toMatch(/^\w+$/);
		await page
			.elementLocator(cell(0, 'size').querySelector('button')!)
			.dblClick();
		await expect
			.poll(() => cell(0, 'size').querySelector('[aria-expanded=true]'))
			.toBeTruthy();
	});
});

describe('with Edit off, the page says where it is', () => {
	const said = () =>
		[...document.querySelectorAll('.au-tooltip')].at(-1)?.textContent;
	const menu = () => document.querySelector('[role=menu]');
	const TASKS =
		'- [ ] Milk\n\n  - [ ] Oat\n\n| Sku | Price |\n| --- | --- |\n| A-1 | 10 |\n';
	/** Clicks a task's box as a mouse or a finger does: the box is disabled, and hears nothing itself. */
	const pressBox = (n: number, pointerType = 'mouse') => {
		const box = document.querySelectorAll('.au-markdown input')[n];
		const r = box.getBoundingClientRect();
		const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
		const at = document.elementFromPoint(x, y)!;
		expect(at).not.toBe(box);
		at.dispatchEvent(
			new PointerEvent('click', {
				bubbles: true,
				clientX: x,
				clientY: y,
				pointerType
			})
		);
	};

	it('on F2 on a cell, each time, or why that cell can’t be changed at all', async () => {
		editing(CSV, undefined, false, {
			auiOptions: { $: { compute: { double: 'price * 2' } } }
		});
		await expect.poll(() => cell(0, 'double')).toBeTruthy();
		document.querySelector<HTMLElement>('.au-table')!.focus();
		await userEvent.keyboard('{ArrowRight}');
		for (let i = 0; i < 2; i++) {
			await userEvent.keyboard('{F2}');
			await expect.poll(said).toBe(t('table.editOff'));
			await userEvent.keyboard('{Escape}');
			await expect.poll(said).toBeUndefined();
		}
		for (let i = 0; i < 4; i++)
			if (!cell(0, 'double').matches('.au-active-cell'))
				await userEvent.keyboard('{ArrowRight}');
		expect(document.querySelector('.au-active-cell')).toBe(cell(0, 'double'));
		await userEvent.keyboard('{F2}');
		await expect.poll(said).toBe(t('table.editComputed'));
	});

	it('on a press on a task’s box, naming the pencil on touch', async () => {
		const { changes } = editing(TASKS, 'count.md', false);
		await expect
			.poll(() => document.querySelectorAll('.au-markdown input').length)
			.toBe(2);
		pressBox(0);
		await expect.poll(said).toBe(t('table.editOff'));
		pressBox(1, 'touch');
		await expect.poll(said).toBe(t('table.editOffTouch'));
		expect(changes).toEqual([]);
	});

	it('not in a table’s menu: that lists what can be done', async () => {
		const { viewer } = editing(CSV, undefined, false);
		await expect.poll(() => cell(0, 'price')).toBeTruthy();
		rightClick(cell(0, 'price'));
		await expect.poll(menu).toBeTruthy();
		expect(menu()!.textContent).not.toMatch(/\bEdit\b/);
		expect(menu()!.textContent).not.toContain(t('table.deleteItem'));
		await userEvent.keyboard('{Escape}');
		viewer.update({ editing: true });
		await expect.poll(() => document.querySelector('.au-editing')).toBeTruthy();
		rightClick(cell(0, 'price'));
		await expect
			.poll(() => menu()?.textContent)
			.toContain(t('table.deleteItem'));
	});

	it('nowhere on a page that can’t write', async () => {
		editing(TASKS, 'count.md', false, { writeText: undefined });
		await expect.poll(() => cell(0, 'Price')).toBeTruthy();
		cell(0, 'Price').click();
		document.querySelector<HTMLElement>('.au-table')!.focus();
		await userEvent.keyboard('{F2}');
		const box = document.querySelector<HTMLElement>('.au-markdown input')!;
		expect(box.style.pointerEvents).toBe('');
		expect(said()).toBeUndefined();
	});
});

describe('Edit turned off after a change', () => {
	it('keeps what was changed to take back, for when it is on again', async () => {
		const { host, viewer, changed } = await priceChanged();
		viewer.update({ editing: false });
		await expect.poll(() => document.querySelector('.au-editing')).toBeNull();
		await userEvent.keyboard('{Control>}z{/Control}');
		await new Promise((r) => setTimeout(r, 100));
		expect(host.text).toBe(changed);
		viewer.update({ editing: true });
		await expect.poll(() => document.querySelector('.au-editing')).toBeTruthy();
		await userEvent.keyboard('{Control>}z{/Control}');
		await expect.poll(() => host.text).toBe(CSV);
	});
});

describe('a long text', () => {
	const LONG = 'The parcel waited at the depot until a driver came. '
		.repeat(8)
		.trim();
	const LINES = 'First line\nsecond line';
	const doc = JSON.stringify([
		{ sku: 'A', note: LONG, size: 1 },
		{ sku: 'B', note: LINES, size: 2 },
		{ sku: 'C', note: 'Short.', size: 3 }
	]);
	const written = (note: string, row = 0) => {
		const rows = JSON.parse(doc) as { note: string }[];
		rows[row].note = note;
		return JSON.stringify(rows);
	};
	const arrowIn = (el: Element) =>
		el.querySelector<HTMLButtonElement>(
			'[data-cut] > .au-open-below, .au-open-below.au-shown'
		);
	const arrow = (row: number) => arrowIn(cell(row, 'note'));
	const text = (row: number) =>
		cell(row, 'note').querySelector<HTMLElement>('.au-text')!;
	const area = () =>
		document.querySelector<HTMLTextAreaElement>('td.open-cell textarea');
	const opened = () => document.querySelectorAll('td.open-cell').length;
	async function open(on: boolean) {
		const e = editing(doc, 'stock.json', on, {
			auiOptions: { note: { width: 260 } }
		});
		await expect.poll(() => arrow(0)).toBeTruthy();
		return e;
	}

	it('changes on a click in the row below, from where the click was; its arrow only opens it', async () => {
		const { host } = await open(true);
		await userEvent.click(arrow(0)!);
		await expect.poll(opened).toBe(1);
		await userEvent.click(arrow(0)!);
		await expect.poll(opened).toBe(0);

		await userEvent.click(text(0));
		await expect.poll(area).toBeTruthy();
		expect(document.activeElement).toBe(area());
		expect(area()!.value).toBe(LONG);
		// As wide as the row, and all of the text in it.
		const row = area()!.closest('td')!;
		expect(area()!.offsetWidth).toBeGreaterThan(row.clientWidth - 60);
		expect(area()!.scrollHeight).toBeLessThanOrEqual(area()!.clientHeight + 1);
		const { selectionStart: at, selectionEnd } = area()!;
		expect(selectionEnd).toBe(at);
		expect(at).toBeGreaterThan(0);
		await userEvent.keyboard('X{Enter}');
		await expect
			.poll(() => host.text)
			.toBe(written(`${LONG.slice(0, at)}X${LONG.slice(at)}`));
		// The row it opened for that closes again, and the table has the keyboard.
		await expect.poll(opened).toBe(0);
		expect(document.activeElement).toBe(document.querySelector('.au-table'));
	});

	it('is left as it was on Esc; Tab writes it and goes on to the next cell', async () => {
		const { host, changes } = await open(true);
		await userEvent.click(text(0));
		await expect.poll(area).toBeTruthy();
		await userEvent.keyboard('gone{Escape}');
		await expect.poll(opened).toBe(0);
		expect(changes).toEqual([]);
		await userEvent.click(text(0));
		await expect.poll(area).toBeTruthy();
		await userEvent.fill(area()!, 'New');
		await userEvent.keyboard('{Tab}');
		await expect.element(field('Size')).toHaveFocus();
		expect(host.text).toBe(written('New'));
	});

	it('changes on a click on it where it is open, and the row stays open', async () => {
		await open(true);
		await userEvent.click(arrow(0)!);
		await expect.poll(opened).toBe(1);
		await userEvent.click(document.querySelector('td.open-cell .au-text')!);
		await expect.poll(area).toBeTruthy();
		await userEvent.keyboard('{Escape}');
		await expect.poll(area).toBeNull();
		expect(opened()).toBe(1);
	});

	it('changes on F2 too', async () => {
		await open(true);
		await userEvent.click(text(0));
		await expect.poll(area).toBeTruthy();
		await userEvent.keyboard('{Escape}');
		await expect.poll(opened).toBe(0);
		await userEvent.keyboard('{F2}');
		await expect.poll(area).toBeTruthy();
	});

	it('keeps its line breaks, and Alt+Enter adds one', async () => {
		const { host, changes } = await open(true);
		await userEvent.click(cell(1, 'note').querySelector('span')!);
		await expect.poll(area).toBeTruthy();
		expect(area()!.value).toBe(LINES);
		await userEvent.keyboard('{Enter}');
		await expect.poll(area).toBeNull();
		expect(changes).toEqual([]);
		await userEvent.click(cell(1, 'note').querySelector('span')!);
		await expect.poll(area).toBeTruthy();
		area()!.setSelectionRange(LINES.length, LINES.length);
		await userEvent.keyboard('{Alt>}{Enter}{/Alt}third{Enter}');
		await expect.poll(() => host.text).toBe(written(`${LINES}\nthird`, 1));
	});

	it('is written back with the line ends it had, the empty line after it kept', async () => {
		const csv = 'sku,note\r\nA,"one\r\ntwo\r\n"\r\nB,x\r\n';
		const { host, changes } = editing(csv, 'stock.csv', true);
		await expect.poll(() => cell(0, 'note')).toBeTruthy();
		cell(0, 'note').click();
		await expect.poll(area).toBeTruthy();
		await userEvent.keyboard('{Enter}');
		await expect.poll(area).toBeNull();
		expect(changes).toEqual([]);
		cell(0, 'note').click();
		await expect.poll(area).toBeTruthy();
		area()!.setSelectionRange(3, 3);
		await userEvent.keyboard('!{Enter}');
		await expect.poll(() => host.text).toBe(csv.replace('one', 'one!'));
	});

	it('opens on a click or a tap; with Edit on, a tap changes it', async () => {
		const { viewer } = await open(false);
		await userEvent.click(text(0));
		await expect.poll(opened).toBe(1);
		await userEvent.click(text(0));
		await expect.poll(opened).toBe(0);
		/** Taps the text `at` ms into the page's time. */
		const tap = (at: number) => {
			const init = { bubbles: true, detail: 1, clientX: 9, clientY: 9 };
			const down = new PointerEvent('pointerdown', {
				...init,
				pointerType: 'touch'
			});
			Object.defineProperty(down, 'timeStamp', { value: at });
			text(0).dispatchEvent(down);
			for (const type of ['mousedown', 'mouseup', 'click'])
				text(0).dispatchEvent(new MouseEvent(type, init));
		};
		tap(1000);
		// The second of a double-tap leaves it open.
		tap(1200);
		await expect.poll(opened).toBe(1);
		await new Promise((r) => setTimeout(r, 100));
		expect(opened()).toBe(1);
		expect(area()).toBeNull();
		tap(3000);
		await expect.poll(opened).toBe(0);
		viewer.update({ editing: true });
		await expect.poll(() => document.querySelector('.au-editing')).toBeTruthy();
		tap(5000);
		await expect.poll(area).toBeTruthy();
	});

	it('is told from JSON in a string, which its arrow opens and a click changes', async () => {
		const raw = '{""from"": {""page"": ""search""}}';
		const { host } = editing(`sku,raw\nA,"${raw}"\nB,x\n`, 'stock.csv');
		await expect.poll(() => cell(0, 'raw')).toBeTruthy();
		const label = cell(0, 'raw').querySelector('.string-label')!;
		await userEvent.click(arrowIn(cell(0, 'raw'))!);
		await expect.poll(opened).toBe(1);
		await userEvent.click(arrowIn(cell(0, 'raw'))!);
		await expect.poll(opened).toBe(0);
		await userEvent.click(label);
		await expect
			.element(field('Raw'))
			.toHaveValue('{"from": {"page": "search"}}');
		await userEvent.fill(field('Raw'), 'none');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => host.text).toBe(`sku,raw\nA,"none"\nB,x\n`);
	});

	it('is told from a list, which the whole cell opens', async () => {
		const text = JSON.stringify([
			{ sku: 'A', tags: [{ n: 1 }] },
			{ sku: 'B', tags: [{ n: 2 }] }
		]);
		editing(text, 'stock.json', false);
		await expect.poll(() => cell(0, 'tags')).toBeTruthy();
		await userEvent.click(cell(0, 'tags').querySelector('.au-expand')!);
		await expect.poll(opened).toBe(1);
	});
});

describe('a number typed over a table', () => {
	it('moves no column: a digit alone opens a menu, a second one closes it', async () => {
		editing(CSV, undefined, false);
		await expect.poll(() => cell(0, 'price')).toBeTruthy();
		const headings = () =>
			[...document.querySelectorAll<HTMLElement>('.au-table thead th')].map(
				(h) => h.dataset.key
			);
		const menu = () => document.querySelector('[role=menu]');
		const before = headings();
		document.querySelector<HTMLElement>('.au-table')!.focus();
		await userEvent.keyboard('{ArrowDown}');
		await userEvent.keyboard('2.50{Enter}');
		await new Promise((r) => setTimeout(r, 200));
		expect(menu()).toBeNull();
		expect(headings()).toEqual(before);
		// The Enter ended that number. A digit alone, then Enter: the menu stays, nothing chosen until an arrow moves into it.
		await userEvent.keyboard('2');
		await expect.poll(menu).not.toBeNull();
		await expect.poll(() => document.activeElement).toBe(menu());
		await userEvent.keyboard('{Enter}');
		expect(menu()).not.toBeNull();
		expect(headings()).toEqual(before);
		await userEvent.keyboard('{ArrowDown}');
		expect(document.activeElement?.getAttribute('role')).toContain('menuitem');
		await userEvent.keyboard('{Escape}');
		await expect.poll(menu).toBeNull();
	});
});

describe('the keys while editing', () => {
	const active = () => {
		const td = document.querySelector<HTMLElement>('.au-table .au-active-cell');
		return td && `${td.closest('tr')?.dataset.row} ${td.dataset.key}`;
	};
	const table = () => document.querySelector('.au-table');

	it('Enter writes the value and moves down a row; Enter there opens its field', async () => {
		await priceChanged();
		await expect.poll(() => document.activeElement).toBe(table());
		expect(active()).toBe('1 price');
		await userEvent.keyboard('{Enter}');
		await expect.element(field('Price')).toHaveValue('20.00');
	});

	it('Esc goes back to the table, where the arrows move and F2 opens the cell they reach', async () => {
		editing(CSV);
		await expect.poll(() => cell(0, 'sku')).toBeTruthy();
		cell(0, 'sku').click();
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => document.activeElement).toBe(table());
		await userEvent.keyboard('{ArrowRight}{ArrowDown}');
		expect(active()).toBe('1 price');
		await userEvent.keyboard('{F2}');
		await expect.element(field('Price')).toHaveValue('20.00');
	});

	it('Tab writes the value and opens the next cell’s field, past yes or no, on into the next row', async () => {
		const PAID = 'sku,paid,note\nA-1,true,x\nB-2,false,y\n';
		const { host } = editing(PAID, 'paid.csv');
		await expect.poll(() => cell(0, 'sku')).toBeTruthy();
		cell(0, 'sku').click();
		await userEvent.fill(field('SKU'), 'A-9');
		await userEvent.keyboard('{Tab}');
		await expect.element(field('Note')).toHaveValue('x');
		expect(host.text).toBe(PAID.replace('A-1', 'A-9'));
		await userEvent.keyboard('{Tab}');
		await expect.element(field('SKU')).toHaveValue('B-2');
		await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
		await expect.element(field('Note')).toHaveValue('x');
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => document.activeElement).toBe(table());
		expect(active()).toBe('0 note');
	});
});

describe('a date, a number and a yes or no', () => {
	const ORDERS =
		'id,placed,total,paid\n1,2026-07-12T08:00:00Z,10.50,true\n2,2026-07-08T03:29:00Z,7.00,false\n';

	it('takes a day as the reader writes one and writes it in the file’s spelling, its time kept', async () => {
		const { host } = editing(ORDERS, 'orders.csv');
		await expect.poll(() => cell(0, 'placed')).toBeTruthy();
		cell(0, 'placed').click();
		await expect.element(field('Placed')).toHaveValue('7/12/2026');
		await expect
			.element(page.getByText(t('table.editAsWritten')))
			.toBeVisible();
		await userEvent.fill(field('Placed'), '7/20/2026');
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => host.text)
			.toBe(ORDERS.replace('2026-07-12T08', '2026-07-20T08'));
	});

	it('takes a day typed with dots day first, as a German file writes it, on an American page', async () => {
		const GERMAN = 'id;Datum\n1;05.01.2024\n2;06.02.2024\n3;17.03.2024\n';
		const { host } = editing(GERMAN, 'orders.csv');
		await expect.poll(() => cell(1, 'Datum')).toBeTruthy();
		cell(1, 'Datum').click();
		await expect.element(field('Datum')).toHaveValue('2/6/2024');
		await userEvent.fill(field('Datum'), '07.02.2024');
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => host.text)
			.toBe(GERMAN.replace('06.02.2024', '07.02.2024'));
	});

	it('writes what isn’t a day as typed, and F2 changes the cell as written in the file', async () => {
		const { host } = editing(ORDERS, 'orders.csv');
		await expect.poll(() => cell(1, 'placed')).toBeTruthy();
		cell(1, 'placed').click();
		await expect.element(field('Placed')).toHaveValue('7/8/2026');
		await userEvent.keyboard('{F2}');
		await expect.element(field('Placed')).toHaveValue('2026-07-08T03:29:00Z');
		await userEvent.fill(field('Placed'), '2026-07-08T04:00:00Z');
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => host.text)
			.toBe(ORDERS.replace('T03:29:00Z', 'T04:00:00Z'));
	});

	it('keeps the digits a column of numbers writes', async () => {
		const { host } = editing(ORDERS, 'orders.csv');
		await expect.poll(() => cell(1, 'total')).toBeTruthy();
		cell(1, 'total').click();
		await expect.element(field('Total')).toHaveValue('7.00');
		await userEvent.fill(field('Total'), '8.2');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => host.text).toBe(ORDERS.replace('7.00', '8.20'));
	});

	it('turns a yes into a no on a click, written in the file’s spelling', async () => {
		const { host } = editing(ORDERS, 'orders.csv');
		await expect.poll(() => cell(0, 'paid')).toBeTruthy();
		cell(0, 'paid').click();
		await expect
			.poll(() => host.text)
			.toBe(ORDERS.replace('10.50,true', '10.50,false'));
		await expect.element(field('Paid')).not.toBeInTheDocument();
	});
});

describe('changing a table’s rows and columns', () => {
	const menuItem = (name: string) =>
		page.getByRole('menuitemradio', { name, exact: true });
	const asked = (name: string) => page.getByRole('textbox', { name });

	it('adds an item from under the table, by its first column’s value', async () => {
		const { host } = editing(CSV);
		await page.getByRole('button', { name: t('table.addItem') }).click();
		const value = asked(t('table.newItemValue', { column: 'SKU' }));
		await userEvent.fill(value, 'D-4');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => host.text).toBe(`${CSV}D-4,,\n`);
		await expect.poll(() => cell(3, 'sku')?.textContent?.trim()).toBe('D-4');
	});

	describe('an item added', () => {
		const add = async (first: string) => {
			await page.getByRole('button', { name: t('table.addItem') }).click();
			await userEvent.keyboard(`${first}{Enter}`);
		};
		const inRow = (sku: string) =>
			[...document.querySelectorAll('.au-row')].find((r) =>
				r.textContent?.includes(sku)
			);
		const inField = () => document.activeElement as HTMLInputElement;

		it.each([undefined, 40])(
			'is gone on with in its next cell (a host that answers in %s ms)',
			async (late) => {
				const { host } = editing(CSV, 'stock.csv', true, {}, late);
				await add('D-4');
				await expect
					.poll(() => inRow('D-4')?.contains(document.activeElement))
					.toBe(true);
				await expect.poll(() => inField().tagName).toBe('TEXTAREA');
				await userEvent.keyboard('7{Enter}');
				await expect.poll(() => host.text).toMatch(/D-4,7(\.00)?,/);
			}
		);

		it('shows where it is sorted to, on its page', async () => {
			const rows = Array.from({ length: 60 }, (_, i) => `S-${i + 10},1,\n`);
			editing(`sku,price,note\n${rows.join('')}`, 'stock.csv', true, {
				auiOptions: { $: { pageSize: 25 } }
			});
			await add('Z-9');
			await expect.poll(() => !!inRow('Z-9')).toBe(true);
		});

		it('shows under a filter that leaves it out, until the filter changes', async () => {
			const { viewer } = editing(CSV, 'stock.csv', true, {
				auiOptions: { sku: { filter: ['A-1'] } }
			});
			await expect
				.poll(() => document.querySelectorAll('.au-row').length)
				.toBe(1);
			await add('D-4');
			await expect.poll(() => !!inRow('D-4')).toBe(true);
			expect(inRow('B-2')).toBeUndefined();
			await userEvent.keyboard('{Escape}');
			viewer.update({ auiOptions: { sku: { filter: ['B-2'] } } });
			await expect.poll(() => !!inRow('B-2')).toBe(true);
			expect(inRow('D-4')).toBeUndefined();
		});
	});

	it('has what changes the file at the top of its menu', async () => {
		editing(CSV);
		await expect.poll(() => cell(1, 'sku')).toBeTruthy();
		rightClick(cell(1, 'sku'));
		await expect.element(menuItem(t('table.deleteItem'))).toBeVisible();
		const names = [
			...document.querySelectorAll(
				'[role=menu] [role=menuitemradio]:not([aria-label])'
			)
		].map((b) => b.textContent?.trim());
		expect(names.filter(Boolean).slice(0, 4)).toEqual([
			t('table.deleteItem'),
			t('table.addColumnAfter'),
			t('table.renameColumn'),
			t('table.deleteColumn')
		]);
	});

	it('deletes an item from its row’s menu, and Ctrl+Z brings it back', async () => {
		const { host } = editing(CSV);
		await expect.poll(() => cell(1, 'sku')).toBeTruthy();
		rightClick(cell(1, 'sku'));
		await menuItem(t('table.deleteItem')).click();
		await expect.poll(() => host.text).toBe(CSV.replace('B-2,20.00,\n', ''));
		await userEvent.keyboard('{Control>}z{/Control}');
		await expect.poll(() => host.text).toBe(CSV);
	});

	it('adds, renames and deletes a column from its heading’s menu', async () => {
		const { host } = editing(CSV);
		await expect.poll(() => cell(0, 'price')).toBeTruthy();
		rightClick(heading('Price'));
		await menuItem(t('table.addColumnAfter')).click();
		await userEvent.fill(asked(t('formula.nameLabel')), 'stock');
		await userEvent.keyboard('{Enter}');
		const withStock =
			'sku,price,stock,note\nA-1,10.50,,"big, red"\nB-2,20.00,,\nC-3,30.00,,x\n';
		await expect.poll(() => host.text).toBe(withStock);

		await expect.poll(() => heading('Stock')).toBeTruthy();
		rightClick(heading('Stock'));
		await menuItem(t('table.renameColumn')).click();
		await userEvent.fill(asked(t('formula.nameLabel')), 'on hand');
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => host.text)
			.toBe(withStock.replace('stock', 'on hand'));

		await expect.poll(() => heading('on hand')).toBeTruthy();
		rightClick(heading('on hand'));
		await menuItem(t('table.deleteColumn')).click();
		await expect.poll(() => host.text).toBe(CSV);
	});

	it('tells the host of a column renamed, and of the rename taken back, to follow in the aui file', async () => {
		const renames: string[] = [];
		const { host } = editing(CSV, 'stock.csv', true, {
			renamed: (r) =>
				renames.push(
					`${r.kind === 'column' ? JSON.stringify(r.table) : r.kind} ${r.from} → ${r.to}`
				)
		});
		await expect.poll(() => cell(0, 'price')).toBeTruthy();
		rightClick(heading('Price'));
		await menuItem(t('table.renameColumn')).click();
		await userEvent.fill(asked(t('formula.nameLabel')), 'unit');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => host.text).toBe(CSV.replace('price', 'unit'));
		expect(renames).toEqual(['[] price → unit']);
		await expect.poll(() => heading('Unit')).toBeTruthy();
		await userEvent.keyboard('{Control>}z{/Control}');
		await expect.poll(() => host.text).toBe(CSV);
		expect(renames).toEqual(['[] price → unit', '[] unit → price']);
	});

	it('names a markdown file’s block of data, the options following the rename and its undo', async () => {
		const md = '# Sales\n\n```csv #sales\nmonth,total\nJan,10\n```\n';
		const renames: string[] = [];
		const { host } = editing(md, 'report.md', true, {
			renamed: (r) => renames.push(`${r.kind} ${r.from} → ${r.to}`)
		});
		const field = page.getByRole('textbox', {
			name: t('common.name')
		});
		await expect.element(field).toHaveValue('sales');
		// Only what a name may hold is taken: the space goes.
		await userEvent.fill(field, 'by month');
		await expect.element(field).toHaveValue('bymonth');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => host.text).toBe(md.replace('#sales', '#bymonth'));
		expect(renames).toEqual(['block sales → bymonth']);
		await expect.element(field).toHaveValue('bymonth');

		await userEvent.click(document.body);
		await userEvent.keyboard('{Control>}z{/Control}');
		await expect.poll(() => host.text).toBe(md);
		expect(renames).toEqual(['block sales → bymonth', 'block bymonth → sales']);
		await expect.element(field).toHaveValue('sales');
	});

	it('offers none of it while editing is off', async () => {
		editing(CSV, 'stock.csv', false);
		await expect.poll(() => cell(0, 'sku')).toBeTruthy();
		await expect
			.element(page.getByRole('button', { name: t('table.addItem') }))
			.not.toBeInTheDocument();
		rightClick(cell(0, 'sku'));
		await expect
			.element(menuItem(t('table.deleteItem')))
			.not.toBeInTheDocument();
	});
});

describe('editing a markdown file’s text', () => {
	const MD =
		'# Stock\n\nWhat is **left** in zone A.\n\n| Sku | Price |\n| --- | --- |\n| A-1 | 10 |\n\n- one\n- two\n';
	const proseField = () =>
		page.getByRole('textbox', { name: t('value.markdownEditField') });
	/** Finds the open field's editor (live-markdown.ts). */
	const view = () => {
		const el = document.querySelector<HTMLElement>(
			'.au-prose-field .cm-editor'
		);
		return el ? EditorView.findFromDOM(el) : null;
	};
	const fieldText = () => view()?.state.doc.toString();
	/** Replaces what the open field holds, as typing over all of it would. */
	const fillField = async (text: string) => {
		await expect.poll(view).toBeTruthy();
		const v = view()!;
		v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: text } });
	};
	const part = (text: string) =>
		[...document.querySelectorAll<HTMLElement>('.au-prose-editable')].find(
			(el) => el.textContent?.includes(text)
		);

	/** Opens an empty file and presses Add a block, whose blocks are listed before anything is typed. */
	const listsBlocks = async () => {
		const shown = editing('', 'notes.md');
		await page
			.getByRole('button', { name: t('value.markdownInsertBlock') })
			.click();
		await expect.poll(fieldText).toBe('/');
		await expect
			.poll(
				() => document.querySelectorAll('.cm-tooltip-autocomplete li').length
			)
			.toBeGreaterThan(0);
		return shown;
	};

	describe('adding text', () => {
		const adds = () =>
			page.getByRole('button', { name: t('value.markdownInsert') }).all();

		it('puts a new element down before the first, after an element or a table, a blank line apart', async () => {
			const { host, viewer } = editing(MD, 'stock.md');
			// Before the heading, and after it, the paragraph, the table and the list.
			await expect.poll(() => adds().length).toBe(5);
			await adds()[0].click();
			await fillField('Counted on Monday.');
			await userEvent.keyboard('{Control>}{Enter}{/Control}');
			await expect.poll(() => host.text).toBe(`Counted on Monday.\n\n${MD}`);
			host.text = MD;
			viewer.update({ text: MD });
			await expect.poll(() => adds().length).toBe(5);
			await adds()[1].click();
			await fillField('In zone B: *nothing*.');
			await userEvent.keyboard('{Control>}{Enter}{/Control}');
			await expect
				.poll(() => host.text)
				.toBe(MD.replace('\n\nWhat', '\n\nIn zone B: *nothing*.\n\nWhat'));

			// The new paragraph has a place after it too: the list's is now the last.
			await expect.poll(() => adds().length).toBe(6);
			await adds()[5].click();
			await fillField('Counted.');
			await userEvent.keyboard('{Control>}{Enter}{/Control}');
			await expect
				.poll(() => host.text.endsWith('- two\n\nCounted.\n'))
				.toBe(true);
		});

		it('opens a table written there at its first cell, to type on into', async () => {
			const { host } = editing('# Stock\n', 'stock.md');
			// Before the heading, and after it.
			await expect.poll(() => adds().length).toBe(2);
			await adds()[1].click();
			// Two empty rows, as `/table 2x2` writes: no column is filled yet, and none hides for it.
			await fillField('| Sku | Qty |\n| --- | --- |\n|  |  |\n|  |  |');
			await userEvent.keyboard('{Control>}{Enter}{/Control}');
			const cell = page.getByRole('textbox', {
				name: t('table.editCell', { column: 'Sku' })
			});
			await expect.element(cell).toHaveFocus();
			await userEvent.keyboard('A-1{Enter}');
			await expect
				.poll(() => host.text)
				.toBe('# Stock\n\n| Sku | Qty |\n| --- | --- |\n| A-1 |  |\n|  |  |\n');
		});

		it('keeps what was typed in a new field while the file changes elsewhere, writing nothing meanwhile', async () => {
			const { host, viewer, changes } = editing(MD, 'stock.md');
			await expect.poll(() => adds().length).toBe(5);
			await adds()[1].click();
			await fillField('Half typed');
			// An agent writes the file: the page renders anew around the field.
			host.text = MD.replace('- two', '- two\n- three');
			viewer.update({ text: host.text });
			await expect.poll(fieldText).toBe('Half typed');
			expect(changes).toEqual([]);
			await userEvent.keyboard('{Control>}{Enter}{/Control}');
			await expect
				.poll(() => host.text)
				.toBe(
					MD.replace('- two', '- two\n- three').replace(
						'\n\nWhat',
						'\n\nHalf typed\n\nWhat'
					)
				);
		});

		it('writes nothing for a field left empty, and starts an empty file', async () => {
			const { host, changes } = editing('', 'notes.md');
			const add = page.getByRole('button', { name: t('value.markdownInsert') });
			await add.click();
			await expect.poll(view).toBeTruthy();
			await userEvent.keyboard('{Escape}');
			await expect.poll(view).toBeNull();
			expect(changes).toEqual([]);

			await add.click();
			await fillField('# Notes');
			await userEvent.keyboard('{Control>}{Enter}{/Control}');
			await expect.poll(() => host.text).toBe('# Notes\n');
		});

		it('lists the blocks at once from Add a block in an empty file', async () => {
			const { host } = await listsBlocks();
			await userEvent.keyboard('tab');
			await expect
				.poll(() =>
					[...document.querySelectorAll('.cm-tooltip-autocomplete li')].map(
						(li) => li.querySelector('.cm-completionLabel')?.textContent
					)
				)
				.toEqual([t('common.table')]);
			// After CodeMirror's 75 ms in which Enter doesn't pick yet.
			await new Promise((r) => setTimeout(r, 150));
			await userEvent.keyboard('{Enter}');
			await userEvent.keyboard('{Control>}{Enter}{/Control}');
			await expect
				.poll(() => host.text.split('\n')[0])
				.toBe('| Column 1 | Column 2 |');
		});
	});

	it('opens a paragraph as its markdown where it was clicked, and writes it on leaving the field', async () => {
		const { changes, host } = editing(MD, 'stock.md');
		await expect.poll(() => part('zone A')).toBeTruthy();
		part('zone A')!.click();
		await expect.poll(fieldText).toBe('What is **left** in zone A.');
		await fillField('What is *still* left in zone A.');
		(proseField().element() as HTMLElement).blur();
		await expect
			.poll(() => host.text)
			.toBe(MD.replace('**left**', '*still* left'));
		expect(changes).toHaveLength(1);
		expect(changes[0].was).toBe('What is **left** in zone A.');
		await expect
			.poll(() => document.querySelector('.au-markdown em')?.textContent)
			.toBe('still');
		await expect.element(proseField()).not.toBeInTheDocument();
	});

	it('turns a heading into another level, and a list into more items, on Ctrl+Enter', async () => {
		const { host } = editing(MD, 'stock.md');
		await expect.poll(() => part('Stock')).toBeTruthy();
		part('Stock')!.click();
		await expect.poll(fieldText).toBe('# Stock');
		await fillField('## Stock');
		await userEvent.keyboard('{Control>}{Enter}{/Control}');
		await expect.poll(() => host.text).toBe(MD.replace('# Stock', '## Stock'));
		await expect
			.poll(() => document.querySelector('.au-markdown h2'))
			.toBeTruthy();
		await expect.poll(() => part('two')).toBeTruthy();
		// A list opens whole, the cursor in the item clicked.
		const two = [...part('two')!.querySelectorAll('li')].find(
			(li) => li.textContent === 'two'
		)!;
		await userEvent.click(two);
		await expect.poll(fieldText).toBe('- one\n- two');
		expect(view()?.state.selection.main.head).toBeGreaterThanOrEqual(
			'- one\n- '.length
		);
		await fillField('- one\n- two\n- three');
		await userEvent.keyboard('{Control>}{Enter}{/Control}');
		await expect
			.poll(() => host.text)
			.toBe(
				MD.replace('# Stock', '## Stock').replace('- two', '- two\n- three')
			);
		// The table between them is still a table.
		expect(cell(0, 'Price')).toBeTruthy();
	});

	it('opens the last item of a list with Windows line ends, and changes the first as written', async () => {
		const LIST = '# G\r\n\r\n- [ ] Milk\r\n- [ ] Bread\r\n- [ ] Ham\r\n';
		const { host } = editing(LIST, 'groceries.md');
		await expect.poll(() => part('Ham')).toBeTruthy();
		const ham = [...part('Ham')!.querySelectorAll('li')].at(-1)!;
		await userEvent.click(ham);
		await expect.poll(fieldText).toBe('- [ ] Milk\n- [ ] Bread\n- [ ] Ham');
		const v = view()!;
		expect(v.state.doc.lineAt(v.state.selection.main.head).text).toBe(
			'- [ ] Ham'
		);
		await userEvent.keyboard('{Control>}{Home}{/Control}{End} 2');
		await userEvent.keyboard('{Control>}{Enter}{/Control}');
		await expect.poll(() => host.text).toBe(LIST.replace('Milk', 'Milk 2'));
	});

	it('draws the markdown as it reads, its marks shown only on the line the cursor is on', async () => {
		const { host } = editing(
			'- **one** and [a link](https://example.com)\n- two\n',
			'list.md'
		);
		await expect.poll(() => part('two')).toBeTruthy();
		part('two')!.click();
		await expect.poll(view).toBeTruthy();
		const line = (n: number) =>
			document.querySelectorAll('.au-prose-field .cm-line')[n]?.textContent;
		// Typed for real: the cursor goes to the end, on the second line.
		view()!.focus();
		await userEvent.keyboard('{Control>}{End}{/Control} and three');
		await expect.poll(() => line(0)).toBe('one and a link');
		expect(
			document.querySelector('.au-prose-field .cm-lp-strong')?.textContent
		).toBe('one');
		expect(line(1)).toBe('two and three');
		await userEvent.keyboard('{Control>}{Home}{/Control}');
		await expect
			.poll(() => line(0))
			.toBe('- **one** and [a link](https://example.com)');
		await userEvent.keyboard('{Control>}{Enter}{/Control}');
		await expect
			.poll(() => host.text)
			.toBe('- **one** and [a link](https://example.com)\n- two and three\n');
	});

	it('draws a task’s box in the field, which ticks on a click as typing the x would', async () => {
		const { host } = editing('- [ ] zone A\n- [x] zone B\n', 'count.md');
		await expect.poll(() => part('zone B')).toBeTruthy();
		const zoneB = [...part('zone B')!.querySelectorAll('li')].find((li) =>
			li.textContent?.includes('zone B')
		)!;
		await userEvent.click(zoneB);
		await expect.poll(view).toBeTruthy();
		const boxes = () =>
			document.querySelectorAll<HTMLInputElement>(
				'.au-prose-field input[type="checkbox"]'
			);
		await expect.poll(() => boxes().length).toBe(2);
		expect([...boxes()].map((b) => b.checked)).toEqual([false, true]);
		await userEvent.click(boxes()[0]);
		await expect.poll(fieldText).toBe('- [x] zone A\n- [x] zone B');
		// The keyboard stayed in the field: Ctrl+Enter writes it.
		await userEvent.keyboard('{Control>}{Enter}{/Control}');
		await expect.poll(() => host.text).toBe('- [x] zone A\n- [x] zone B\n');
	});

	describe('Esc', () => {
		it('writes a list and closes it; Ctrl+Z takes it back', async () => {
			const { host, changes } = editing(MD, 'stock.md');
			await expect.poll(() => part('two')).toBeTruthy();
			part('two')!.click();
			await expect.poll(() => view()?.hasFocus).toBe(true);
			// At once after typing: the list of suggestions, not shown, doesn't take it.
			await userEvent.keyboard('{Control>}{End}{/Control}{Enter}three{Escape}');
			await expect
				.poll(() => host.text)
				.toBe(MD.replace('- two', '- two\n- three'));
			await expect.element(proseField()).not.toBeInTheDocument();
			expect(changes).toHaveLength(1);
			await userEvent.keyboard('{Control>}z{/Control}');
			await expect.poll(() => host.text).toBe(MD);
		});

		it('writes nothing for a text left as it was, the keyboard back on it', async () => {
			const { changes } = editing(MD, 'stock.md');
			await expect.poll(() => part('zone A')).toBeTruthy();
			part('zone A')!.click();
			await expect.poll(() => view()?.hasFocus).toBe(true);
			await userEvent.keyboard('{Escape}');
			await expect.element(proseField()).not.toBeInTheDocument();
			expect(document.activeElement).toBe(part('zone A'));
			expect(changes).toEqual([]);
		});

		it('writes a new paragraph, and none for the slash that listed the blocks', async () => {
			const { host, changes } = await listsBlocks();
			await userEvent.keyboard('{Escape}');
			await expect
				.poll(() => document.querySelector('.cm-tooltip-autocomplete'))
				.toBeNull();
			await userEvent.keyboard('{Escape}');
			await expect.poll(view).toBeNull();
			expect(changes).toEqual([]);
			await page
				.getByRole('button', { name: t('value.markdownInsert') })
				.click();
			await expect.poll(() => view()?.hasFocus).toBe(true);
			await userEvent.keyboard('Hello{Escape}');
			await expect.poll(() => host.text).toBe('Hello\n');
		});

		it('writes the front matter', async () => {
			const { host } = editing('---\ntitle: Stock\n---\n# Stock\n', 'a.md');
			await expect.poll(() => document.querySelector('.front')).toBeTruthy();
			document.querySelector<HTMLElement>('.front')!.click();
			await expect.poll(() => view()?.hasFocus).toBe(true);
			await userEvent.keyboard('{Control>}{End}{/Control}s{Escape}');
			await expect
				.poll(() => host.text)
				.toBe('---\ntitle: Stocks\n---\n# Stock\n');
		});

		it('says why a text is refused, and once more closes it, offering what was typed to copy', async () => {
			const { host } = editing(MD, 'stock.md');
			await expect.poll(() => part('zone A')).toBeTruthy();
			part('zone A')!.click();
			await fillField('<!-- open');
			view()!.focus();
			await userEvent.keyboard('{Escape}');
			await expect
				.element(page.getByText(t('value.markdownEditBroke')))
				.toBeVisible();
			await userEvent.keyboard('{Escape}');
			await expect.element(proseField()).not.toBeInTheDocument();
			await expect
				.element(page.getByText(t('value.markdownEditDropped')))
				.toBeVisible();
			await expect
				.element(page.getByRole('button', { name: t('table.editLostCopy') }))
				.toBeVisible();
			expect(host.text).toBe(MD);
		});
	});

	it('keeps the field open, saying why, on a comment that would swallow the table', async () => {
		const { changes } = editing(MD, 'stock.md');
		await expect.poll(() => part('zone A')).toBeTruthy();
		part('zone A')!.click();
		await fillField('<!-- open');
		await userEvent.keyboard('{Control>}{Enter}{/Control}');
		await expect
			.element(page.getByText(t('value.markdownEditBroke')))
			.toBeVisible();
		await expect.element(proseField()).toBeVisible();
		expect(changes).toEqual([]);
	});

	it('keeps what was typed when the file changes elsewhere, and closes, giving it to copy, when that changes the part itself', async () => {
		const { host, theirs: outside } = editing(MD, 'stock.md');
		await expect.poll(() => part('zone A')).toBeTruthy();
		part('zone A')!.click();
		await fillField('Half typed');

		// Another part changed: the field opens again with the text, nothing to say.
		outside(MD.replace('# Stock', '# Stock today'));
		await expect.poll(() => part('Stock today')).toBeTruthy();
		await expect.poll(fieldText).toBe('Half typed');
		expect(document.querySelector('.au-toast')).toBeNull();

		// The part itself changed: nobody can say what an edit of it would mean now.
		const theirs = MD.replace('# Stock', '# Stock today').replace(
			'in zone A',
			'in zone B'
		);
		outside(theirs);
		await expect
			.element(page.getByText(t('table.editLostTyped')))
			.toBeVisible();
		await expect.element(proseField()).not.toBeInTheDocument();
		expect(part('zone B')?.hidden).toBe(false);
		expect(host.text).toBe(theirs);
	});

	// As in VS Code, and in a long markdown text anywhere: it is timed in a worker before it shows.
	describe('typing on where the page shows each change a moment later', () => {
		const LATE = 250;
		const TEXT = `# Stock\n\nWhat is left.\n\n| A | B | C |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n\nCounted on Monday.\n`;
		const lost = () => document.querySelector('.au-toast')?.textContent;
		const opened = async () => {
			const shown = editing(TEXT, 'stock.md', true, {}, LATE);
			await expect.poll(() => cell(0, 'A')).toBeTruthy();
			return shown;
		};

		/** Opens the paragraph and types a word at its end. */
		const typeInParagraph = async () => {
			part('What is left')!.click();
			await expect.poll(() => view()?.hasFocus).toBe(true);
			await userEvent.keyboard('{Control>}{End}{/Control} Little');
		};

		it('goes from cell to cell with Tab, each value written', async () => {
			stopClock();
			const { host } = await opened();
			cell(0, 'A').click();
			for (const word of ['one', 'two', 'three', 'four', 'five', 'six']) {
				await pollClock(() => document.activeElement?.tagName).toBe('TEXTAREA');
				await userEvent.keyboard(word);
				await userEvent.keyboard('{Tab}');
			}
			await pollClock(() => host.text).toContain(
				'| one | two | three |\n| four | five | six |\n'
			);
			expect(lost()).toBeUndefined();
		});

		it('goes on in the cell clicked in the same row, however long after the page shows the last', async () => {
			const { host } = await opened();
			cell(0, 'A').click();
			await userEvent.keyboard('one');
			await userEvent.click(cell(0, 'C'));
			await userEvent.keyboard('th');
			await new Promise((r) => setTimeout(r, 2 * LATE));
			await userEvent.keyboard('ree{Enter}');
			await expect.poll(() => host.text).toContain('| one |  | three |');
			expect(lost()).toBeUndefined();
		});

		it('goes on in the paragraph clicked from a cell, before anything is typed in it', async () => {
			stopClock();
			const { host } = await opened();
			cell(0, 'A').click();
			await userEvent.keyboard('one');
			await userEvent.click(part('What is left')!);
			await pollClock(view).toBeTruthy();
			await pass(2 * LATE);
			// An e typed into nothing would turn Edit off.
			await userEvent.keyboard('{Control>}{End}{/Control} e');
			await userEvent.keyboard('{Control>}{Enter}{/Control}');
			await pollClock(() => host.text).toBe(
				TEXT.replace('What is left.', 'What is left. e').replace(
					'|  |  |  |',
					'| one |  |  |'
				)
			);
		});

		it('goes on in the cell clicked from a paragraph, the keyboard not taken back', async () => {
			const { host } = await opened();
			await typeInParagraph();
			await userEvent.click(cell(1, 'C'));
			await userEvent.keyboard('fi');
			await new Promise((r) => setTimeout(r, 2 * LATE));
			await userEvent.keyboard('ve{Enter}');
			await expect
				.poll(() => host.text)
				.toBe(
					TEXT.replace('What is left.', 'What is left. Little').replace(
						'|  |  |  |\n\n',
						'|  |  | five |\n\n'
					)
				);
			expect(lost()).toBeUndefined();
		});

		it('goes on in a new field opened with + from a paragraph', async () => {
			stopClock();
			const { host } = await opened();
			await typeInParagraph();
			(document.activeElement as HTMLElement).blur();
			document
				.querySelectorAll<HTMLElement>('.au-prose-insert button')[2]
				.click();
			await pollClock(fieldText).toBe('');
			await pass(2 * LATE);
			await userEvent.keyboard('New.');
			await userEvent.keyboard('{Control>}{Enter}{/Control}');
			await pollClock(() => host.text).toBe(
				TEXT.replace('What is left.', 'What is left. Little\n\nNew.')
			);
		});
	});

	describe('what is typed in one field, when another takes over', () => {
		const LIST =
			'# Stock\n\n- [ ] Milk\n- [ ] Bread\n\n| Sku | Price |\n| --- | --- |\n| A-1 | 10 |\n\n- [ ] Call mum\n\nBread, again.\n';
		const typed = LIST.replace('- [ ] Bread', '- [ ] Bread XYZ');
		/** Opens the first list and types at its end; `leave` is a tap elsewhere: the blur and the click in one task. */
		const typing = async (md = LIST) => {
			const shown = editing(md, 'groceries.md');
			await expect.poll(() => part('Milk')).toBeTruthy();
			part('Milk')!.click();
			await expect.poll(view).toBeTruthy();
			view()!.focus();
			await userEvent.keyboard('{Control>}{End}{/Control} XYZ');
			const field = document.activeElement as HTMLElement;
			const leave = (el: () => HTMLElement) => {
				field.blur();
				el().click();
			};
			return { ...shown, leave };
		};

		it('is written, and the paragraph, heading or list tapped opens, in another block too', async () => {
			const { host, leave } = await typing();
			leave(() => part('Stock')!);
			await expect.poll(() => host.text).toBe(typed);
			await expect.poll(fieldText).toBe('# Stock');
			await userEvent.keyboard('{Control>}{End}{/Control} left');
			leaveOpen(() => part('Call mum')!);
			await expect
				.poll(() => host.text)
				.toBe(typed.replace('Stock', 'Stock left'));
			await expect.poll(fieldText).toBe('- [ ] Call mum');
			expect(view()!.hasFocus).toBe(true);
			expect(document.querySelectorAll('.au-prose-field')).toHaveLength(1);
			// Nothing was typed in it: it closes, and what is tapped opens.
			leaveOpen(() => part('again')!);
			await expect.poll(fieldText).toBe('Bread, again.');
			expect(document.querySelectorAll('.au-prose-field')).toHaveLength(1);

			function leaveOpen(el: () => HTMLElement) {
				(document.activeElement as HTMLElement).blur();
				el().click();
			}
		});

		it('is written as a + is clicked, the new field under what was typed', async () => {
			const { host, leave } = await typing();
			// Two paragraphs of it: the gap is under both.
			await userEvent.keyboard('{Enter}{Enter}{Enter}More.');
			const gaps = () =>
				document.querySelectorAll<HTMLElement>('.au-prose-insert button');
			// Before the heading, after it, and after the list.
			leave(() => gaps()[2]);
			await expect.poll(() => host.text).toContain('XYZ');
			await expect.poll(fieldText).toBe('');
			await userEvent.keyboard('New.{Control>}{Enter}{/Control}');
			await expect
				.poll(() => host.text)
				.toMatch(/XYZ[^|]*More\.\n\nNew\.\n\n\|/);
		});

		it('is written as a box is ticked', async () => {
			const { host, leave } = await typing();
			leave(() =>
				part('Call mum')!.querySelector<HTMLInputElement>(
					'input[type="checkbox"]'
				)!
			);
			await expect
				.poll(() => host.text)
				.toBe(typed.replace('[ ] Call', '[x] Call'));
			await expect.poll(view).toBeNull();
		});

		it('is written as a cell is clicked, whose field opens', async () => {
			const { host, leave } = await typing();
			leave(() => cell(0, 'Price'));
			await expect.poll(() => host.text).toBe(typed);
			await expect.poll(() => document.activeElement?.tagName).toBe('TEXTAREA');
			await userEvent.keyboard('12{Enter}');
			await expect
				.poll(() => host.text)
				.toBe(typed.replace('| 10 |', '| 12 |'));
		});

		it('is written before the editing ends, and stays open where the file refuses it', async () => {
			const { host, viewer } = await typing();
			expect(await viewer.finishEdit()).toBe(true);
			expect(host.text).toBe(typed);
			await expect.poll(view).toBeNull();

			part('Stock')!.click();
			await fillField('<!-- open');
			expect(await viewer.finishEdit()).toBe(false);
			expect(host.text).toBe(typed);
			expect(fieldText()).toBe('<!-- open');
		});

		it('is offered to copy where the host ends the editing without asking', async () => {
			const { host, viewer } = await typing();
			viewer.update({ editing: false });
			await expect
				.element(page.getByText(t('table.editLostTyped')).last())
				.toBeVisible();
			expect(host.text).toBe(LIST);
		});

		it('stays, its field open with the keyboard in it, where the file refuses it', async () => {
			const { host, leave } = await typing();
			await fillField('<!-- open');
			leave(() => part('Stock')!);
			await expect
				.element(page.getByText(t('value.markdownEditBroke')))
				.toBeVisible();
			expect(host.text).toBe(LIST);
			expect(fieldText()).toBe('<!-- open');
			await expect.poll(() => view()?.hasFocus).toBe(true);
		});

		it('is written by a mouse’s click, which still opens what it was on', async () => {
			const { host } = await typing();
			await userEvent.click(part('again')!);
			await expect.poll(() => host.text).toBe(typed);
			await expect.poll(fieldText).toBe('Bread, again.');
		});
	});

	it('leaves the keyboard where it went, on leaving a field nothing was typed in', async () => {
		editing(MD, 'stock.md');
		const search = document.createElement('input');
		document.body.append(search);
		onTestFinished(() => search.remove());
		await expect.poll(() => part('zone A')).toBeTruthy();
		part('zone A')!.click();
		await expect.poll(() => view()?.hasFocus).toBe(true);
		search.focus();
		await expect.element(proseField()).not.toBeInTheDocument();
		expect(document.activeElement).toBe(search);
	});

	it('opens the front matter as its YAML on a click, and writes it', async () => {
		const FRONT = '---\ntitle: Stock\nstatus: open\n---\n# Stock\n';
		const { host } = editing(FRONT, 'stock.md');
		const box = () => document.querySelector<HTMLElement>('.front');
		await expect.poll(() => box()).toBeTruthy();
		// On a field's value too: the front matter opens whole.
		box()!.querySelector<HTMLElement>('.au-value')!.click();
		await expect.poll(fieldText).toBe('title: Stock\nstatus: open');
		await fillField('title: Stock\nstatus: [done');
		await userEvent.keyboard('{Control>}{Enter}{/Control}');
		await expect
			.element(page.getByText(t('value.frontMatterEditBroke')))
			.toBeVisible();
		await fillField('title: Stock\nstatus: done');
		await userEvent.keyboard('{Control>}{Enter}{/Control}');
		await expect
			.poll(() => host.text)
			.toBe(FRONT.replace('status: open', 'status: done'));
		await expect.poll(() => box()?.textContent).toContain('done');
	});

	it('shows front matter that isn’t YAML as its text with what breaks it, and mends it there', async () => {
		const FRONT = '---\nstatus: decided: vendored\n---\n# Stock\n';
		const { host } = editing(FRONT, 'stock.md');
		const box = () => document.querySelector<HTMLElement>('.front');
		await expect
			.poll(() => box()?.querySelector('.error-note')?.textContent)
			.toContain('at line 2, column 9');
		expect(box()!.textContent).toContain('status: decided: vendored');
		expect(
			[...document.querySelectorAll('h1, h2')].map((h) => h.textContent.trim())
		).toEqual(['Stock']);
		box()!.click();
		await expect.poll(fieldText).toBe('status: decided: vendored');
		await fillField('status: vendored');
		await userEvent.keyboard('{Control>}{Enter}{/Control}');
		await expect
			.poll(() => host.text)
			.toBe(FRONT.replace('decided: vendored', 'vendored'));
		await expect
			.poll(() => document.querySelector('.front .error-note'))
			.toBeNull();
	});

	it('takes the change back on Ctrl+Z', async () => {
		const { host } = editing(MD, 'stock.md');
		await expect.poll(() => part('zone A')).toBeTruthy();
		part('zone A')!.click();
		await fillField('Nothing left.');
		await userEvent.keyboard('{Control>}{Enter}{/Control}');
		await expect
			.poll(() => host.text)
			.toBe(MD.replace('What is **left** in zone A.', 'Nothing left.'));
		await userEvent.keyboard('{Control>}z{/Control}');
		await expect.poll(() => host.text).toBe(MD);
	});

	it('ticks a task’s box on a click, nested ones too, and Ctrl+Z clears it again', async () => {
		const TASKS = '# Count\n\n- [ ] zone A\n- [x] zone B\n  - [ ] recount\n';
		const { host } = editing(TASKS, 'count.md');
		const box = (n: number) =>
			document.querySelectorAll<HTMLInputElement>(
				'.au-markdown input[type="checkbox"]'
			)[n];
		await expect.poll(() => box(0)?.disabled).toBe(false);
		box(0).click();
		await expect
			.poll(() => host.text)
			.toBe(TASKS.replace('[ ] zone A', '[x] zone A'));
		await expect.poll(() => box(0)?.checked).toBe(true);
		box(2).click();
		await expect
			.poll(() => host.text)
			.toBe(
				TASKS.replace('[ ] zone A', '[x] zone A').replace(
					'[ ] recount',
					'[x] recount'
				)
			);
		// The click ticked the box and opened no field.
		await expect.element(proseField()).not.toBeInTheDocument();
		await userEvent.keyboard('{Control>}z{/Control}');
		await expect
			.poll(() => host.text)
			.toBe(TASKS.replace('[ ] zone A', '[x] zone A'));
	});

	it('leaves a task’s box disabled while editing is off', async () => {
		editing('- [ ] zone A\n', 'count.md', false);
		await expect
			.poll(() => document.querySelector('.au-markdown input'))
			.toBeTruthy();
		expect(
			document.querySelector<HTMLInputElement>('.au-markdown input')?.disabled
		).toBe(true);
	});

	it('opens nothing while editing is off', async () => {
		editing(MD, 'stock.md', false);
		await expect
			.poll(() => document.querySelector('.au-markdown p'))
			.toBeTruthy();
		expect(document.querySelector('.au-prose-editable')).toBeNull();
	});

	describe('a code block the page draws', () => {
		// Draws `mermaid` blocks that start with `graph`; the rest stay code.
		withPlugin({
			name: 'live-drawing',
			fences: {
				mermaid: {
					component: FenceTesting,
					draws: (code) => code.startsWith('graph')
				}
			}
		});
		const FLOW = '# Flow\n\n```mermaid\ngraph TD; A-->B\n```\n';
		const drawing = () =>
			document.querySelector<HTMLElement>('.au-prose-field .au-prose-drawing');

		it('draws it under the field from what is typed, the last drawing kept while it doesn’t draw', async () => {
			editing(FLOW, 'flow.md');
			await expect.poll(() => part('A-->B')).toBeTruthy();
			part('A-->B')!.click();
			await expect
				.poll(() => drawing()?.textContent?.trim())
				.toBe('mermaid: graph TD; A-->B');

			await fillField('```mermaid\ngraph TD; A-->C\n```');
			await expect
				.poll(() => drawing()?.textContent?.trim())
				.toBe('mermaid: graph TD; A-->C');
			expect(drawing()?.classList.contains('stale')).toBe(false);

			await fillField('```mermaid\ngra');
			await expect
				.element(page.getByText(t('value.markdownDrawingStale')))
				.toBeVisible();
			expect(drawing()?.textContent?.trim()).toBe('mermaid: graph TD; A-->C');
			expect(drawing()?.classList.contains('stale')).toBe(true);

			// Unclosed is fine: it draws as typed so far.
			await fillField('```mermaid\ngraph LR; A-->D');
			await expect
				.poll(() => drawing()?.textContent?.trim())
				.toBe('mermaid: graph LR; A-->D');
			expect(
				document.querySelector('.au-prose-field .note')
			).not.toBeInTheDocument();
		});

		it('draws nothing under a field holding more than the block, or prose', async () => {
			editing(FLOW, 'flow.md');
			await expect.poll(() => part('A-->B')).toBeTruthy();
			part('A-->B')!.click();
			await expect.poll(drawing).toBeTruthy();
			await fillField('Before.\n\n```mermaid\ngraph TD; A-->B\n```');
			await expect.poll(drawing).toBeNull();

			await userEvent.keyboard('{Escape}');
			part('Flow')!.click();
			await expect.poll(view).toBeTruthy();
			await new Promise((r) => setTimeout(r, 300));
			expect(drawing()).toBeNull();
		});
	});
});
