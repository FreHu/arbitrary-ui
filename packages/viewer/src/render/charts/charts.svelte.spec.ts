import { watchCopies } from '../clipboard-testing';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { listOf, t } from '@arbitrary-ui/core/i18n/language.svelte';
import PieChart from './PieChart.svelte';
import { foldSlices } from './pie-slices';
import { renderView } from '../render-once.svelte';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Preview from '../Preview.svelte';
import flatsCsv from '@arbitrary-ui/examples/blocks/charts/flats.csv?raw';
import watch from '@arbitrary-ui/examples/blocks/how-values-show/series.json';
import watchOptions from '@arbitrary-ui/examples/blocks/how-values-show/series.aui.json?raw';
import flatsOptions from '@arbitrary-ui/examples/blocks/charts/flats.aui.json?raw';
import ideas from '@arbitrary-ui/examples/blocks/chart-types/quadrants.json';
import ideasOptions from '@arbitrary-ui/examples/blocks/chart-types/quadrants.aui.json?raw';
import {
	fromMore,
	heading,
	openHeadingMenu,
	showReporting,
	auiOf,
	pointer,
	renderOnce,
	closeMenu,
	downloadChoices,
	rightClick,
	show,
	csvRows
} from '../table-testing';
import { useSaver, type Saver } from '../download';
import { mixedCurrencyRows } from '../currency-testing';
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

	it('names the groups “Other” holds, the biggest first, and how many more past five', async () => {
		// Fourteen cities: seven keep a slice, seven fold into "Other".
		const cities = Array.from({ length: 14 }, (_, i) => ({
			label: `City ${i}`,
			value: 14 - i,
			display: String(14 - i)
		}));
		await renderView(PieChart, {
			slices: foldSlices(cities, String),
			title: 'Items by city'
		});
		const holds = t('group.otherHolds', {
			names: listOf(
				['City 7', 'City 8', 'City 9', 'City 10', 'City 11'],
				'unit'
			),
			count: 2,
			n: '2'
		});
		const pie = () => document.querySelector<HTMLElement>('figure.au-pie')!;
		await expect.poll(() => pie()?.querySelectorAll('.slice').length).toBe(8);
		expect(
			[...pie().querySelectorAll('.entry')].at(-1)!.getAttribute('title')
		).toBe(holds);
		pointer(
			[...pie().querySelectorAll('.slice')].at(-1)!,
			'pointermove',
			'mouse'
		);
		await expect.poll(tooltip).toContain(holds);
		// Any other slice names only itself.
		pointer(pie().querySelector('.slice')!, 'pointermove', 'mouse');
		await expect.poll(tooltip).not.toContain(holds);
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
	const rows = mixedCurrencyRows;
	it('a scatter plot and a histogram draw one chart per currency', async () => {
		await show(
			rows.map((r) => ({ ...r, cost: r.amount / 10 })),
			auiOf('{"$": {"scatter": {"x": "amount", "y": "cost"}}}')
		);
		await expect
			.poll(() => document.querySelectorAll('figure.au-scatter').length)
			.toBe(2);
		rightClick(heading('Amount'));
		await page
			.getByRole('menuitemradio', { name: t('menu.histogram') })
			.click();
		// Which chart gets which title is table-charts.spec.ts's.
		await expect
			.poll(() => document.querySelectorAll('figure.au-histogram').length)
			.toBe(2);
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
			.poll(() => document.querySelectorAll('.au-td .au-sparkline').length)
			.toBe(8);
		const first = document.querySelector<HTMLElement>('.au-td .au-sparkline')!;
		expect(first.textContent?.trim()).toMatch(/^€[\d,]+\.\d\d$/);
		// What the label and tooltip say is sparkline.spec.ts's.
		expect(first.dataset.tooltip).toContain('€');
		expect(first.querySelector('svg')?.getAttribute('aria-label')).toContain(
			'€'
		);
	});

	it('number lists do not auto-draw sparklines without the view option', async () => {
		await render(Preview, {
			value: {
				point: [50.08, 14.43],
				hours: Array.from({ length: 24 }, (_, i) => i)
			}
		});
		await expect
			.poll(() => document.querySelectorAll('.au-numbers').length)
			.toBe(2);
		expect(document.querySelectorAll('.au-sparkline')).toHaveLength(0);
	});

	it('offers Show as sparkline on a column of number lists and toggles it', async () => {
		await show(watch);
		expect(document.querySelectorAll('.au-td .au-sparkline')).toHaveLength(0);
		rightClick(heading('Last'));
		const item = page.getByRole('menuitemradio', {
			name: t('menu.showAsSparkline')
		});
		await expect.element(item).toBeVisible();
		await item.click();
		await expect
			.poll(() => document.querySelectorAll('.au-td .au-sparkline').length)
			.toBe(8);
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

	it('changes either axis from its drop-down', async () => {
		await show(flats, auiOf(flatsOptions));
		await expect.poll(caption).toMatch(/^Area \(m²\) against price/);
		const across = page.getByRole('combobox', {
			name: t('chart.scatterAcross')
		});
		// The column on the other axis isn't on offer.
		await expect
			.poll(() =>
				[...across.element().querySelectorAll('option')].map((o) =>
					o.textContent?.trim()
				)
			)
			.toEqual(['Rooms', 'Area (m²)']);
		await across.selectOptions('Rooms');
		await expect.poll(caption).toMatch(/^Rooms against price/);
		await page
			.getByRole('combobox', { name: t('chart.scatterAgainst') })
			.selectOptions('Area (m²)');
		await expect.poll(caption).toMatch(/^Rooms against area \(m²\)/);
	});

	it('draws the dots of a table of very many rows', async () => {
		const rows = Array.from({ length: 300_000 }, (_, i) => ({
			x: i,
			y: i % 1000
		}));
		await show(rows, auiOf('{"$": {"scatter": {"x": "x", "y": "y"}}}'));
		await expect
			.poll(caption)
			.toMatch(/^X against Y · 300,000 items · sample of 3,000/);
		expect(document.querySelectorAll('figure.au-scatter circle').length).toBe(
			3000
		);
	});

	it('follows an option that arrives after the table, as an example’s options do', async () => {
		const { rerender } = await render(Preview, { value: flats });
		await expect.poll(() => document.querySelector('.au-td')).toBeTruthy();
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

describe('a scatter plot with a date across', () => {
	const figure = () => document.querySelector('figure.au-scatter')!;
	const ticks = () =>
		[...figure().querySelectorAll('text.tick[text-anchor="middle"]')].map((n) =>
			n.textContent?.trim()
		);
	const over = (dates: string[], more = '') =>
		show(
			dates.map((time, i) => ({ name: `Run ${i}`, time, wall: i * i })),
			auiOf(
				`{ "$": { "title": "name", "scatter": { "x": "time", "y": "wall"${more} } } }`
			)
		);

	it('names calendar years, and the dot’s date as its cell shows it; its CSV as written', async () => {
		const dates = ['2020-02-03', '2022-07-08', '2025-11-12'];
		await over(dates);
		await expect.poll(ticks).toEqual(['2021', '2022', '2023', '2024', '2025']);
		const dot = figure().querySelectorAll('circle')[1];
		pointer(dot, 'pointermove', 'mouse');
		await expect
			.poll(() => figure().querySelector('.au-chart-tip')?.textContent)
			.toContain('Jul 8, 2022');
		const text = copied();
		await copyCsv(figure());
		await expect.poll(text).toContain('Run 1,2022-07-08,1');
	});

	it('names times and their day within one day, in the drawing, a time with no zone as written', async () => {
		await over([
			'2026-03-05T08:10:00',
			'2026-03-05T12:00:00',
			'2026-03-05T17:40:00'
		]);
		await expect
			.poll(() => figure().querySelector('svg text.days')?.textContent?.trim())
			.toBe('Mar 5, 2026');
		expect(ticks().join()).toContain('12:00');
	});

	it('splits a quadrant chart in the middle of the span', async () => {
		await over(
			['2020-02-03', '2022-07-08', '2025-11-12'],
			', "quadrants": true'
		);
		await expect.poll(() => figure()?.querySelector('line.split')).toBeTruthy();
		const [first, , last] = [...figure().querySelectorAll('circle')].map((c) =>
			Number(c.getAttribute('cx'))
		);
		expect(
			Number(figure().querySelector('line.split')!.getAttribute('x1'))
		).toBeCloseTo((first + last) / 2, 0);
	});

	it('says why it has no dot in the plot’s place', async () => {
		await over(['soon', 'later', 'never']);
		await expect
			.element(page.getByText(t('chart.scatterNoAcross', { column: 'Time' })))
			.toBeVisible();
		expect(figure().querySelector('svg[role=img]')).toBe(null);
	});
});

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
		await expect.poll(text).not.toBe('');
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
						chart: 'bar',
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
			await downloadChoices().last().click();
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

	it('saves them through its host’s saver, and offers no download where the host has none', async () => {
		const save = vi.fn<Saver>(() => Promise.resolve('saved'));
		onTestFinished(useSaver(save));
		rightClick(chart());
		await downloadChoices().last().click();
		await expect.poll(() => save.mock.calls.length).toBe(1);
		const [name, data] = save.mock.calls[0];
		expect(name).toMatch(/\.csv$/);
		expect(await data.text()).toMatch(/Vývoj,50/);

		useSaver(undefined);
		rightClick(chart());
		await expect.poll(() => document.querySelector('.menu')).toBeTruthy();
		expect(downloadChoices().elements()).toHaveLength(0);
		await closeMenu();
	});
});

describe('graph', () => {
	it('names what its nodes are colored by as the aui file does, in what a format nests it in too', async () => {
		const teams = ['a', 'a', 'b'].map((team, id) => ({ id, club: team }));
		const links = [
			{ source: 0, target: 1 },
			{ source: 1, target: 2 }
		];
		const auiOptions = { '$.nodes[].club': { label: 'Team' } };
		const caption = () => document.querySelector('.au-graph')?.textContent;
		const shown = await render(Preview, {
			value: { nodes: teams, links },
			auiOptions
		});
		await expect.poll(caption).toMatch(/colored by Team/);
		await shown.rerender({
			value: {
				nodes: teams.map((data) => ({ data })),
				edges: links.map((data) => ({ data }))
			},
			auiOptions: { '$.nodes[].data.club': { label: 'Side' } }
		});
		await expect.poll(caption).toMatch(/colored by Side/);
	});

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
		await expect.poll(() => downloadChoices().elements().length).toBe(2);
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

describe('a graph of a table’s rows and Save view', () => {
	const towns = ['Prague', 'Brno', 'Ostrava', 'Plzeň'];
	const trips = Array.from({ length: 12 }, (_, i) => ({
		origin: towns[i % 4],
		destination: towns[(i + 1 + (i % 3)) % 4],
		stop: towns[(i + 2) % 4],
		seats: i * 7
	}));
	const title = () =>
		document.querySelector('figure.au-graph')?.getAttribute('aria-label')
		?? undefined;
	const graphOf = (from: string, to: string) => `Graph: ${from} → ${to}`;
	const drawn = '{"$": {"view": "graph", "from": "origin", "to": "stop"}}';
	const option = (name: string, value: unknown) => ({
		pattern: '$',
		option: name,
		value
	});
	const close = () =>
		page.getByRole('button', { name: /^Close “Graph: / }).click();

	/** Shows the trips and opens their graph from a column's menu; the edits Save view would write. */
	async function openedFromMenu() {
		const edits = await showReporting(trips);
		await openHeadingMenu('Destination');
		await page.getByRole('menuitemradio', { name: /^Graph: / }).click();
		await expect.poll(title).toMatch(/^Graph: /);
		return edits;
	}

	it('opened from a column’s menu it is written with its two columns; closed, nothing is', async () => {
		const edits = await openedFromMenu();
		await expect
			.poll(() => edits().map((e) => e.option))
			.toEqual(['view', 'from', 'to']);
		await close();
		await expect.poll(title).toBeUndefined();
		expect(edits()).toEqual([]);
	});

	it('its drop-downs pick the columns, amounts left out; the file’s graph comes back, then closes', async () => {
		const edits = await showReporting(trips, drawn);
		await expect.poll(title).toBe(graphOf('Origin', 'Stop'));
		expect(edits()).toEqual([]);
		const to = page.getByRole('combobox', { name: t('chart.graphTo') });
		expect(
			[...(to.element() as HTMLSelectElement).options].map((o) => o.text)
		).toEqual(['Destination', 'Stop']);
		await to.selectOptions('Destination');
		await expect.poll(title).toBe(graphOf('Origin', 'Destination'));
		// Its columns are named once, by the drop-downs.
		expect(
			document
				.querySelector('figure.au-graph .chart-title')
				?.textContent?.trim()
		).toBe(t('chart.graphName'));
		expect(edits()).toEqual([option('to', 'destination')]);
		await close();
		await expect.poll(title).toBe(graphOf('Origin', 'Stop'));
		expect(edits()).toEqual([]);
		await close();
		await expect.poll(title).toBeUndefined();
		expect(edits()).toEqual([
			option('view', undefined),
			option('from', undefined),
			option('to', undefined)
		]);
	});

	it('a graph opened, then shown as code, is back with the table, still to be saved', async () => {
		const edits = await openedFromMenu();
		await fromMore('Show as code');
		await expect.poll(title).toBeUndefined();
		await page.getByRole('button', { name: 'Table', exact: true }).click();
		await expect.poll(title).toMatch(/^Graph: /);
		await expect.poll(edits).toContainEqual(option('view', 'graph'));
	});

	it('columns that link too few values keep the drop-downs, with a note', async () => {
		await showReporting(
			trips.map((r) => ({ ...r, stop: r.origin, same: 'x' })),
			drawn
		);
		await expect.element(page.getByText(t('chart.graphTooFew'))).toBeVisible();
		await page
			.getByRole('combobox', { name: t('chart.graphTo') })
			.selectOptions('Destination');
		await expect
			.poll(() => document.querySelector('figure.au-graph')?.textContent)
			.toMatch(/4 nodes/);
	});
});

describe('clicking a histogram bar filters the table to that bin', () => {
	it('filters to the clicked bin and clears on a second click', async () => {
		const rows = [
			{ name: 'a', score: 1 },
			{ name: 'b', score: 1 },
			{ name: 'c', score: 5 }
		];
		await show(rows);
		rightClick(heading('Score'));
		await page
			.getByRole('menuitemradio', { name: t('menu.histogram') })
			.click();
		await expect
			.poll(() => document.querySelectorAll('figure.au-histogram rect').length)
			.toBe(5);
		const rects = () =>
			document.querySelectorAll<SVGRectElement>('figure.au-histogram rect');
		// First bin (score = 1): 2 rows.
		rects()[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
		await expect
			.poll(() => document.querySelectorAll('tbody tr').length)
			.toBe(2);
		// Clicking the remaining bin bar again clears the filter.
		rects()[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
		await expect
			.poll(() => document.querySelectorAll('tbody tr').length)
			.toBe(3);
	});
});
