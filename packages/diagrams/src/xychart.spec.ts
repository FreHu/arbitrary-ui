import { describe, expect, it } from 'vitest';
import { parseXyChart } from './xychart';

describe('XY charts', () => {
	it('read the title, both axes and every series, bars and lines, in order', () => {
		expect(
			parseXyChart(
				'xychart-beta\n  title "Orders per month"\n  x-axis Month [Jul, Aug, "Sep 2026"]\n  y-axis "Orders" 0 --> 1200\n  %% a comment\n  bar [740, 810.5, 905]\n  line "Target" [700, +800, 900]'
			)
		).toEqual({
			title: 'Orders per month',
			horizontal: false,
			x: { title: 'Month', labels: ['Jul', 'Aug', 'Sep 2026'] },
			y: { title: 'Orders', range: { min: 0, max: 1200 } },
			series: [
				{
					kind: 'bar',
					name: '',
					values: [740, 810.5, 905]
				},
				{
					kind: 'line',
					name: 'Target',
					values: [700, 800, 900]
				}
			]
		});
	});

	it('take `xychart` too, horizontal, and statements ended by `;`', () => {
		const chart = parseXyChart('xychart horizontal\n  title Sales; bar [1, 2]');
		expect(chart?.horizontal).toBe(true);
		expect(chart?.title).toBe('Sales');
		expect(chart?.series).toHaveLength(1);
	});

	it('keep the spaces of an unquoted text, where Mermaid runs its words together', () => {
		const chart = parseXyChart(
			'xychart-beta\n  title Orders   per month\n  y-axis Orders in total\n  line [1, 2]'
		);
		expect(chart?.title).toBe('Orders per month');
		expect(chart?.y).toEqual({ title: 'Orders in total' });
		expect(
			parseXyChart('xychart\n  title "`**Bold**`"\n  line [1]')?.title
		).toBe('Bold');
	});

	it('label the points of a range across it, and from 1 without an x axis', () => {
		expect(
			parseXyChart('xychart\n  x-axis Year 2020 --> 2026\n  line [3, 5, 4, 6]')
				?.x
		).toEqual({ title: 'Year', labels: ['2020', '2022', '2024', '2026'] });
		expect(
			parseXyChart('xychart\n  x-axis 0 --> 0.3\n  line [1, 2, 3, 4]')?.x.labels
		).toEqual(['0', '0.1', '0.2', '0.3']);
		expect(
			parseXyChart('xychart\n  line [+1.3, .6, 2.4, -.34]')?.x.labels
		).toEqual(['1', '2', '3', '4']);
	});

	it('keep the values a category has, as Mermaid draws none past them', () => {
		expect(
			parseXyChart('xychart\n  x-axis [a, b]\n  bar [1, 2, 3]')?.series[0]
				.values
		).toEqual([1, 2]);
	});

	it('read a line’s point labels and leave them out', () => {
		expect(
			parseXyChart('xychart\n  line [1 "low", 5 "high"]')?.series[0].values
		).toEqual([1, 5]);
	});

	it('leave a chart it can’t read whole, or can’t show, unread', () => {
		// No series.
		expect(parseXyChart('xychart-beta\n  title "Empty"')).toBeUndefined();
		// Fewer values than categories: Mermaid leaves gaps the viewer's charts can't.
		expect(
			parseXyChart('xychart\n  x-axis [a, b, c]\n  bar [1, 2]')
		).toBeUndefined();
		// Series of other lengths over a range sit at other places on it.
		expect(
			parseXyChart('xychart\n  x-axis 0 --> 10\n  bar [1, 2]\n  line [1, 2, 3]')
		).toBeUndefined();
		// Text Mermaid's grammar refuses: brackets, letters outside ASCII, unquoted.
		expect(
			parseXyChart('xychart\n  title Sales (EU)\n  bar [1]')
		).toBeUndefined();
		expect(
			parseXyChart('xychart\n  x-axis [Mär, Apr]\n  bar [1, 2]')
		).toBeUndefined();
		expect(parseXyChart('xychart\n  bar [1, , 2]')).toBeUndefined();
		expect(parseXyChart('xychart\n  bar [one, two]')).toBeUndefined();
		expect(parseXyChart('xychart\n  scatter [1, 2]')).toBeUndefined();
		expect(parseXyChart('xychart-gamma\n  bar [1]')).toBeUndefined();
	});

	it('resolve character codes and line breaks in a text', () => {
		expect(
			parseXyChart('xychart\n  title "A#59; B<br>C"\n  line [1]')?.title
		).toBe('A; B\nC');
	});
});
