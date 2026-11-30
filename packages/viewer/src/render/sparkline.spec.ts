import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { SPARK_H, SPARK_W, sparkline } from './sparkline';

const euro = (n: number) => `€${n}`;
const series = Array.from({ length: 30 }, (_, i) => 10 + i);

describe('sparkline', () => {
	it('labels the series by its length, ends and range', () => {
		expect(sparkline(series, euro).label).toBe(
			t('value.sparkline', {
				count: 30,
				first: '€10',
				last: '€39',
				min: '€10',
				max: '€39'
			})
		);
		expect(sparkline(series, euro).label).toMatch(
			/^30 values from €10 to €39, between €10 and €39$/
		);
	});

	it('lists every value in the tooltip, up to a screenful, then counts the rest', () => {
		expect(sparkline(series, euro).listed.split(', ')).toHaveLength(30);
		const long = Array.from({ length: 70 }, (_, i) => i);
		const { listed } = sparkline(long, String);
		expect(listed.split(', ')).toHaveLength(61);
		expect(listed).toContain(t('value.moreItems', { n: 10, count: 10 }));
	});

	it('draws the line from the lowest value at the bottom to the highest at the top, ending on the last', () => {
		const { points, end, lastText } = sparkline([1, 3, 2], euro);
		expect(points.split(' ')).toEqual([
			`2,${SPARK_H - 2}`,
			`${SPARK_W / 2},2`,
			`${SPARK_W - 2},${SPARK_H / 2}`
		]);
		expect(end).toEqual([SPARK_W - 2, SPARK_H / 2]);
		expect(lastText).toBe('€2');
	});

	it('draws a flat series along the middle', () => {
		const { end } = sparkline([5, 5, 5], euro);
		expect(end[1]).toBe(SPARK_H / 2);
	});
});
