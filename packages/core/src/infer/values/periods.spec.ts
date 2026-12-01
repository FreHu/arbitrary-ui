import { describe, expect, it } from 'vitest';
import { parsePeriod, periodEnd } from './periods';
import { EN_UTC } from '../infer-testing';
import { formatValue } from '../values';
import { toDate } from './dates';

const day = (p: ReturnType<typeof parsePeriod>) =>
	p && [p.start, periodEnd(p)].map((d) => d.toISOString().slice(0, 10));

describe('ISO months and weeks', () => {
	it('a month runs from its first day to its last', () => {
		expect(day(parsePeriod('2024-02'))).toEqual(['2024-02-01', '2024-02-29']);
	});
	it('week 1 holds January 4th; weeks start on Monday', () => {
		expect(day(parsePeriod('2024-W10'))).toEqual(['2024-03-04', '2024-03-10']);
		expect(day(parsePeriod('2021-W01'))).toEqual(['2021-01-04', '2021-01-10']);
		expect(day(parsePeriod('2026W01'))).toEqual(['2025-12-29', '2026-01-04']);
	});
	it('week 53 only in years that have one', () => {
		expect(day(parsePeriod('2020-W53'))).toEqual(['2020-12-28', '2021-01-03']);
		expect(parsePeriod('2021-W53')).toBeUndefined();
	});
	it('not a month or week', () => {
		for (const s of ['2024-13', '2024-00', '2024-W00', '2024-W54', '24-03'])
			expect(parsePeriod(s)).toBeUndefined();
	});
	it('format as the period, and count as its first day', () => {
		expect(formatValue('month', '2024-03', undefined, EN_UTC)).toMatchObject({
			kind: 'date',
			text: 'Mar 2024',
			title: '2024-03'
		});
		const week = formatValue('week', '2024-W10', undefined, EN_UTC);
		expect(week).toMatchObject({ kind: 'date', text: 'Week 10, 2024' });
		// Intl puts thin spaces around the dash.
		expect(week.title).toMatch(/^2024-W10 · Mar 4\s–\s10, 2024$/);
		expect(toDate('2024-W10')?.toISOString()).toBe('2024-03-04T00:00:00.000Z');
	});
});
