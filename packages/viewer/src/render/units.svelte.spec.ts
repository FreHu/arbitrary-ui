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

	it('shows durations once a sourceUnit hint names the unit, and drops the mark', async () => {
		await show(rows, { '$[].duration': { sourceUnit: 's' } });
		await expect
			.element(page.getByRole('cell', { name: '3 min', exact: true }))
			.toBeVisible();
		expect(document.querySelector('.au-unclear-unit')).toBeNull();
	});
});
