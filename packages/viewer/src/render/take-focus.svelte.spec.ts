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
	document.querySelector<HTMLElement>(`tbody td[data-key="${key}"]`);
const field = () => document.querySelector<HTMLInputElement>('.rename input');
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
		const { host } = editing(CSV);
		await expect.poll(() => cell('price')).toBeTruthy();
		await userEvent.click(cell('price')!);
		await expect.poll(field).toBeTruthy();
		await userEvent.fill(field()!, '77');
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
			const focused = vi.fn();
			document.addEventListener('focusin', focused);
			onTestFinished(() => document.removeEventListener('focusin', focused));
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
