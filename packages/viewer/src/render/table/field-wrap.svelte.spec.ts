// A field opened on a value breaks its lines where the value did, within its cell, and grows with what is typed.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { editing } from '../../document/value-edits-testing';
import '../layout.css';
import { rightClick } from '../table-testing';

const LONG = 'a) keep both names b) one everywhere now';
const field = () =>
	document.querySelector<HTMLTextAreaElement>('.rename .field')!;
const cell = (column: string, row = 0) =>
	document.querySelectorAll<HTMLElement>(`.au-td[data-key="${column}"]`)[row];
const box = (el: Element) => el.getBoundingClientRect();
/** Lists where every cell and heading is. */
const places = () =>
	[...document.querySelectorAll('.au-table :is(.au-td, th)')].map((el) => {
		const { x, y, width, height } = box(el);
		return [x, y, width, height].map((n) => Math.round(n)).join(' ');
	});
/** Counts the lines a text of `el` is on. */
function linesOf(el: Element) {
	const range = document.createRange();
	range.selectNodeContents(el);
	const lines = [...range.getClientRects()].filter((r) => r.width > 1);
	return new Set(lines.map((r) => Math.round(r.top))).size;
}
/** Counts the lines the field shows. */
function fieldLines() {
	const { lineHeight, paddingTop, paddingBottom } = getComputedStyle(field());
	return Math.round(
		(field().clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom))
			/ parseFloat(lineHeight)
	);
}
const settled = () => new Promise((r) => setTimeout(r, 80));

const FILES: [string, string][] = [
	[
		'a.md',
		`| Term | Options | Why |\n| --- | --- | --- |\n| Git | ${LONG} | Short |\n| PR | PR | Known |\n`
	],
	['a.csv', `Term,Options,Why\nGit,${LONG},Short\nPR,PR,Known\n`],
	[
		'a.json',
		JSON.stringify([
			{ Term: 'Git', Options: LONG, Why: 'Short' },
			{ Term: 'PR', Options: 'PR', Why: 'Known' }
		])
	]
];
/** Opens a file whose Options column is `width` wide, and that column's field in `row`. */
async function open(name: string, text: string, width: number, row = 0) {
	await page.viewport(1000, 700);
	const e = editing(text, name, true, {
		auiOptions: { Options: { width } }
	});
	await expect.poll(() => cell('Options', row)).toBeTruthy();
	await settled();
	const before = places();
	const lines = linesOf(
		cell('Options', row).querySelector('.au-text') ?? cell('Options', row)
	);
	cell('Options', row).click();
	await expect.poll(field).toBeTruthy();
	await settled();
	return { ...e, before, lines };
}

describe('a field over a cell', () => {
	it.each(FILES)(
		'wraps as the cell did, and nothing moves, in %s',
		async (name, text) => {
			const { before, lines } = await open(name, text, 240);
			expect(lines).toBeGreaterThan(1);
			expect(fieldLines()).toBe(lines);
			expect(places()).toEqual(before);
			const [at, of] = [box(field()), box(cell('Options'))];
			expect(at.left).toBeGreaterThanOrEqual(of.left - 1);
			expect(at.right).toBeLessThanOrEqual(of.right + 1);
		}
	);

	it('grows and shrinks with what is typed, and its row with it', async () => {
		const { host } = await open('a.csv', FILES[1][1], 240);
		const [lines, row] = [fieldLines(), box(cell('Options')).height];
		await userEvent.keyboard('{Control>}{End}{/Control}');
		await userEvent.keyboard(' and then some more words that need lines');
		await settled();
		expect(fieldLines()).toBeGreaterThan(lines);
		expect(field().scrollHeight).toBeLessThanOrEqual(field().clientHeight);
		expect(box(field()).bottom).toBeLessThanOrEqual(
			box(cell('Options')).bottom + 1
		);
		expect(box(cell('Options', 1)).top).toBeGreaterThanOrEqual(
			box(field()).bottom - 1
		);
		await userEvent.fill(field(), 'One');
		await settled();
		expect(fieldLines()).toBe(1);
		expect(Math.round(box(cell('Options')).height)).toBe(Math.round(row));
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => host.text).toContain('Git,One,Short');
	});

	it('of one line wraps within its cell once what is typed no longer fits', async () => {
		const { before } = await open('a.csv', FILES[1][1], 240, 1);
		expect(fieldLines()).toBe(1);
		expect(places()).toEqual(before);
		await userEvent.fill(field(), LONG);
		await settled();
		expect(fieldLines()).toBeGreaterThan(1);
		expect(box(field()).right).toBeLessThanOrEqual(
			box(cell('Options')).right + 1
		);
	});

	it('in a column too narrow for words takes the room of a few', async () => {
		await open('a.csv', 'Term,Options,Why\nGit,7,Short\nPR,8,Known\n', 50);
		await userEvent.fill(field(), 'two words and more');
		await settled();
		expect(box(field()).width).toBeGreaterThan(100);
		expect(box(field()).width).toBeLessThan(200);
	});

	it('moves the caret by lines with the arrows, and keeps its keys', async () => {
		const { host } = await open('a.csv', FILES[1][1], 240);
		field().setSelectionRange(3, 3);
		await userEvent.keyboard('{ArrowDown}');
		const down = field().selectionStart;
		expect(down).toBeGreaterThan(10);
		expect(down).toBeLessThan(LONG.length);
		await userEvent.keyboard('{ArrowUp}');
		expect(field().selectionStart).toBe(3);
		await userEvent.keyboard('X{Tab}');
		await expect.poll(() => host.text).toContain('a) Xkeep');
		await expect.poll(() => field()?.value).toBe('Short');
		await userEvent.keyboard('{Escape}');
		expect(field()).toBeNull();
	});

	it('stays one line of text: a pasted line break is a space', async () => {
		await open('a.csv', FILES[1][1], 240, 1);
		const data = new DataTransfer();
		data.setData('text/plain', 'one\r\ntwo\n');
		field().select();
		field().dispatchEvent(
			new ClipboardEvent('paste', {
				clipboardData: data,
				bubbles: true,
				cancelable: true
			})
		);
		expect(field().value).toBe('one two');
	});
});

describe('a field elsewhere', () => {
	it('wraps for a value in an object, a list and a card', async () => {
		await page.viewport(260, 700);
		editing(JSON.stringify({ about: 'Short', list: ['one', 'two'] }), 'a.json');
		await expect
			.poll(() => document.querySelector('.au-changeable'))
			.toBeTruthy();
		document.querySelector<HTMLElement>('.au-changeable')!.click();
		await expect.poll(field).toBeTruthy();
		await userEvent.fill(field(), LONG);
		await settled();
		expect(fieldLines()).toBeGreaterThan(1);
		expect(box(field()).right).toBeLessThanOrEqual(260);
	});

	it('wraps as the value of an object did, and nothing moves', async () => {
		await page.viewport(400, 700);
		editing(
			JSON.stringify({ about: `${LONG}, ${LONG}`, after: 'x' }),
			'a.json'
		);
		const values = () => document.querySelectorAll('.au-changeable');
		await expect.poll(() => values().length).toBe(2);
		const lines = linesOf(values()[0].querySelector('.au-text')!);
		const after = box(values()[1]).top;
		(values()[0] as HTMLElement).click();
		await expect.poll(field).toBeTruthy();
		await settled();
		expect(lines).toBeGreaterThan(1);
		expect(fieldLines()).toBe(lines);
		expect(Math.abs(box(values()[1]).top - after)).toBeLessThanOrEqual(1);
	});

	it('wraps for the name of a column, which keeps its width', async () => {
		await open('a.csv', FILES[1][1], 240);
		await userEvent.keyboard('{Escape}');
		const widths = () =>
			[...document.querySelectorAll('.au-table thead th')].map((th) =>
				Math.round(box(th).width)
			);
		const before = widths();
		rightClick(cell('Options'));
		await page
			.getByRole('menuitemradio', { name: t('table.renameColumn') })
			.click();
		await expect.poll(field).toBeTruthy();
		await userEvent.fill(field(), LONG);
		await settled();
		expect(widths()).toEqual(before);
		expect(fieldLines()).toBeGreaterThan(1);
	});
});
