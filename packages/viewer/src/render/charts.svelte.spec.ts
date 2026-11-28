import { watchCopies } from './clipboard-testing';
import { describe, expect, it, onTestFinished } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Preview from './Preview.svelte';
import flatsCsv from '@arbitrary-ui/examples/blocks/charts/flats.csv?raw';
import watch from '@arbitrary-ui/examples/blocks/values-that-read-themselves/series.json';
import watchOptions from '@arbitrary-ui/examples/blocks/values-that-read-themselves/series.aui.json?raw';
import flatsOptions from '@arbitrary-ui/examples/blocks/charts/flats.aui.json?raw';
import ideas from '@arbitrary-ui/examples/blocks/more-charts/quadrants.json';
import ideasOptions from '@arbitrary-ui/examples/blocks/more-charts/quadrants.aui.json?raw';
import {
	heading,
	auiOf,
	pointer,
	renderOnce,
	rightClick,
	show,
	csvRows
} from './table-testing';
const flats = csvRows(flatsCsv);

const tooltip = () =>
	document.querySelector('figure.au-pie .au-chart-tip')?.textContent?.trim();

/** Shows a pie of items by city on the list `key` names, and waits for its title. */
const pieOfItems = async (value: unknown, key: string) => {
	await show(
		value,
		auiOf(
			JSON.stringify({
				[key]: { groupBy: 'city', chart: 'pie', measure: 'items' }
			})
		)
	);
	await expect
		.poll(() => document.querySelector('figure.au-pie')?.textContent)
		.toContain(
			t('group.chartTitle', {
				measure: t('table.sumOf', { column: 'Items' }),
				group: 'city'
			})
		);
};

describe('pie chart', () => {
	it('right-clicked, puts its slices largest first, "Other" still last', async () => {
		const rows = [
			{ team: 'Small', hours: 10 },
			{ team: 'Big', hours: 90 },
			{ team: 'Middle', hours: 40 }
		];
		await show(
			rows,
			auiOf(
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
		await page
			.getByRole('menuitemradio', { name: t('chart.pieLargestFirst') })
			.click();
		await expect.poll(names).toEqual(['Big', 'Middle', 'Small']);
		rightClick(pie());
		await expect
			.element(page.getByRole('menuitemradio', { name: t('chart.pieWritten') }))
			.toBeVisible();
		await expect
			.element(
				page.getByRole('menuitemradio', { name: t('common.copy') }).last()
			)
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
			auiOf(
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
			.toContain(t('group.other', { count: 5 }));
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
		await pieOfItems(rows, '$');
		const slices = [...document.querySelectorAll('figure.au-pie .slice')];
		pointer(slices[0], 'pointermove', 'mouse');
		await expect.poll(tooltip).toContain('7');
		const options = [...document.querySelectorAll('select option')].map((o) =>
			o.textContent?.trim()
		);
		expect(options).toEqual(
			expect.arrayContaining([
				t('aggregate.count'),
				t('table.sumOf', { column: 'Items' }),
				t('table.sumOf', { column: 'Amount' })
			])
		);
	});

	it('a table inside the document takes its chart on its own path', async () => {
		const orders = [
			{ city: 'Prague', items: 3 },
			{ city: 'Brno', items: 1 }
		];
		await pieOfItems({ orders }, '$.orders');
	});
});

describe('amounts in several currencies', () => {
	const rows = [
		{ city: 'Prague', amount: 900, currency: 'CZK' },
		{ city: 'Prague', amount: 20, currency: 'EUR' },
		{ city: 'Brno', amount: 30, currency: 'CZK' },
		{ city: 'Brno', amount: 50, currency: 'EUR' }
	];
	const inCurrency = (currency: string) =>
		t('table.inCurrency', { measure: 'amount', currency });

	it('a histogram draws one chart per currency', async () => {
		await show(rows);
		rightClick(heading('Amount'));
		await page
			.getByRole('menuitemradio', { name: t('menu.histogram') })
			.click();
		const titles = () =>
			[...document.querySelectorAll('figure.au-histogram')].map(
				(f) => f.textContent
			);
		await expect.poll(() => titles().length).toBe(2);
		expect(titles()[0]).toContain(
			t('table.distribution', { column: inCurrency('CZK') })
		);
		expect(titles()[1]).toContain(
			t('table.distribution', { column: inCurrency('EUR') })
		);
	});

	it('a grouped chart sums each currency on its own', async () => {
		await show(
			rows,
			auiOf(
				JSON.stringify({
					$: { groupBy: 'city', chart: 'pie', measure: 'amount' }
				})
			)
		);
		const options = () =>
			[...document.querySelectorAll('select option')].map((o) =>
				o.textContent?.trim()
			);
		const sumIn = (currency: string) =>
			t('table.inCurrency', {
				measure: t('table.sumOf', { column: 'Amount' }),
				currency
			});
		await expect
			.poll(options)
			.toEqual(expect.arrayContaining([sumIn('CZK'), sumIn('EUR')]));
		expect(options()).not.toContain(t('table.sumOf', { column: 'Amount' }));
		// The option's measure names the column: its first currency stands for it.
		const slices = () =>
			[...document.querySelectorAll('figure.au-pie .value')].map((n) =>
				n.textContent?.replace(/\s+/g, ' ').trim()
			);
		await expect.poll(slices).toEqual(['CZK 900.00', 'CZK 30.00']);
	});
});

describe('sparklines', () => {
	it('a series in a cell draws its line and where it ended', async () => {
		await show(watch, auiOf(watchOptions));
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

	it('short lists of numbers, coordinates or colors, stay numbers', async () => {
		await render(Preview, {
			value: { point: [50.08, 14.43], rgb: [255, 0, 0] }
		});
		await expect
			.poll(() => document.querySelectorAll('.au-numbers').length)
			.toBe(2);
		expect(document.querySelectorAll('.au-sparkline')).toHaveLength(0);
	});
});

const caption = () =>
	document
		.querySelector('figure.au-scatter > div')
		?.textContent?.replace(/\s+/g, ' ')
		.trim();

describe('scatter plot', () => {
	it('an option plots one column against another, colored, with how closely they follow', async () => {
		await show(flats, auiOf(flatsOptions));
		await expect
			.poll(() => document.querySelectorAll('figure.au-scatter circle').length)
			.toBe(80);
		expect(caption()).toMatch(
			/^Area \(m²\) against price · 80 items · correlation 0\.\d\d/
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
			.toMatch(/^\w+ .*Area \(m²\): \d+ Price: €[\d,]+/);
	});

	it('draws the dots of a table of very many rows', async () => {
		const rows = Array.from({ length: 300_000 }, (_, i) => ({
			x: i,
			y: i % 1000
		}));
		await show(rows, auiOf('{"$": {"scatter": {"x": "x", "y": "y"}}}'));
		await expect.poll(caption).toMatch(/^X against Y · 300,000 items/);
		expect(
			document.querySelectorAll('figure.au-scatter circle').length
		).toBeGreaterThan(0);
	});

	it('follows an option that arrives after the table, as an example’s options do', async () => {
		const { rerender } = await render(Preview, { value: flats });
		await expect.poll(() => document.querySelector('td')).toBeTruthy();
		expect(document.querySelector('figure.au-scatter')).toBe(null);
		await rerender({ auiOptions: auiOf(flatsOptions) });
		await expect.poll(caption).toMatch(/^Area \(m²\) against price/);
	});
});

/** Reads what the next copy puts on the clipboard; the watch ends with the test. */
const copied = () => {
	const copies = watchCopies();
	onTestFinished(() => copies.restore());
	return () => copies.lastText() ?? '';
};
const copyCsv = async (chart: Element) => {
	rightClick(chart);
	// CSV is the last line.
	await page
		.getByRole('menuitemradio', { name: t('common.copy') })
		.last()
		.click();
};

describe('the quadrant chart example', () => {
	renderOnce(async () => {
		await show(ideas, auiOf(ideasOptions));
		await expect
			.poll(() => document.querySelectorAll('figure.au-scatter circle').length)
			.toBe(ideas.length);
	});
	const figure = () => document.querySelector('figure.au-scatter')!;

	it('splits at the middle of the 1–5 scale, the quarters named in their corners', () => {
		const [vertical, horizontal] = [...figure().querySelectorAll('line.split')];
		const ticks = [...figure().querySelectorAll('text.tick')];
		// The x axis runs 1 to 5, whatever the votes' own lowest and highest; 3 is its middle.
		const three = ticks.find(
			(t) =>
				t.textContent?.trim() === '3.0'
				&& t.getAttribute('text-anchor') === 'middle'
		)!;
		expect(Number(vertical.getAttribute('x1'))).toBeCloseTo(
			Number(three.getAttribute('x')),
			0
		);
		expect(horizontal).toBeTruthy();
		expect(
			[...figure().querySelectorAll('.au-quadrant')].map((q) => q.textContent)
		).toEqual(['Build now', 'Toys', 'Drop', 'Chores']);
	});

	it('names every dot where there is room, none over another name or a quarter’s', () => {
		const names = [...figure().querySelectorAll('text.point-name')].filter(
			(t) => t.getAttribute('visibility') !== 'hidden'
		);
		expect(names.length).toBe(ideas.length);
		const boxes = [
			...names,
			...figure().querySelectorAll('text.au-quadrant')
		].map((n) => n.getBoundingClientRect());
		for (const [i, a] of boxes.entries())
			for (const b of boxes.slice(i + 1))
				expect(
					a.left < b.right
						&& b.left < a.right
						&& a.top < b.bottom
						&& b.top < a.bottom
				).toBe(false);
	});
});

describe('a number column’s menu, on a table of flats', () => {
	renderOnce(() => show(flats));

	it('opens a scatter plot against the next number column', async () => {
		const th = heading('Area');
		rightClick(th);
		await page.getByRole('menuitemradio', { name: t('menu.scatter') }).click();
		await expect.poll(caption).toMatch(/^Area against price/);

		// Named by its title: several charts can be open, and a screen reader lists their buttons.
		await page
			.getByRole('button', {
				name: t('chart.close', {
					title: t('chart.scatterTitle', { x: 'Area', y: 'price' })
				})
			})
			.click();
		await expect
			.poll(() => document.querySelector('figure.au-scatter'))
			.toBe(null);
	});

	it('opens a histogram over the rows the table shows', async () => {
		const th = heading('Price');
		rightClick(th);
		await page
			.getByRole('menuitemradio', { name: t('menu.histogram') })
			.click();
		await expect
			.poll(() => document.querySelector('figure.au-histogram')?.textContent)
			.toContain(t('table.distribution', { column: 'price' }));
	});

	// The histogram the test before opened.
	it('copies a histogram’s bins, where each starts and ends', async () => {
		const figure = document.querySelector('figure.au-histogram')!;
		const text = copied();
		await copyCsv(figure);
		await expect
			.poll(() => text().split('\r\n')[0])
			.toBe(
				[t('chart.csvFrom'), t('chart.csvTo'), t('chart.csvCount')].join(',')
			);
		const counts = text()
			.split('\r\n')
			.slice(1, -1)
			.map((l) => Number(l.split(',')[2]));
		expect(counts.reduce((a, b) => a + b, 0)).toBe(flats.length);
	});
});

describe('a scatter from the menu, on a table with an ID', () => {
	renderOnce(() =>
		show(
			Array.from({ length: 6 }, (_, i) => ({
				id: 100000 + i,
				items: 1 + (i % 3),
				amount: 20 + i * 7
			}))
		)
	);

	it('plots an amount against the next amount, not the ID', async () => {
		rightClick(heading('Amount'));
		await page.getByRole('menuitemradio', { name: t('menu.scatter') }).click();
		await expect.poll(caption).toMatch(/^Amount against items/);
	});

	it('offers no scatter or histogram of an ID, its numbers names rather than amounts', async () => {
		rightClick(heading('ID'));
		await expect.element(page.getByRole('menu')).toBeVisible();
		for (const name of [t('menu.scatter'), t('menu.histogram')])
			expect(page.getByRole('menuitemradio', { name }).query()).toBeNull();
		await userEvent.keyboard('{Escape}');
	});
});

describe('a bar chart’s values as CSV', () => {
	const showBars = async () => {
		const rows = [
			{ team: 'Ops', hours: 30 },
			{ team: 'Vývoj', hours: 50 },
			{ team: 'Ops', hours: 10 }
		];
		await show(
			rows,
			auiOf(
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
	};
	renderOnce(showBars);
	const chart = () => document.querySelector('figure.au-bars')!;

	it('copies a bar chart’s groups, a series a column', async () => {
		const text = copied();
		await copyCsv(chart());
		await expect.poll(text).toMatch(/^Group,.+\r\nVývoj,50\r\nOps,40\r\n$/);
	});

	it('downloads them as the table’s CSV is, marked as UTF-8 for Excel', async () => {
		const create = URL.createObjectURL;
		let saved: Blob | undefined;
		URL.createObjectURL = (b: Blob | MediaSource) => {
			saved = b as Blob;
			return 'blob:chart';
		};
		try {
			rightClick(chart());
			await page
				.getByRole('menuitemradio', { name: t('menu.download') })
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
					page
						.getByRole('menuitemradio', { name: t('menu.download') })
						.elements().length
			)
			.toBe(2);
	});

	it('an option shows the rows as links between two columns', async () => {
		const rows = [
			{ from: 'Prague', to: 'Brno' },
			{ from: 'Brno', to: 'Ostrava' },
			{ from: 'Prague', to: 'Plzeň' }
		];
		await show(
			rows,
			auiOf(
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
