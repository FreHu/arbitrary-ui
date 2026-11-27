import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { show } from './table-testing';
import './layout.css';

const rows = [
	{ track: 'Intro', duration: 90 },
	{ track: 'Outro', duration: 180 }
];

describe("a column of numbers that doesn't say its unit", () => {
	it('shows them as written, its heading marked once with why', async () => {
		await show(rows);
		await expect
			.element(page.getByRole('cell', { name: '180', exact: true }))
			.toBeVisible();
		const marks = document.querySelectorAll('.au-unclear-unit');
		expect(marks).toHaveLength(1);
		expect(marks[0].closest('th')?.dataset.key).toBe('duration');
		expect(marks[0].getAttribute('aria-label')).toMatch(/sourceUnit/);
	});

	it("totals in the cells' kind: sizes of 500 and 700 total 1,200, not 1.2 KB", async () => {
		await show(
			[
				{ file: 'a', size: 500 },
				{ file: 'b', size: 700 }
			],
			{ '$[].size': { aggregate: 'sum' } }
		);
		const footer = () =>
			document.querySelector('tfoot [data-key="size"], tfoot td:last-child')
				?.textContent;
		await expect.poll(footer).toMatch(/1,200/);
		expect(footer()).not.toMatch(/KB/);
	});

	it('shows durations once a sourceUnit option names the unit, and drops the mark', async () => {
		await show(rows, { '$[].duration': { sourceUnit: 's' } });
		await expect
			.element(page.getByRole('cell', { name: '3 min', exact: true }))
			.toBeVisible();
		expect(document.querySelector('.au-unclear-unit')).toBeNull();
	});
});

describe('a column of clocks', () => {
	it('with one that has hours reads as m:ss: "45:00" beside "1:00:00" is 45 min', async () => {
		await show([
			{ episode: 'a', length: '45:00' },
			{ episode: 'b', length: '1:00:00' }
		]);
		await expect
			.element(page.getByRole('cell', { name: '45 min', exact: true }))
			.toBeVisible();
		expect(document.querySelector('.au-unclear-unit')).toBeNull();
	});
});

describe('a percent column', () => {
	it('on 0-100 by one value above 1: 0.4 beside 3 reads 0.4%, not 40%', async () => {
		await show([
			{ host: 'a', cpu_percent: 0.4 },
			{ host: 'b', cpu_percent: 3 }
		]);
		await expect
			.element(page.getByRole('cell', { name: '0.4%', exact: true }))
			.toBeVisible();
		expect(document.querySelector('.au-unclear-unit')).toBeNull();
	});

	it('all within 0-1 shows as written, its heading marked', async () => {
		await show([
			{ host: 'a', cpu_percent: 0.4 },
			{ host: 'b', cpu_percent: 0.7 }
		]);
		await expect
			.element(page.getByRole('cell', { name: '0.7', exact: true }))
			.toBeVisible();
		const mark = document.querySelector('.au-unclear-unit');
		expect(mark?.closest('th')?.dataset.key).toBe('cpu_percent');
	});
});
