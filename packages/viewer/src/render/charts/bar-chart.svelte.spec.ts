import { amountIn } from '@arbitrary-ui/core/infer/values/money';
import { watchCopies } from '../clipboard-testing';
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { ComponentProps } from 'svelte';
import '../layout.css';
import BarChart from './BarChart.svelte';
import { chartSvg } from './chart-image';
import { stackOf, stackOver } from './stack-testing';
import { stackBars } from '@arbitrary-ui/core/infer/shapes/bars';
import { listOf, t } from '@arbitrary-ui/core/i18n/language.svelte';
import { pointer, renderOnce, renderView, rightClick } from '../table-testing';

const MONTHS = ['Jul', 'Aug', 'Sep'];
const format = (n: number) => String(n);

async function drawn(
	props: Omit<ComponentProps<typeof BarChart>, 'title' | 'format'>
) {
	await renderView(BarChart, {
		title: 'Orders',
		format,
		...props
	});
	await expect
		.poll(() => document.querySelectorAll('figure.au-bars rect.seg').length)
		.toBeGreaterThan(0);
	return document.querySelector<HTMLElement>('figure.au-bars')!;
}

const boxes = (figure: Element, selector: string) =>
	[...figure.querySelectorAll(selector)].map((e) => e.getBoundingClientRect());

/** Reads a polyline's points on the page. */
function pointsOf(figure: Element, n = 0) {
	const line = figure.querySelectorAll<SVGPolylineElement>('polyline')[n];
	const svg = line.ownerSVGElement!.getBoundingClientRect();
	return [...line.points].map((p) => ({ x: svg.left + p.x, y: svg.top + p.y }));
}

const tipText = () =>
	document
		.querySelector('figure.au-bars .au-chart-tip')
		?.textContent?.replace(/\s+/g, ' ')
		.trim();

/** Holds one series of columns and a line over them. */
const ordersWithTarget = {
	vertical: true,
	stack: stackOf(MONTHS, { Orders: [100, 200, 300] }),
	lines: [{ label: 'Target', values: [300, 400, 100] }]
};

describe('bar chart', () => {
	describe('with a line over its columns', () => {
		renderOnce(() => drawn(ordersWithTarget));
		const chart = () => document.querySelector<HTMLElement>('figure.au-bars')!;

		it('draws lines over the bars: a point at each group’s middle, on the bars’ scale', async () => {
			const figure = chart();
			const bars = boxes(figure, 'rect.seg');
			const points = pointsOf(figure);
			expect(points).toHaveLength(3);
			points.forEach((p, i) =>
				expect(p.x).toBeCloseTo(bars[i].left + bars[i].width / 2, 0)
			);
			// One scale: the line's 300 at the top of the 300 bar, its 400 the top of the plot.
			expect(points[0].y).toBeCloseTo(bars[2].top, 0);
			expect(points[1].y).toBeLessThan(bars[2].top);
			expect(bars[2].height).toBeCloseTo(bars[0].height * 3, 0);

			expect(
				[...figure.querySelectorAll('.legend-item')].map((l) =>
					l.textContent?.trim()
				)
			).toEqual(['Orders', 'Target']);

			// Hovering a group shows every series' value there.
			const hits = figure.querySelectorAll('rect.hit');
			expect(hits).toHaveLength(3);
			pointer(hits[1], 'pointermove', 'mouse');
			await expect.poll(tipText).toBe('Aug Orders · 200 Target · 400');
			pointer(hits[1], 'pointerleave', 'mouse');
			await expect.poll(tipText).toBeUndefined();

			// The image draws the lines.
			expect(chartSvg(figure)?.querySelector('polyline')).toBeTruthy();
		});

		it('takes the lines along as CSV, a column each after the bars', async () => {
			const copies = watchCopies();
			rightClick(chart());
			await page.getByRole('menuitemradio', { name: 'Copy' }).last().click();
			await expect
				.poll(copies.lastText)
				.toBe(
					'Group,Orders,Target\r\nJul,100,300\r\nAug,200,400\r\nSep,300,100\r\n'
				);
			copies.restore();
		});
	});

	it('walks its bars from the keyboard: the arrows show each one’s tooltip, Esc hides it, a screen reader hears it', async () => {
		const figure = await drawn({
			vertical: true,
			stack: stackOf(MONTHS, { Web: [100, 200, 300], Phone: [50, 100, 300] })
		});
		expect(figure.tabIndex).toBe(0);
		figure.focus();
		await userEvent.keyboard('{ArrowRight}');
		await expect.poll(tipText).toContain('Jul');
		await expect.poll(tipText).toContain('Web · 100');
		await userEvent.keyboard('{ArrowRight}');
		await expect.poll(tipText).toContain('Phone · 50');
		await userEvent.keyboard('{End}');
		await expect.poll(tipText).toContain('Sep');
		await expect
			.poll(() => figure.querySelector('.au-chart-live')?.textContent)
			.toBe(tipText());
		await userEvent.keyboard('{Escape}');
		await expect.poll(tipText).toBeUndefined();
	});

	it('skips the empty places of missing periods: only columns are hovered, walked to, clicked and copied', async () => {
		const picked: number[] = [];
		const figure = await drawn({
			vertical: true,
			period: 'day',
			stack: stackOver(['2026-10-01', '2026-10-02', '2026-10-09'], 'day', {
				Web: [100, 200, 300],
				Phone: [50, 100, 300]
			}),
			onpick: ({ bar }) => picked.push(bar)
		});
		const segs = [...figure.querySelectorAll('rect.seg')];
		expect(segs).toHaveLength(6);
		const [a, b, c] = [0, 2, 4].map((i) => segs[i].getBoundingClientRect().x);
		expect((c - a) / (b - a)).toBeCloseTo(8, 1);
		figure.focus();
		await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
		await expect.poll(tipText).toContain('Oct 2, 2026');
		await userEvent.keyboard('{ArrowRight}{ArrowRight}');
		await expect.poll(tipText).toContain('Oct 9, 2026');
		(segs[4] as SVGRectElement).dispatchEvent(
			new MouseEvent('click', { bubbles: true })
		);
		expect(picked).toEqual([2]);
		expect(figure.getAttribute('aria-label')!.match(/2026/g)).toHaveLength(3);
		expect(figure.querySelector('.note')).toBeNull();
	});

	it('says that dates are left out where one is decades away, and counts groups, not places, for its limit', async () => {
		const far = await drawn({
			vertical: true,
			period: 'day',
			stack: stackOver(['1970-01-01', '2026-10-01', '2026-10-02'], 'day', {
				Web: [1, 2, 3]
			})
		});
		expect(far.querySelector('.note')?.textContent).toBe(
			t('chart.periodsLeftOut')
		);
		const days = Array.from({ length: 62 }, (_, i) =>
			new Date(Date.UTC(2026, 0, 1 + i * 2)).toISOString().slice(0, 10)
		);
		await renderView(BarChart, {
			title: 'Orders',
			format,
			vertical: true,
			period: 'day',
			stack: stackOver(days, 'day', { Web: days.map(() => 1) })
		});
		await expect
			.poll(() =>
				[...document.querySelectorAll('figure.au-bars .note')]
					.map((n) => n.textContent?.trim())
					.join(' ')
			)
			.toContain('First 60 of 62');
	});

	it('ends each row’s name before its bar starts', async () => {
		const figure = await drawn({
			stack: stackOf(['Central Europe', 'Nordics', 'Iberia'], {
				Online: [300, 200, 100],
				Store: [100, 100, 50]
			})
		});
		const names = boxes(figure, 'text.row-name:not(.probe)');
		const barsStart = Math.min(...boxes(figure, 'rect.seg').map((b) => b.left));
		expect(names.length).toBe(3);
		for (const name of names) expect(name.right).toBeLessThanOrEqual(barsStart);
	});

	it('draws several series side by side when grouped', async () => {
		const stack = stackOf(MONTHS, {
			Web: [100, 200, 300],
			Phone: [50, 100, 300]
		});
		const figure = await drawn({
			vertical: true,
			grouped: true,
			stack
		});
		expect(figure.querySelectorAll('rect.seg')).toHaveLength(6);
		pointer(figure.querySelectorAll('rect.hit')[2], 'pointermove', 'mouse');
		await expect.poll(tipText).toBe('Sep Web · 300 Phone · 300');
	});

	it('names the groups “Other” holds, the biggest first, in its tooltip and legend', async () => {
		// Ten channels: the seven biggest keep a color, the three smallest fold into "Other".
		const members = Array.from({ length: 10 }, (_, i) =>
			Array.from({ length: 10 - i }, () => ({ channel: `c${i}` }))
		).flat();
		const stack = stackBars(
			[{ label: 'Jul', members }],
			'channel',
			undefined,
			String,
			amountIn
		);
		const figure = await drawn({ stack });
		const holds = t('group.otherHolds', {
			names: listOf(['c7', 'c8', 'c9'], 'conjunction'),
			count: 0,
			n: '0'
		});
		const other = [...figure.querySelectorAll('.legend-item')].at(-1)!;
		expect(other.getAttribute('title')).toBe(holds);
		pointer(
			[...figure.querySelectorAll('rect.seg')].at(-1)!,
			'pointermove',
			'mouse'
		);
		await expect.poll(tipText).toContain(holds);
	});

	it('stacks a part below zero under the zero line, leaving nothing out, and gives it no share', async () => {
		const figure = await drawn({
			vertical: true,
			stack: stackOf(MONTHS, { Web: [100, 200, 300], Refunds: [-50, 0, 0] })
		});
		const segs = [...figure.querySelectorAll<SVGRectElement>('rect.seg')];
		expect(segs).toHaveLength(4);
		expect(figure.querySelector('.note')).toBeNull();
		// July's refund hangs from where July's web orders stand on the zero line.
		const [web, refund] = segs.map((s) => s.getBoundingClientRect());
		expect(refund.top).toBeCloseTo(web.bottom, 0);
		pointer(segs[1], 'pointermove', 'mouse');
		await expect.poll(tipText).toContain('Refunds · -50');
		expect(tipText()).not.toContain('%');
	});

	it('shows axis titles and draws on the range it is given when every value fits', async () => {
		const figure = await drawn({
			vertical: true,
			stack: stackOf(MONTHS, { Orders: [250, 500, 800] }),
			categoryTitle: 'Month',
			valueTitle: 'Orders placed',
			range: { min: 0, max: 1000 }
		});
		const words = [...figure.querySelectorAll('text.axis-title')].map(
			(t) => t.textContent
		);
		expect(words).toEqual(expect.arrayContaining(['Month', 'Orders placed']));
		// The top value is the range's, not the data's.
		expect(figure.querySelector('svg text.axis')?.textContent).toBe('1000');
		expect(figure.querySelector('.note')).toBeNull();
	});

	it('starts the bars at a range’s lower end above zero, and writes both ends', async () => {
		const figure = await drawn({
			vertical: true,
			stack: stackOf(MONTHS, { Orders: [600, 800, 1000] }),
			range: { min: 500, max: 1000 }
		});
		expect(
			[...figure.querySelectorAll('svg text.axis')]
				.slice(0, 2)
				.map((t) => t.textContent)
		).toEqual(['1000', '500']);
	});
});
