// A field, and what the keyboard goes on to after one, leave the keyboard alone once the page has lost it: to VS
// Code's Command Palette, opened right after the click. They take it when the page has it again.
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import './layout.css';
import { editing } from '../document/value-edits-testing';
import { rightClick } from './table-testing';

const CSV = 'sku,price\nA-1,10\nB-2,20\n';
const cell = (key: string) =>
	document.querySelector<HTMLElement>(`tbody .au-td[data-key="${key}"]`);
const field = () =>
	document.querySelector<HTMLTextAreaElement>('.rename .field');
/** Opens the first price's field and types 77 in it. */
async function typing77() {
	const shown = editing(CSV);
	await expect.poll(() => cell('price')).toBeTruthy();
	await userEvent.click(cell('price')!);
	await expect.poll(field).toBeTruthy();
	await userEvent.fill(field()!, '77');
	return shown;
}
const settled = () => new Promise((r) => setTimeout(r, 200));

/** Has the window around the page take the keyboard, and gives what hands it back. */
function leaves() {
	const has = vi.spyOn(document, 'hasFocus').mockReturnValue(false);
	onTestFinished(() => has.mockRestore());
	window.dispatchEvent(new FocusEvent('blur'));
	return () => {
		has.mockRestore();
		window.dispatchEvent(new FocusEvent('focus'));
	};
}

/** Counts what gets the keyboard from now on. */
function focusing() {
	const focused = vi.fn();
	document.addEventListener('focusin', focused);
	onTestFinished(() => document.removeEventListener('focusin', focused));
	return focused;
}

describe('a field’s keys', () => {
	/** Lists the keys that get out of the page while the test runs, as the window around it hears them. */
	function heard() {
		const keys: string[] = [];
		const hear = (e: KeyboardEvent) => {
			// The browser's own answer (its print dialog) would stop the test.
			e.preventDefault();
			if (!['Control', 'Shift'].includes(e.key)) keys.push(e.key);
		};
		window.addEventListener('keydown', hear);
		onTestFinished(() => window.removeEventListener('keydown', hear));
		return keys;
	}
	const OUT = '{F1}{Control>}p{/Control}{Control>}{Shift>}P{/Shift}{/Control}';

	it('stay in a cell’s, but those that open VS Code’s palette and Quick Open', async () => {
		const { host } = await typing77();
		const keys = heard();
		await userEvent.keyboard(`${OUT}{Control>}z{/Control}{F2}{F3}`);
		expect(keys).toEqual(['F1', 'p', 'P']);
		await userEvent.keyboard('{Control>}a{/Control}78');
		expect(field()!.value).toBe('78');
		expect(host.text).toBe(CSV);
	});

	it('get out of a text block’s the same way, what is typed left as it is', async () => {
		const { host } = editing('One.\n\nTwo.\n', 'a.md');
		await userEvent.click(page.getByText('One.'));
		const text = () => document.querySelector<HTMLElement>('.cm-content');
		await expect.poll(() => document.activeElement).toBe(text());
		await userEvent.keyboard(' More');
		const typed = text()!.textContent;
		const keys = heard();
		await userEvent.keyboard(OUT);
		expect(keys).toEqual(['F1', 'p', 'P']);
		expect(text()!.textContent).toBe(typed);
		expect(host.text).toBe('One.\n\nTwo.\n');
	});
});

describe('once the page has lost the keyboard', () => {
	it('a field that opens late waits for it', async () => {
		editing(CSV);
		await expect.poll(() => cell('price')).toBeTruthy();
		await userEvent.click(cell('sku')!);
		await userEvent.keyboard('{Escape}');
		cell('price')!.click();
		const back = leaves();
		await expect.poll(field).toBeTruthy();
		await settled();
		expect(document.activeElement).not.toBe(field());
		back();
		await expect.poll(() => document.activeElement).toBe(field());
	});

	it('an open field stays open with what is typed, and doesn’t take it back', async () => {
		const { host } = await typing77();
		await settled();
		const focus = vi.spyOn(field()!, 'focus');
		// The field loses it a moment before the page does.
		field()!.blur();
		await Promise.resolve();
		const back = leaves();
		await settled();
		expect(focus).not.toHaveBeenCalled();
		expect(field()!.value).toBe('77');
		expect(host.text).toBe(CSV);
		back();
		await expect.poll(() => document.activeElement).toBe(field());
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => host.text).toBe(CSV.replace('10', '77'));
	});

	it.each([
		['of a text block left by Esc', 'One.', ' More{Escape}'],
		['of a new text block', undefined, 'New.{Escape}']
	])('what gets it after the text %s waits', async (_, text, keys) => {
		const { host } = editing('One.\n\nTwo.\n', 'a.md', true, {}, 60);
		const insert = () =>
			document.querySelector<HTMLElement>('p + .au-prose-insert button');
		await expect.poll(insert).toBeTruthy();
		if (text) await userEvent.click(page.getByText(text));
		else insert()!.click();
		const block = () => document.querySelector<HTMLElement>('.cm-content');
		await expect
			.poll(() => document.activeElement?.closest('.cm-content'))
			.toBeTruthy();
		await userEvent.keyboard(keys);
		const back = leaves();
		const focused = focusing();
		await expect.poll(() => host.text).toMatch(/More|New/);
		await expect.poll(block).toBeNull();
		await settled();
		expect(focused).not.toHaveBeenCalled();
		back();
		await expect
			.poll(() => document.activeElement?.closest('.au-markdown'))
			.toBeTruthy();
	});

	it.each(['table.renameColumn', 'table.addColumnAfter'] as const)(
		'what comes after a name is written waits for it (%s)',
		async (command) => {
			const { host } = editing(CSV, 'stock.csv', true, {}, 60);
			await expect.poll(() => cell('price')).toBeTruthy();
			rightClick(cell('price')!);
			await page.getByRole('menuitemradio', { name: t(command) }).click();
			await expect.poll(() => document.activeElement).toBe(field());
			await userEvent.keyboard('cost{Enter}');
			const back = leaves();
			const focused = focusing();
			await expect.poll(() => host.text).toContain('cost');
			await settled();
			expect(focused).not.toHaveBeenCalled();
			back();
			await expect
				.poll(() =>
					document.activeElement
						?.closest('[data-key]')
						?.getAttribute('data-key')
				)
				.toBe('cost');
		}
	);
});
