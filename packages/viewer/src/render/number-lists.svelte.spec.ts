// A list of numbers on its line opens whole in one field, wherever it shows, and goes back as the file writes it.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { draftHost, editing } from '../document/value-edits-testing';
import './layout.css';

const field = () =>
	document.querySelector<HTMLInputElement>('.rename input, .rename textarea');

/** Clicks the middle of a digit shown in a list of numbers, the nth list on the page. */
async function clickDigit(digit: string, nth = 0) {
	const list = () => document.querySelectorAll('.au-numbers')[nth];
	await expect.poll(list).toBeTruthy();
	await document.fonts.ready;
	const texts = document.createTreeWalker(list(), NodeFilter.SHOW_TEXT);
	for (let n = texts.nextNode(); n; n = texts.nextNode()) {
		const at = n.nodeValue!.indexOf(digit);
		if (at < 0) continue;
		const r = document.createRange();
		r.setStart(n, at);
		r.setEnd(n, at + 1);
		const place = r.getBoundingClientRect();
		const box = list().getBoundingClientRect();
		await userEvent.click(page.elementLocator(list()), {
			position: {
				x: place.right - box.left - 1,
				y: place.y - box.y + place.height / 2
			}
		});
		break;
	}
	await expect.poll(field).toBeTruthy();
}

const PLACES: [string, string, string, number?][] = [
	['a file of its own', 'a.json', '[ 1, 2, 3 ]\n'],
	['a data block', 'a.md', 'Text.\n\n```json #test\n[ 1, 2, 3 ]\n```\n'],
	['an object’s field', 'a.json', '{"at": [ 1, 2, 3 ], "b": "c"}'],
	['a list among others', 'a.json', '[[ 1, 2, 3 ], ["x"]]'],
	['a list of lists', 'a.json', '[[ 1, 2, 3 ], [4, 5]]'],
	['a field’s list of lists', 'a.json', '{"p": [[4, 5], [ 1, 2, 3 ]]}', 1],
	[
		'a table’s cell',
		'a.json',
		'[{"n": "x", "at": [ 1, 2, 3 ]}, {"n": "y", "at": [4, 5]}]'
	]
];

describe('a list of numbers', () => {
	it.each(PLACES)(
		'opens whole on a click, the cursor there: %s',
		async (_, name, text, nth) => {
			const { host } = editing(text, name);
			await clickDigit('2', nth);
			expect(field()!.value).toBe('1, 2, 3');
			expect(field()!.selectionStart).toBe(4);
			await userEvent.keyboard('5, 7{Enter}');
			await expect
				.poll(() => host.text)
				.toBe(text.replace('1, 2, 3', '1, 25, 7, 3'));
			await expect.poll(field).toBeNull();
			await userEvent.keyboard('{Control>}z{/Control}');
			await expect.poll(() => host.text).toBe(text);
		}
	);

	it.each([
		['1, two', 'table.editNumbers'],
		['', 'table.editNumbersEmpty']
	] as const)('refuses %j at the field, saying why', async (typed, why) => {
		const { host } = editing('{"at": [1, 2]}', 'a.json');
		await clickDigit('1');
		await userEvent.fill(field()!, typed);
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByText(t(why))).toBeVisible();
		await userEvent.keyboard('{Escape}');
		await expect.poll(field).toBeNull();
		expect(host.text).toBe('{"at": [1, 2]}');
	});

	it('opens by the keyboard, and Tab goes on from it', async () => {
		editing('{"at": [1, 2], "b": "c"}', 'a.json');
		const button = page.getByRole('button', {
			name: t('value.changeValue', { name: 'At' })
		});
		await expect.element(button).toBeInTheDocument();
		(button.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => field()?.value).toBe('1, 2');
		await userEvent.keyboard('{Tab}');
		await expect.poll(() => field()?.value).toBe('c');
	});

	it('keeps its field where the file changes beside it', async () => {
		const { host, theirs } = editing(
			'{"a": 1, "at": [1, 2], "b": "c"}',
			'a.json'
		);
		await clickDigit('2');
		await userEvent.keyboard(', 3');
		theirs('{"a": 100, "at": [1, 2], "b": "c"}');
		await expect.poll(() => field()?.value).toBe('1, 2, 3');
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => host.text)
			.toBe('{"a": 100, "at": [1, 2, 3], "b": "c"}');
	});

	it('is written while it is typed, once it reads as numbers', async () => {
		const h = draftHost('{"at": [1, 2]}', 'a.json', 0);
		await clickDigit('2');
		await userEvent.keyboard(', 3');
		await expect.poll(h.text).toBe('{"at": [1, 2, 3]}');
		await userEvent.keyboard('{Enter}');
		await expect.poll(field).toBeNull();
		expect(h.undoes()).toEqual(['{"at": [1, 2]}']);
	});

	it('says why it can’t be changed in YAML', async () => {
		editing('Text.\n\n```yaml\n- 1\n- 2\n```\n', 'a.md');
		await expect.poll(() => document.querySelector('.au-numbers')).toBeTruthy();
		await userEvent.click(document.querySelector('.au-numbers')!);
		await expect.element(page.getByText(t('table.editFormat'))).toBeVisible();
		expect(field()).toBeNull();
	});
});
