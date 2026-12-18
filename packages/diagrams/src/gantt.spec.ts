import { describe, expect, it } from 'vitest';
import { addDuration, dateReader, parseGantt, type Gantt } from './gantt';
import { placeGantt } from './gantt-layout';

const at = (iso: string) => Date.parse(`${iso}Z`);
const day = (iso: string) => at(`${iso}T00:00:00`);
const gantt = (...lines: string[]) =>
	parseGantt(['gantt', ...lines].join('\n'));
/** Lists each task's name, start and drawn end as UTC dates and times. */
const spans = (g: Gantt | undefined) =>
	g?.tasks.map((t) => [
		t.name,
		new Date(t.start).toISOString().slice(0, 16),
		new Date(t.drawnEnd).toISOString().slice(0, 16)
	]);

describe('Gantt charts', () => {
	it('read the title, sections and tasks: by date, after another, following the one before', () => {
		const g = gantt(
			'title Stocktake',
			'dateFormat YYYY-MM-DD',
			'section Zone A',
			'Count      :a1, 2026-11-02, 2d',
			'Recount    :after a1, 1d',
			'section Zone C',
			'Count      :2026-11-05, 3d',
			'Report     :1w'
		);
		expect(g?.title).toBe('Stocktake');
		expect(g?.sections).toEqual(['Zone A', 'Zone C']);
		expect(g?.tasks.map((t) => t.section)).toEqual([0, 0, 1, 1]);
		expect(spans(g)).toEqual([
			['Count', '2026-11-02T00:00', '2026-11-04T00:00'],
			['Recount', '2026-11-04T00:00', '2026-11-05T00:00'],
			['Count', '2026-11-05T00:00', '2026-11-08T00:00'],
			['Report', '2026-11-08T00:00', '2026-11-15T00:00']
		]);
		expect(g?.axisFormat).toBe('%Y-%m-%d');
		expect(g?.todayMarker).toBe(true);
	});

	it('read tags in any order before the rest, and a milestone', () => {
		const g = gantt(
			'Spec    :done, crit, s1, 2026-01-05, 2026-01-08',
			'Build   :active, 3d',
			'Launch  :milestone, crit, m1, after s1, 0d'
		);
		expect(
			g?.tasks.map(({ done, active, crit, milestone }) => ({
				done,
				active,
				crit,
				milestone
			}))
		).toEqual([
			{ done: true, active: false, crit: true, milestone: false },
			{ done: false, active: true, crit: false, milestone: false },
			{ done: false, active: false, crit: true, milestone: true }
		]);
		expect(g?.sections).toEqual(['']);
		expect(spans(g)?.[2]).toEqual([
			'Launch',
			'2026-01-08T00:00',
			'2026-01-08T00:00'
		]);
	});

	it('start after the latest of several, end until the earliest, and look ahead for either', () => {
		const g = gantt(
			'A :a, 2026-03-02, 2d',
			'B :b, 2026-03-02, 4d',
			'C :c, after a b, until d',
			'D :d, 2026-03-10, 1d'
		);
		expect(spans(g)?.[2]).toEqual([
			'C',
			'2026-03-06T00:00',
			'2026-03-10T00:00'
		]);
		// Tasks without an id are task1, task2… as Mermaid numbers them.
		expect(
			spans(gantt('A :2026-03-02, 2d', 'B :after task1, 1d'))?.[1]
		).toEqual(['B', '2026-03-04T00:00', '2026-03-05T00:00']);
	});

	it('read times in the date format, durations in hours, minutes and seconds, and draw times on the axis', () => {
		const g = gantt(
			'dateFormat HH:mm',
			'axisFormat %H:%M',
			'Doors :d, 18:30, 30m',
			'Set   :90m',
			'Bow   :after d, 45s'
		);
		expect(g?.dateless).toBe(true);
		expect(spans(g)).toEqual([
			['Doors', '1970-01-01T18:30', '1970-01-01T19:00'],
			['Set', '1970-01-01T19:00', '1970-01-01T20:30'],
			['Bow', '1970-01-01T19:00', '1970-01-01T19:00']
		]);
		expect(gantt('dateFormat HH:mm', 'A :08:00, 2h')?.axisFormat).toBe('%H:%M');
		expect(
			spans(
				gantt('dateFormat YYYY-MM-DD HH:mm:ss', 'A :2026-05-01 09:15:30, 1.5h')
			)?.[0]
		).toEqual(['A', '2026-05-01T09:15', '2026-05-01T10:45']);
	});

	it('read end dates as the next day with inclusiveEndDates', () => {
		expect(
			spans(gantt('inclusiveEndDates', 'A :2026-01-05, 2026-01-07'))?.[0]
		).toEqual(['A', '2026-01-05T00:00', '2026-01-08T00:00']);
	});

	it('lengthen a task over weekends, weekdays and dates it skips, its bar short of the skipped days at its end', () => {
		// 2026-01-02 is a Friday.
		const g = gantt(
			'excludes weekends, 2026-01-07',
			'Fri :f, 2026-01-02, 2d',
			'Mon :2026-01-05, 5d',
			'Fixed :2026-01-02, 2026-01-05',
			'Week :2026-01-12, 5d'
		);
		expect(g?.exclusions).toEqual({
			weekend: 6,
			weekdays: [],
			dates: ['2026-01-07'],
			included: []
		});
		const [fri, mon, fixed, week] = g!.tasks;
		const date = (t: number) => new Date(t).toISOString().slice(0, 10);
		// Friday and Monday.
		expect(date(fri.end)).toBe('2026-01-06');
		// Monday, Tuesday, Thursday, Friday and Monday the 12th.
		expect(date(mon.end)).toBe('2026-01-13');
		expect(date(mon.drawnEnd)).toBe('2026-01-13');
		// An end written as a date stays.
		expect(date(fixed.end)).toBe('2026-01-05');
		// Monday to Friday: a task after it starts on Monday, its bar ends with Friday.
		expect(date(week.end)).toBe('2026-01-19');
		expect(date(week.drawnEnd)).toBe('2026-01-17');

		const friday = gantt(
			'excludes weekends',
			'weekend friday',
			'A :2026-01-01, 2d'
		);
		expect(friday?.exclusions?.weekend).toBe(5);
		expect(new Date(friday!.tasks[0].end).toISOString().slice(0, 10)).toBe(
			'2026-01-05'
		);
		const named = gantt(
			'excludes sunday',
			'includes 2026-01-04',
			'A :2026-01-03, 2d'
		);
		expect(named?.exclusions).toEqual({
			weekdays: [0],
			dates: [],
			included: ['2026-01-04']
		});
		expect(new Date(named!.tasks[0].end).toISOString().slice(0, 10)).toBe(
			'2026-01-05'
		);
	});

	it('read the axis, its step, the week’s start, the top axis, today’s line and vert lines', () => {
		const g = gantt(
			'axisFormat %e %b',
			'tickInterval 1week',
			'weekday monday',
			'topAxis',
			'todayMarker off',
			'click a href "https://example.com"',
			'A :a, 2026-01-05, 3w',
			'Freeze :vert, v1, 2026-01-16, 0d'
		);
		expect(g).toMatchObject({
			axisFormat: '%e %b',
			tickInterval: { every: 1, unit: 'week' },
			weekday: 1,
			topAxis: true,
			todayMarker: false,
			markers: [{ name: 'Freeze', at: day('2026-01-16') }]
		});
		expect(g?.tasks).toHaveLength(1);
		expect(
			gantt('todayMarker stroke-width:5px', 'A :2026-01-05, 1d')?.todayMarker
		).toBe(true);
	});

	it('leave a chart it can’t read whole unread', () => {
		const task = 'A :2026-01-05, 1d';
		for (const g of [
			gantt('dateFormat DD/MM/YYYY', task),
			gantt('dateFormat Q YYYY', 'A :1 2026, 1d'),
			gantt('dateFormat MM-DD', 'A :01-05, 1d'),
			gantt('axisFormat %Q', task),
			gantt('tickInterval 2fortnight', task),
			gantt('excludes holidays', task),
			gantt('A :1d'),
			gantt('A :a, after nowhere, 1d'),
			gantt('A :2026-01-05, 3dX'),
			gantt('A :2026-02-30, 1d'),
			gantt('A :a, b, 2026-01-05, 1d'),
			gantt('A :a, after b, 1d', 'B :b, after a, 1d'),
			gantt(
				'excludes monday tuesday wednesday thursday friday saturday sunday',
				task
			),
			gantt('displayMode compact', task),
			gantt('title Empty')
		])
			expect(g).toBeUndefined();
		expect(parseGantt('gantts\n  A :2026-01-05, 1d')).toBeUndefined();
	});
});

describe('Gantt dates', () => {
	it('read dayjs formats strictly, in UTC', () => {
		const iso = dateReader('YYYY-MM-DD')!;
		expect(iso.read('2026-11-02')).toBe(day('2026-11-02'));
		expect(iso.read('2026-11-2')).toBeUndefined();
		expect(dateReader('D.M.YY HH:mm')!.read('5.1.26 07:45')).toBe(
			at('2026-01-05T07:45:00')
		);
		expect(dateReader('[Week of] YYYY-MM-DD')!.read('Week of 2026-03-09')).toBe(
			day('2026-03-09')
		);
		expect(dateReader('YYYY-MM-DDTHH:mm')!.read('2026-01-05T07:45')).toBe(
			at('2026-01-05T07:45:00')
		);
		for (const f of [
			'DD MMM YYYY',
			'Do MM YYYY',
			'hh:mm A',
			'X',
			'YYYY-MM-DD Z'
		])
			expect(dateReader(f)).toBeUndefined();
	});

	it('add durations as dayjs does: whole days, months to the month’s last day', () => {
		expect(addDuration(day('2026-01-31'), 1, 'M')).toBe(day('2026-02-28'));
		expect(addDuration(day('2026-01-31'), 1, 'y')).toBe(day('2027-01-31'));
		expect(addDuration(day('2026-01-01'), 1.5, 'd')).toBe(day('2026-01-03'));
		expect(addDuration(day('2026-01-01'), 1, 'w')).toBe(day('2026-01-08'));
		expect(addDuration(day('2026-03-29'), 24, 'h')).toBe(day('2026-03-30'));
	});
});

describe('Gantt layout', () => {
	const measure = (s: string) => ({
		lines: [s],
		width: s.length * 7,
		height: 16
	});
	const widthOf = (s: string) => s.length * 7;

	it('put a row per task under its section, bars on the time axis, names inside or beside', () => {
		const g = gantt(
			'title Plan',
			'excludes weekends',
			'section Build',
			'A very long task name indeed :a, 2026-01-05, 1d',
			'Wide :2026-01-05, 2026-01-30',
			'section Ship',
			'Go :milestone, 2026-01-30, 0d'
		)!;
		const placed = placeGantt(
			g,
			measure,
			widthOf,
			day('2026-01-12') + 3_600_000
		);
		const [short, wide, go] = placed.bars;
		expect(short.y).toBeLessThan(wide.y);
		expect(wide.y).toBeLessThan(go.y);
		expect(short.label).toMatchObject({ anchor: 'start', inside: false });
		expect(wide.label).toMatchObject({ anchor: 'middle', inside: true });
		// A milestone is a diamond centered on its time, here the axis' end.
		expect(go.x + go.width / 2).toBe(placed.plot.x + placed.plot.width);
		expect(placed.sections.map((s) => s.banded)).toEqual([false, true]);
		// The weekends between the 5th and the 30th: three, each two days wide.
		expect(placed.excluded).toHaveLength(3);
		expect(placed.today).toBeGreaterThan(wide.x);
		expect(placed.ticks.length).toBeGreaterThan(1);
		for (let i = 1; i < placed.ticks.length; i++)
			expect(placed.ticks[i].x - placed.ticks[i - 1].x).toBeGreaterThan(
				widthOf(placed.ticks[0].label)
			);
		expect(placed.title).toBeDefined();
	});

	it('step the axis as the code says, from the week’s start it names, and leave today out of range', () => {
		const g = gantt(
			'tickInterval 1week',
			'weekday monday',
			'axisFormat %a %d',
			'A :2026-01-01, 4w'
		)!;
		const placed = placeGantt(g, measure, widthOf, day('2027-01-01'));
		expect(placed.ticks.map((t) => t.label)).toEqual([
			'Mon 05',
			'Mon 12',
			'Mon 19',
			'Mon 26'
		]);
		expect(placed.today).toBeUndefined();
		expect(placed.axes).toHaveLength(1);
	});
});
