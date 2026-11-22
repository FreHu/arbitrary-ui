import { describe, expect, it } from 'vitest';
import { parseQuadrant } from './quadrant';

/** Holds the example Mermaid's documentation opens with. */
const CAMPAIGNS = `quadrantChart
    title Reach and engagement of campaigns
    x-axis Low Reach --> High Reach
    y-axis Low Engagement --> High Engagement
    quadrant-1 We should expand
    quadrant-2 Need to promote
    quadrant-3 Re-evaluate
    quadrant-4 May be improved
    Campaign A: [0.3, 0.6]
    Campaign B: [0.45, 0.23]
    Campaign C: [0.57, 0.69]`;

describe('quadrant charts', () => {
	it('read the title, both axes’ ends, the quarters and each point', () => {
		expect(parseQuadrant(CAMPAIGNS)).toEqual({
			title: 'Reach and engagement of campaigns',
			x: ['Low Reach', 'High Reach'],
			y: ['Low Engagement', 'High Engagement'],
			quadrants: [
				'We should expand',
				'Need to promote',
				'Re-evaluate',
				'May be improved'
			],
			points: [
				{
					label: 'Campaign A',
					x: 0.3,
					y: 0.6
				},
				{
					label: 'Campaign B',
					x: 0.45,
					y: 0.23
				},
				{
					label: 'Campaign C',
					x: 0.57,
					y: 0.69
				}
			]
		});
	});

	it('read an axis with its low end alone, and leave out styling', () => {
		const q = parseQuadrant(
			[
				'quadrantChart',
				'  x-axis Reach',
				'  Point A:::hot: [0.9, 0.1] radius: 12, color: #ff3300',
				'  "Point B": [0.2, 0.8]',
				'  classDef hot color: #109060'
			].join('\n')
		)!;
		expect(q.x).toEqual(['Reach']);
		expect(q.y).toEqual([]);
		expect(q.quadrants).toEqual(['', '', '', '']);
		expect(q.points).toEqual([
			{
				label: 'Point A',
				x: 0.9,
				y: 0.1
			},
			{
				label: 'Point B',
				x: 0.2,
				y: 0.8
			}
		]);
	});

	it('leave the block as code at a line it can’t read, and leave other diagrams alone', () => {
		expect(parseQuadrant(`${CAMPAIGNS}\n    Campaign D: 0.5`)).toBeUndefined();
		expect(parseQuadrant('pie title Pets\n  "Dogs" : 386')).toBeUndefined();
	});

	it('read every text as Mermaid does: codes, line breaks, quotes, markdown marks', () => {
		const chart = parseQuadrant(
			'quadrantChart\n  title "A#59; B"\n  x-axis "Low<br>end" --> High\n  quadrant-1 "`**Now**`"\n  "P#amp;Q": [0.5, 0.5]'
		);
		expect(chart?.title).toBe('A; B');
		expect(chart?.x).toEqual(['Low\nend', 'High']);
		expect(chart?.quadrants[0]).toBe('Now');
		expect(chart?.points[0].label).toBe('P&Q');
	});
});
