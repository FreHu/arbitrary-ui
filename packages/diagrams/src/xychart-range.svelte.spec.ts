// An XY chart drawn on the y range its author stated: what doesn't fit is cut at the edge, marked and said.
import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { showMermaid } from './diagram-page-testing';
import '@arbitrary-ui/viewer/render/layout.css';

/** Reads the notes under the charts that name the values past their range, in the page's order. */
const notes = () =>
	[...document.querySelectorAll('.au-bars .past-range')].map((p) =>
		p.textContent?.trim()
	);
/** Reads the marks on what was cut, by what their tooltips say. */
const marks = () =>
	[...document.querySelectorAll('.au-bars path.cut title')].map(
		(m) => m.textContent
	);

describe('an XY chart past its stated y range', () => {
	showMermaid(
		'xychart-beta\n  title Orders\n  x-axis [Jan, Feb, Mar, Apr]\n  y-axis "Orders" 0 --> 1200\n  bar [800, 950, 1450, 1100]\n  line [900, 1000, 1150, 1300]',
		'xychart-beta horizontal\n  title Tickets\n  x-axis [Core, Web, Mobile]\n  y-axis "Tickets" 100 --> 600\n  bar [350, 40, 520]',
		'xychart-beta\n  title Fits\n  x-axis [A, B]\n  y-axis 0 --> 100\n  bar [20, 80]'
	);

	it('keeps the range, marks each value cut at its edge, and names them under the chart', async () => {
		await expect.poll(notes).toEqual([
			t('chart.pastTop', {
				values: '1,450 and 1,300',
				count: 2,
				end: '1,200'
			}),
			t('chart.pastStart', { values: '40', count: 1, start: '100' })
		]);
		expect(marks()).toEqual([
			t('chart.cutAbove', { value: '1,450' }),
			t('chart.cutAbove', { value: '1,300' }),
			t('chart.cutBelow', { value: '40' })
		]);
		// The axis ends where the author said, not at the biggest value.
		const axis = [...document.querySelectorAll('.au-bars text.axis')].map((a) =>
			a.textContent?.trim()
		);
		expect(axis).toContain('1,200');
		expect(axis).not.toContain('1,450');
	});

	it('says what didn’t fit to screen readers too, and nothing where everything fits', async () => {
		await expect.poll(notes).toHaveLength(2);
		const [orders, tickets, fits] = [
			...document.querySelectorAll('figure.au-bars')
		].map((f) => f.getAttribute('aria-label') ?? '');
		expect(orders).toContain(
			t('chart.pastTop', { values: '1,450 and 1,300', count: 2, end: '1,200' })
		);
		expect(tickets).toContain(
			t('chart.pastStart', { values: '40', count: 1, start: '100' })
		);
		expect(fits).not.toContain('axis');
	});
});
