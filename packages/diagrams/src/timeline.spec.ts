import { describe, expect, it } from 'vitest';
import { parseTimeline } from './timeline';
import { placeTimeline } from './timeline-layout';

describe('timelines', () => {
	it('read the title, each period with its events, and events on lines of their own', () => {
		expect(
			parseTimeline(
				'timeline\n  title History of Social Media\n  2002 : LinkedIn\n  2004 : Facebook\n       : Google\n  %% a comment\n  2005 : YouTube : Vimeo\n  2006'
			)
		).toEqual({
			title: 'History of Social Media',
			sections: [
				{
					periods: [
						{ label: '2002', events: ['LinkedIn'] },
						{ label: '2004', events: ['Facebook', 'Google'] },
						{ label: '2005', events: ['YouTube', 'Vimeo'] },
						{ label: '2006', events: [] }
					]
				}
			]
		});
	});

	it('group periods into sections, those before the first in a group of their own', () => {
		const read = parseTimeline(
			'timeline LR\n  1990 : before any section\n  section Early\n    2000 : first\n  Section Later\n    2010 : second'
		);
		expect(read?.sections).toEqual([
			{ periods: [{ label: '1990', events: ['before any section'] }] },
			{ name: 'Early', periods: [{ label: '2000', events: ['first'] }] },
			{ name: 'Later', periods: [{ label: '2010', events: ['second'] }] }
		]);
	});

	it('read text as the grammar does: a colon needs a blank after it to start an event', () => {
		const read = parseTimeline(
			'timeline TD\n  Title Two-line<br/>title\n  First<BR>period : Standup at 10:30 : Fish #amp; chips, <b>bold</b>\n  Q1 # planning left out : so is this\n  "Quoted" : "kept"'
		);
		expect(read?.title).toBe('Two-line\ntitle');
		expect(read?.sections[0].periods).toEqual([
			{
				label: 'First\nperiod',
				events: ['Standup at 10:30', 'Fish & chips, bold']
			},
			{ label: 'Q1', events: [] },
			{ label: '"Quoted"', events: ['"kept"'] }
		]);
	});

	it('leave a timeline it can’t read whole unread', () => {
		expect(
			parseTimeline('timeline\n  : an event before any period')
		).toBeUndefined();
		expect(parseTimeline('timeline\n  2024 : A ::')).toBeUndefined();
		expect(parseTimeline('timeline\n  10:30 : Standup')).toBeUndefined();
		expect(parseTimeline('timeline\n  section A : B')).toBeUndefined();
		expect(parseTimeline('timeline\n  title Empty')).toBeUndefined();
		expect(parseTimeline('timeline BT\n  2024 : A')).toBeUndefined();
		expect(parseTimeline('timelines\n  2024 : A')).toBeUndefined();
	});
});

describe('timeline layout', () => {
	/** Measures each character 7 pixels wide and a line 18 high, wrapping at words. */
	const measure = (text: string, wrapAt: number) => {
		const lines = text.split('\n').flatMap((line) => {
			const out: string[] = [];
			for (const word of line.split(' ')) {
				const last = out.at(-1);
				if (last !== undefined && (last.length + word.length + 1) * 7 <= wrapAt)
					out[out.length - 1] = `${last} ${word}`;
				else out.push(word);
			}
			return out;
		});
		return {
			lines,
			width: Math.max(...lines.map((l) => l.length * 7)),
			height: lines.length * 18
		};
	};

	it('put periods left to right on one row, their events stacked under the line', () => {
		const placed = placeTimeline(
			parseTimeline(
				'timeline\n  2024 : Lease signed : Keys handed over\n  2025 : Zone C added'
			)!,
			measure
		);
		const [a, b] = placed.periods;
		expect(a.y).toBe(b.y);
		expect(b.x).toBeGreaterThan(a.x + a.width);
		expect(a.events[0].y).toBeGreaterThan(placed.axis.y);
		expect(a.events[1].y).toBeGreaterThan(a.events[0].y + a.events[0].height);
		expect(a.bottom).toBe(a.events[1].y + a.events[1].height);
		// Without sections, each period has a color of its own, and there are no bands.
		expect(placed.periods.map((p) => p.slot)).toEqual([0, 1]);
		expect(placed.bands).toEqual([]);
		expect(placed.height).toBeGreaterThanOrEqual(a.bottom);
	});

	it('wrap long text to the column, and band each section around its periods in its color', () => {
		const placed = placeTimeline(
			parseTimeline(
				'timeline\n  title Moves\n  Before : Prepare\n  section Pilot\n    Spring : a much longer event text that wraps inside its box\n    Summer : Review\n  section Rollout\n    Winter : Done'
			)!,
			measure
		);
		const [before, spring, summer, winter] = placed.periods;
		expect(spring.events[0].text.lines.length).toBeGreaterThan(1);
		expect(spring.events[0].width).toBe(spring.width);
		expect(placed.periods.map((p) => p.slot)).toEqual([0, 1, 1, 2]);
		const [pilot, rollout] = placed.bands;
		expect(pilot.text.lines).toEqual(['Pilot']);
		expect(pilot.x).toBeGreaterThan(before.x + before.width);
		expect(pilot.x).toBeLessThan(spring.x);
		expect(pilot.x + pilot.width).toBeGreaterThan(summer.x + summer.width);
		expect(rollout.x).toBeGreaterThan(pilot.x + pilot.width);
		expect(rollout.x + rollout.width).toBeLessThanOrEqual(placed.width);
		expect(pilot.y + pilot.height).toBeGreaterThan(spring.bottom);
		expect(winter.y).toBeGreaterThan(placed.title!.y);
	});
});
