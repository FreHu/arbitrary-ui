import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import '@arbitrary-ui/shipped/layout.css';
import ValueViewer from './ValueViewer.svelte';
import { touchScreen } from './render/touch-testing';

/** Holds orders with more columns than a phone's screen shows. */
const orders = Array.from({ length: 200 }, (_, i) => ({
	id: i,
	number: `ORD-${202600001 + i}`,
	customer: 'Novak Trade',
	city: 'Vienna',
	status: ['paid', 'open'][i % 2],
	total: i * 7.5,
	note: 'left at the back door',
	carrier: 'DHL Express',
	placed: '2026-03-01'
}));

/** Reads the table's width and how many of its rows show whole on the screen. */
function shown() {
	const box = document.querySelector('.au-table-box')!;
	const frame = box.getBoundingClientRect();
	const bottom = Math.min(frame.bottom, innerHeight);
	return {
		width: frame.width,
		rows: [...box.querySelectorAll('tbody .au-row')].filter((row) => {
			const r = row.getBoundingClientRect();
			return r.top >= frame.top && r.bottom <= bottom;
		}).length
	};
}

describe.each([
	['upright', 432, 842],
	['in landscape', 842, 432]
])('Maximize in an exported page on a phone %s', (_, width, height) => {
	it('gives the table no less room than it had', async () => {
		await touchScreen();
		await page.viewport(width, height);
		await render(ValueViewer, {
			value: orders,
			settings: {
				auiOptions: {},
				format: { locale: 'en-US' },
				theme: '',
				css: '',
				language: 'en'
			}
		});
		await expect.poll(() => document.querySelector('.au-row')).toBeTruthy();
		// The box takes its height once the page is laid out.
		await new Promise((r) => setTimeout(r, 500));
		const before = shown();
		await page
			.getByRole('button', { name: t('common.maximize'), exact: true })
			.click();
		await expect
			.poll(() => document.querySelector('.au-maximized'))
			.toBeTruthy();
		// The overlay grows into place.
		await new Promise((r) => setTimeout(r, 500));
		const after = shown();
		expect(after.width).toBeGreaterThanOrEqual(before.width);
		expect(after.rows).toBeGreaterThanOrEqual(before.rows);
	});
});
