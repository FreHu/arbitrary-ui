import { afterEach, describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { lightWhilePrinting } from '../colorScheme';
import { show, table } from './table-testing';

const heads = () => table().querySelectorAll('thead th[data-key]').length;
const note = () => document.querySelector('p.print-cut')?.textContent?.trim();
const print = (event: 'beforeprint' | 'afterprint') =>
	dispatchEvent(new Event(event));

afterEach(() => print('afterprint'));

describe('printing', () => {
	it('a table too wide for the page prints the columns that fit, and says how many', async () => {
		const rows = Array.from({ length: 5 }, (_, i) =>
			Object.fromEntries(
				Array.from({ length: 120 }, (_, c) => [`metric${c}`, i * c + 0.5])
			)
		);
		await show(rows);
		await expect.poll(heads).toBeGreaterThan(0);
		const onScreen = heads();
		expect(onScreen).toBeLessThan(120);

		print('beforeprint');
		const printed = heads();
		expect(printed).toBeGreaterThan(5);
		expect(printed).toBeLessThan(120);
		expect(note()).toBe(
			t('table.printedColumns', { shown: String(printed), total: '120' })
		);
		expect(document.head.textContent).toContain('size: landscape');

		print('afterprint');
		await expect.poll(note).toBeUndefined();
		await expect.poll(heads).toBe(onScreen);
		expect(document.head.textContent).not.toContain('size: landscape');
	});

	it('a narrow table prints whole, at its size, on an upright page', async () => {
		await show([
			{ a: 1, b: 2 },
			{ a: 3, b: 4 },
			{ a: 5, b: 6 }
		]);
		await expect.poll(heads).toBe(2);
		print('beforeprint');
		expect(heads()).toBe(2);
		expect(note()).toBeUndefined();
		expect(document.head.textContent).not.toContain('size: landscape');
	});

	it('prints in light colors, and goes back after', () => {
		const stop = lightWhilePrinting();
		document.documentElement.dataset.colorScheme = 'dark';
		print('beforeprint');
		expect(document.documentElement.dataset.colorScheme).toBe('light');
		print('afterprint');
		expect(document.documentElement.dataset.colorScheme).toBe('dark');
		stop();
	});
});
