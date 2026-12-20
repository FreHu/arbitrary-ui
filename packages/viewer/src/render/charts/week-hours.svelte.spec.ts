import { describe, expect, it, onTestFinished } from 'vitest';
import { page } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { watchCopies } from '../clipboard-testing';
import {
	auiOf,
	bodyRows,
	heading,
	renderOnce,
	rightClick,
	show
} from '../table-testing';

// 2026-03-02 is a Monday: the first two happen at 3 a.m. on their own clocks, half a day apart.
const events = [
	{ time: '2026-03-02T03:10:00+01:00', msg: 'export timed out' },
	{ time: '2026-03-02T03:40:00-08:00', msg: 'export timed out' },
	{ time: '2026-03-03T14:05:00Z', msg: 'slow request' },
	{ time: '2026-03-07T22:30:00Z', msg: 'login refused' },
	{ time: '2026-03-04', msg: 'no time' }
];

const figure = () => document.querySelector('figure.au-heatmap');
const text = () => figure()?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

/** Clicks the heatmap's cell on weekday `r` (0 Monday) at hour `c`. */
const clickCell = (r: number, c: number) => {
	const plot = figure()!.querySelector<SVGRectElement>(
		'rect[role=presentation]'
	)!;
	const box = plot.getBoundingClientRect();
	plot.dispatchEvent(
		new MouseEvent('click', {
			bubbles: true,
			clientX: box.left + ((c + 0.5) * box.width) / 24,
			clientY: box.top + ((r + 0.5) * box.height) / 7
		})
	);
};

describe('weekday × hour heatmap from the aui file', () => {
	renderOnce(async () => {
		await show(events, auiOf(JSON.stringify({ $: { weekHours: 'time' } })));
		await expect.poll(figure).not.toBe(null);
	});

	it('titles it by the column, outlines the working week and counts what has no time apart', () => {
		expect(text()).toContain(t('chart.weekHoursTitle', { column: 'Time' }));
		expect(figure()!.querySelectorAll('rect.outline')).toHaveLength(2);
		expect(text()).toContain(t('chart.untimed', { count: 1, n: '1' }));
	});

	it('says its axes once, in the title', () => {
		const caption = figure()!
			.querySelector('figcaption')!
			.textContent!.replace(/\s+/g, ' ')
			.trim();
		expect(caption).toBe(t('chart.weekHoursTitle', { column: 'Time' }));
	});

	it('copies its counts as CSV, a row per weekday from Monday', async () => {
		const copies = watchCopies();
		onTestFinished(() => copies.restore());
		rightClick(figure()!);
		await page
			.getByRole('menuitemradio', { name: t('common.copy') })
			.last()
			.click();
		await expect.poll(() => copies.lastText() ?? '').not.toBe('');
		const lines = copies.lastText()!.trim().split('\r\n');
		expect(lines).toHaveLength(8);
		// Monday at 3 a.m. holds both exports, each on its own clock.
		expect(lines[1].split(',')[4]).toBe('2');
	});

	it('filters the table to a clicked cell’s items, and a second click clears it', async () => {
		clickCell(0, 3);
		await expect.poll(() => bodyRows().length).toBe(2);
		expect(figure()!.querySelector('rect.picked')).not.toBe(null);
		clickCell(0, 3);
		await expect.poll(() => bodyRows().length).toBe(events.length);
	});

	it('closes from its close button', async () => {
		await page
			.getByRole('button', {
				name: t('chart.close', {
					title: t('chart.weekHoursTitle', { column: 'Time' })
				})
			})
			.click();
		await expect.poll(figure).toBe(null);
	});
});

describe('weekday × hour heatmap from the column menu', () => {
	it('is offered on a date column with times, and opens', async () => {
		await show(events);
		rightClick(heading('Time'));
		await page
			.getByRole('menuitemradio', { name: t('menu.weekHours') })
			.click();
		await expect.poll(figure).not.toBe(null);
	});

	it('is not offered on dates without a time of day', async () => {
		await show([
			{ day: '2026-03-02', n: 1 },
			{ day: '2026-03-03', n: 2 },
			{ day: '2026-03-04', n: 3 }
		]);
		rightClick(heading('Day'));
		await expect.element(page.getByRole('menu')).toBeVisible();
		expect(
			page.getByRole('menuitemradio', { name: t('menu.weekHours') }).query()
		).toBeNull();
	});
});
