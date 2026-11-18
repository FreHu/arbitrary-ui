import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Preview from './Preview.svelte';
import sales from '@arbitrary-ui/examples/05-charts/29-pie-chart.json';
import pieHints from '@arbitrary-ui/examples/05-charts/29-pie-chart.hints.json?raw';
import flats from '@arbitrary-ui/examples/05-charts/38-scatter-plot.json';
import watch from '@arbitrary-ui/examples/05-charts/39-sparklines.json';
import watchHints from '@arbitrary-ui/examples/05-charts/39-sparklines.hints.json?raw';
import flatsHints from '@arbitrary-ui/examples/05-charts/38-scatter-plot.hints.json?raw';
import { chartSvg, svgPng } from './chart-image';
import { heading, hintsOf, pointer, rightClick, show } from './table-testing';

const tooltip = () =>
	document.querySelector('figure.au-pie .au-chart-tip')?.textContent?.trim();

describe('chart tooltips', () => {
	it('a tap shows one and keeps it after the finger lifts, until a tap elsewhere', async () => {
		await show(sales, hintsOf(pieHints));
		await expect
			.poll(() => document.querySelector('figure.au-pie .slice'))
			.toBeTruthy();
		const [first, second] = document.querySelectorAll('figure.au-pie .slice');
		pointer(first, 'pointerdown', 'touch');
		pointer(first, 'pointerleave', 'touch');
		await expect.poll(tooltip).toBeTruthy();
		const firstTip = tooltip();
		pointer(second, 'pointerdown', 'touch');
		await expect.poll(tooltip).not.toBe(firstTip);
		pointer(document.body, 'pointerdown', 'touch');
		await expect.poll(tooltip).toBeUndefined();
	});
	it('a finger dragging over the chart shows nothing; a mouse hovering does', async () => {
		await show(sales, hintsOf(pieHints));
		await expect
			.poll(() => document.querySelector('figure.au-pie .slice'))
			.toBeTruthy();
		const slice = document.querySelector('figure.au-pie .slice')!;
		pointer(slice, 'pointermove', 'touch');
		expect(tooltip()).toBeUndefined();
		pointer(slice, 'pointermove', 'mouse');
		await expect.poll(tooltip).toBeTruthy();
		pointer(slice, 'pointerleave', 'mouse');
		await expect.poll(tooltip).toBeUndefined();
	});
});

describe('pie chart', () => {
	it('right-clicked, puts its slices largest first, "Other" still last', async () => {
		const rows = [
			{ team: 'Small', hours: 10 },
			{ team: 'Big', hours: 90 },
			{ team: 'Middle', hours: 40 }
		];
		await show(
			rows,
			hintsOf(
				JSON.stringify({
					hours: { aggregate: 'sum' },
					$: {
						groupBy: 'team',
						chart: 'pie',
						measure: 'hours'
					}
				})
			)
		);
		const pie = () => document.querySelector<HTMLElement>('figure.au-pie')!;
		const names = () =>
			[...pie().querySelectorAll('.name')].map((n) => n.textContent?.trim());
		await expect.poll(names).toEqual(['Small', 'Big', 'Middle']);
		rightClick(pie());
		await page.getByRole('menuitemradio', { name: 'Largest first' }).click();
		await expect.poll(names).toEqual(['Big', 'Middle', 'Small']);
		rightClick(pie());
		await expect
			.element(page.getByRole('menuitemradio', { name: 'As written' }))
			.toBeVisible();
		await expect
			.element(page.getByRole('menuitemradio', { name: 'Copy' }).last())
			.toBeVisible();
	});

	it('merges the smallest groups into one slice that says how many', async () => {
		// Twelve groups, four more than the pie draws: the five small ones share a slice.
		const rows = Array.from({ length: 12 }, (_, i) => ({
			team: `Team ${i + 1}`,
			hours: i < 7 ? 100 - i * 10 : 5
		}));
		await show(
			rows,
			hintsOf(
				JSON.stringify({
					hours: { aggregate: 'sum' },
					$: {
						groupBy: 'team',
						chart: 'pie',
						measure: 'hours'
					}
				})
			)
		);
		await expect
			.poll(() => document.querySelector('figure.au-pie')?.textContent)
			.toContain('Other (5)');
	});

	it('sums the measured column without a total on it, and offers every number column', async () => {
		const rows = [
			{
				city: 'Prague',
				items: 3,
				amount: 10
			},
			{
				city: 'Prague',
				items: 4,
				amount: 20
			},
			{
				city: 'Brno',
				items: 1,
				amount: 5
			}
		];
		await show(
			rows,
			hintsOf(
				JSON.stringify({
					$: {
						groupBy: 'city',
						chart: 'pie',
						measure: 'items'
					}
				})
			)
		);
		await expect
			.poll(() => document.querySelector('figure.au-pie')?.textContent)
			.toContain('Σ Items by city');
		const slices = [...document.querySelectorAll('figure.au-pie .slice')];
		pointer(slices[0], 'pointermove', 'mouse');
		await expect.poll(tooltip).toContain('7');
		const options = [...document.querySelectorAll('select option')].map((o) =>
			o.textContent?.trim()
		);
		expect(options).toEqual(
			expect.arrayContaining(['Count', 'Σ Items', 'Σ Amount'])
		);
	});

	it('a table inside the document takes its chart on its own path', async () => {
		const orders = [
			{ city: 'Prague', items: 3 },
			{ city: 'Brno', items: 1 }
		];
		await show(
			{ orders },
			hintsOf(
				JSON.stringify({
					'$.orders': {
						groupBy: 'city',
						chart: 'pie',
						measure: 'items'
					}
				})
			)
		);
		await expect
			.poll(() => document.querySelector('figure.au-pie')?.textContent)
			.toContain('Σ Items by city');
	});
});

describe('sparklines', () => {
	it('a series in a cell draws its line and where it ended', async () => {
		await show(watch, hintsOf(watchHints));
		await expect
			.poll(() => document.querySelectorAll('td .au-sparkline').length)
			.toBe(8);
		const first = document.querySelector<HTMLElement>('td .au-sparkline')!;
		expect(first.textContent?.trim()).toMatch(/^€[\d,]+\.\d\d$/);
		expect(first.dataset.tooltip?.split(', ')).toHaveLength(30);
		expect(first.querySelector('svg')?.getAttribute('aria-label')).toMatch(
			/^30 values from €[\d.,]+ to €[\d.,]+, between/
		);
	});

	it('short lists of numbers, coordinates or colours, stay numbers', async () => {
		await render(Preview, {
			value: { point: [50.08, 14.43], rgb: [255, 0, 0] }
		});
		await expect
			.poll(() => document.querySelectorAll('.au-numbers').length)
			.toBe(2);
		expect(document.querySelectorAll('.au-sparkline')).toHaveLength(0);
	});
});

describe('scatter plot', () => {
	const caption = () =>
		document
			.querySelector('figure.au-scatter > div')
			?.textContent?.replace(/\s+/g, ' ')
			.trim();

	it('a hint plots one column against another, coloured, with how closely they follow', async () => {
		await show(flats, hintsOf(flatsHints));
		await expect
			.poll(() => document.querySelectorAll('figure.au-scatter circle').length)
			.toBe(300);
		expect(caption()).toMatch(
			/^Area \(m²\) against price · 300 rows · correlation 0\.\d\d/
		);
		expect(
			[...document.querySelectorAll('figure.au-scatter li')].map((li) =>
				li.textContent?.trim()
			)
		).toEqual(['Prague', 'Brno', 'Ostrava', 'Plzeň']);
		const dot = document.querySelector('figure.au-scatter circle')!;
		pointer(dot, 'pointermove', 'mouse');
		await expect
			.poll(() =>
				document
					.querySelector('figure.au-scatter .au-chart-tip')
					?.textContent?.replace(/\s+/g, ' ')
					.trim()
			)
			.toMatch(/^FL-1000 .*Area \(m²\): \d+ Price: €[\d,]+ \w+/);
	});

	it('draws the dots of a table of very many rows', async () => {
		const rows = Array.from({ length: 300_000 }, (_, i) => ({
			x: i,
			y: i % 1000
		}));
		await show(rows, hintsOf('{"$": {"scatter": {"x": "x", "y": "y"}}}'));
		await expect.poll(caption).toMatch(/^X against Y · 300,000 rows/);
		expect(
			document.querySelectorAll('figure.au-scatter circle').length
		).toBeGreaterThan(0);
	});

	it('follows a hint that arrives after the table, as an example’s hints do', async () => {
		const { rerender } = await render(Preview, { value: flats });
		await expect.poll(() => document.querySelector('td')).toBeTruthy();
		expect(document.querySelector('figure.au-scatter')).toBe(null);
		await rerender({ hints: hintsOf(flatsHints) });
		await expect.poll(caption).toMatch(/^Area \(m²\) against price/);
	});

	it('opens from a number column’s menu, against the next number column', async () => {
		await show(flats);
		const th = heading('Area');
		rightClick(th);
		await page.getByRole('menuitemradio', { name: 'Scatter' }).click();
		await expect.poll(caption).toMatch(/^Area against price/);

		// Named by its title: several charts can be open, and a screen reader lists their buttons.
		await page
			.getByRole('button', { name: 'Close “Area against price”' })
			.click();
		await expect
			.poll(() => document.querySelector('figure.au-scatter'))
			.toBe(null);
	});
});

describe('histogram', () => {
	it('opens from a number column’s menu, over the rows the table shows', async () => {
		await show(flats);
		const th = heading('Price');
		rightClick(th);
		await page.getByRole('menuitemradio', { name: 'Histogram' }).click();
		await expect
			.poll(() => document.querySelector('figure.au-histogram')?.textContent)
			.toContain('Distribution of price');
	});
});

describe('a chart’s values as CSV', () => {
	/** What the next copy puts on the clipboard. */
	const copied = () => {
		let text = '';
		navigator.clipboard.writeText = async (t: string) => {
			text = t;
		};
		return () => text;
	};
	const copyCsv = async (chart: Element) => {
		rightClick(chart);
		// CSV is the last line.
		await page.getByRole('menuitemradio', { name: 'Copy' }).last().click();
	};

	const showBars = async () => {
		const rows = [
			{ team: 'Ops', hours: 30 },
			{ team: 'Vývoj', hours: 50 },
			{ team: 'Ops', hours: 10 }
		];
		await show(
			rows,
			hintsOf(
				JSON.stringify({
					hours: { aggregate: 'sum' },
					$: {
						groupBy: 'team',
						chart: 'bars',
						measure: 'hours'
					}
				})
			)
		);
		await expect
			.poll(() => document.querySelector('figure.au-bars'))
			.toBeTruthy();
		return document.querySelector('figure.au-bars')!;
	};

	it('copies a bar chart’s groups, a series a column', async () => {
		const chart = await showBars();
		const text = copied();
		await copyCsv(chart);
		await expect.poll(text).toMatch(/^Group,.+\r\nVývoj,50\r\nOps,40\r\n$/);
	});

	it('downloads them as the table’s CSV is, marked as UTF-8 for Excel', async () => {
		const chart = await showBars();
		const create = URL.createObjectURL;
		let saved: Blob | undefined;
		URL.createObjectURL = (b: Blob | MediaSource) => {
			saved = b as Blob;
			return 'blob:chart';
		};
		try {
			rightClick(chart);
			await page
				.getByRole('menuitemradio', { name: 'Download' })
				.last()
				.click();
			await expect.poll(() => saved).toBeTruthy();
		} finally {
			URL.createObjectURL = create;
		}
		expect(saved!.type).toBe('text/csv;charset=utf-8');
		const bytes = new Uint8Array(await saved!.arrayBuffer());
		expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
		expect(new TextDecoder().decode(bytes)).toMatch(
			/^Group,.+\r\nVývoj,50\r\nOps,40\r\n$/
		);
	});

	it('copies a histogram’s bins, where each starts and ends', async () => {
		await show(flats);
		rightClick(heading('Price'));
		await page.getByRole('menuitemradio', { name: 'Histogram' }).click();
		const figure = () => document.querySelector('figure.au-histogram');
		await expect.poll(figure).toBeTruthy();
		const text = copied();
		await copyCsv(figure()!);
		await expect.poll(() => text().split('\r\n')[0]).toBe('From,To,Count');
		const counts = text()
			.split('\r\n')
			.slice(1, -1)
			.map((l) => Number(l.split(',')[2]));
		expect(counts.reduce((a, b) => a + b, 0)).toBe(flats.length);
	});
});

describe('a chart as a picture', () => {
	it('draws a pie with its title and legend into one SVG, and a PNG of it', async () => {
		await show(sales, hintsOf(pieHints));
		const pie = () => document.querySelector<HTMLElement>('figure.au-pie');
		await expect.poll(() => pie()?.querySelector('.slice')).toBeTruthy();
		rightClick(pie()!);
		// Image, SVG and CSV.
		await expect
			.poll(
				() =>
					page.getByRole('menuitemradio', { name: 'Download' }).elements()
						.length
			)
			.toBe(3);
		const svg = chartSvg(pie()!)!;
		const words = [...svg.querySelectorAll(':scope > text')].map(
			(t) => t.textContent
		);
		const names = [...pie()!.querySelectorAll('.name')].map((n) =>
			n.textContent?.trim()
		);
		expect(words[0]).toBe(
			pie()!.querySelector('.chart-title')?.textContent?.trim()
		);
		for (const name of names)
			expect(words.some((w) => w?.startsWith(name))).toBe(true);
		expect(svg.querySelector(':scope > svg path')).toBeTruthy();
		const png = await svgPng(svg);
		expect(png.type).toBe('image/png');
		expect(png.size).toBeGreaterThan(1000);
	});
});

describe('graph', () => {
	it('right-clicked, lays itself out in layers, and offers its image', async () => {
		await render(Preview, {
			value: {
				nodes: [{ id: 'build' }, { id: 'test' }, { id: 'deploy' }],
				links: [
					{ source: 'build', target: 'test' },
					{ source: 'test', target: 'deploy' }
				]
			}
		});
		const graph = () => document.querySelector<HTMLElement>('figure.au-graph')!;
		await expect.poll(() => graph()?.textContent).toMatch(/3 nodes/);
		rightClick(graph());
		await page.getByRole('menuitemradio', { name: 'In layers' }).click();
		rightClick(graph());
		await expect
			.element(page.getByRole('menuitemradio', { name: 'In layers' }))
			.toHaveAttribute('aria-checked', 'true');
		// Its image and its links as CSV.
		await expect
			.poll(
				() =>
					page.getByRole('menuitemradio', { name: 'Download' }).elements()
						.length
			)
			.toBe(2);
	});

	it('a hint shows the rows as links between two columns', async () => {
		const rows = [
			{ from: 'Prague', to: 'Brno' },
			{ from: 'Brno', to: 'Ostrava' },
			{ from: 'Prague', to: 'Plzeň' }
		];
		await show(
			rows,
			hintsOf(
				JSON.stringify({
					$: {
						view: 'graph',
						from: 'from',
						to: 'to'
					}
				})
			)
		);
		await expect
			.poll(() => document.querySelector('figure.au-graph')?.textContent)
			.toMatch(/4 nodes · 3 \w+/);
		await page
			.getByRole('button', { name: /^Close “Graph: From → To”$/ })
			.click();
		await expect
			.poll(() => document.querySelector('figure.au-graph'))
			.toBe(null);
	});
});
