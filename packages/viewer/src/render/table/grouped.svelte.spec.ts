import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { page, userEvent } from 'vitest/browser';
import stacked from '@arbitrary-ui/examples/blocks/chart-types/stacked.json';
import stackedOptions from '@arbitrary-ui/examples/blocks/chart-types/stacked.aui.json?raw';
import overTimeCsv from '@arbitrary-ui/examples/blocks/charts/by-quarter.csv?raw';
import overTimeOptions from '@arbitrary-ui/examples/blocks/charts/by-quarter.aui.json?raw';
import pie from '@arbitrary-ui/examples/blocks/chart-types/pie.json';
import pieOptions from '@arbitrary-ui/examples/blocks/chart-types/pie.aui.json?raw';
import treemap from '@arbitrary-ui/examples/blocks/chart-types/treemap.json';
import treemapOptions from '@arbitrary-ui/examples/blocks/chart-types/treemap.aui.json?raw';
import line from '@arbitrary-ui/examples/blocks/chart-types/lines.json';
import deliveries from '@arbitrary-ui/examples/blocks/chart-types/spread.json';
import deliveryOptions from '@arbitrary-ui/examples/blocks/chart-types/spread.aui.json?raw';
import lineOptions from '@arbitrary-ui/examples/blocks/chart-types/lines.aui.json?raw';
import nested from '@arbitrary-ui/examples/tables/orders-with-nested-objects.json';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { chartSvg, svgPng } from '../charts/chart-image';
import { reportOf } from '../../report';
import Preview from '../Preview.svelte';
import {
	closeMenu,
	bodyRows,
	downloadChoices,
	auiOf,
	openHeadingMenu,
	pointer,
	renderOnce,
	renderView,
	rightClick,
	show,
	csvRows
} from '../table-testing';
import { mixedCurrencyOrders } from '../currency-testing';
import { salesWithRefunds } from './row-testing';
const overTime = csvRows(overTimeCsv);

const groupedBy = () =>
	page.getByRole('combobox', { name: t('group.groupedBy') });
const byPeriod = () =>
	page.getByRole('combobox', { name: t('group.groupDatesBy') });
/** Reads the groups: one row each, holding the grouped column. */
const groups = (column: string) =>
	document.querySelectorAll(
		`.au-grouped ~ * tbody .au-td[data-key="${column}"]`
	).length;
const tooltip = (chart: string) =>
	document
		.querySelector(`${chart} .au-chart-tip`)
		?.textContent?.replace(/\s+/g, ' ')
		.trim();

describe('grouped tables', () => {
	it.each([
		['a unit each', ['ms', 's', 's'], '3.5 s'],
		['units mixed in every group', ['ms', 's', 'ms'], '2.5 s']
	])(
		'of numbers with their unit beside them, %s: the footer adds the items up in one unit',
		async (_, [a, b, c], sum) => {
			const rows = [
				{ team: 'x', value: 500, unit: a },
				{ team: 'y', value: 2, unit: b },
				{ team: 'y', value: 1, unit: c }
			];
			await show(
				rows,
				auiOf(
					JSON.stringify({
						$: { groupBy: 'team' },
						value: { aggregate: 'sum' }
					})
				)
			);
			await expect
				.poll(() => document.querySelector('tfoot')?.textContent)
				.toContain(sum);
		}
	);

	it("a group's rows read as a formatted count of rows, whatever the data's columns are called", async () => {
		const rows = Array.from({ length: 1200 }, (_, i) => ({
			city: i < 1100 ? 'Prague' : 'Brno',
			items: 1
		}));
		await show(rows, auiOf(JSON.stringify({ $: { groupBy: 'city' } })));
		await expect
			.poll(() =>
				[...document.querySelectorAll('.au-expand')].map((b) =>
					b.textContent?.replace(/\s+/g, ' ').trim()
				)
			)
			.toEqual(['[ 1,100 items ]', '[ 100 items ]']);
		// The items cell is the count: no column repeats it, and its bar compares the groups.
		const headings = [...document.querySelectorAll('thead th')].map((th) =>
			th.textContent?.trim()
		);
		expect(headings).not.toContain(t('aggregate.count'));
		const cells = [...document.querySelectorAll('.au-expand')].map((b) =>
			b.closest<HTMLElement>('.au-td')!
		);
		expect(cells.every((td) => td.classList.contains('au-scaled'))).toBe(true);
		const bar = (td: HTMLElement) => td.style.getPropertyValue('--scale-bg');
		expect(bar(cells[0])).not.toBe(bar(cells[1]));
	});

	it('a formula over cents reads as its chart and its items do', async () => {
		const orders = [
			{ shop: 'a', total_cents: 1999, tax_cents: 100, currency: 'EUR' },
			{ shop: 'b', total_cents: 500, tax_cents: 100, currency: 'EUR' },
			{ shop: 'a', total_cents: 2500, tax_cents: 100, currency: 'EUR' }
		];
		const cellsOf = (column: string) =>
			[...document.querySelectorAll(`tbody .au-td[data-key="${column}"]`)].map(
				(td) => td.textContent.trim()
			);
		await show(
			orders,
			auiOf(
				JSON.stringify({
					$: { groupBy: 'shop', compute: { net: 'total_cents - tax_cents' } },
					net: { aggregate: 'sum' }
				})
			)
		);
		await expect.poll(() => cellsOf('net')).toEqual(['€42.99', '€4.00']);
		expect(document.querySelector('tfoot')?.textContent).toContain('€46.99');
		document.querySelector<HTMLElement>('.au-expand')!.click();
		await expect.poll(() => cellsOf('net')).toContain('€18.99');
		// The one item of a group shows as a list of its fields.
		[...document.querySelectorAll<HTMLElement>('.au-expand')].at(-1)!.click();
		await expect
			.poll(() => document.querySelector('.au-table .au-fields')?.textContent)
			.toContain('€4.00');
	});

	it('groups by a formula over cents under the amounts its cells show', async () => {
		await show(
			[{ total_cents: 1999 }, { total_cents: 500 }, { total_cents: 1999 }],
			auiOf(
				JSON.stringify({
					$: { groupBy: 'double', compute: { double: 'total_cents * 2' } }
				})
			)
		);
		await expect
			.poll(() =>
				[...document.querySelectorAll('tbody .au-td[data-key="double"]')].map(
					(td) => td.textContent.trim()
				)
			)
			.toEqual(['39.98', '10']);
	});

	it("a group's sum of amounts in several currencies gives one total per currency", async () => {
		const rows = mixedCurrencyOrders;
		const options = auiOf(
			JSON.stringify({
				amount: { aggregate: 'sum' },
				$: { groupBy: 'city', measure: 'amount' }
			})
		);
		await show(rows, options);
		const sums = () =>
			[
				...document.querySelectorAll<HTMLElement>(
					'.au-grouped ~ * tbody .au-td[data-key="amount"]'
				)
			].map((td) => ({
				text: td.textContent?.replace(/\s+/g, ' ').trim(),
				tooltip:
					td.querySelector<HTMLElement>('[data-tooltip]')?.dataset.tooltip
			}));
		await expect.poll(() => sums().length).toBe(2);
		expect(sums()[0]).toEqual({
			text: 'CZK 930.00 · €70.00',
			tooltip: t('table.mixedCurrenciesTotal')
		});
		// A group in one currency sums plainly.
		expect(sums()[1].text).toBe('€40.00');
		// The report's measure per group too, each currency's by its code.
		const [table] = reportOf(rows, options, {
			locale: 'en-US',
			timeZone: 'UTC'
		});
		expect(
			table.groups!.list.map(({ measure: m }) => ({
				...m,
				text: m.text.replace(/\s+/g, ' ')
			}))
		).toEqual([
			{ value: { CZK: 930, EUR: 70 }, text: 'CZK 930.00 · €70.00' },
			{ value: 40, text: '€40.00' }
		]);
	});

	it('filters groups by how many items they hold, from–to', async () => {
		const rows = ['Prague', 'Prague', 'Prague', 'Brno', 'Brno', 'Vienna'].map(
			(city) => ({ city })
		);
		await show(rows, auiOf(JSON.stringify({ $: { groupBy: 'city' } })));
		await page
			.getByRole('button', { name: t('filter.title', { column: 'Items' }) })
			.click();
		const dialog = page.getByRole('dialog');
		await expect.element(dialog.getByRole('checkbox')).not.toBeInTheDocument();
		await dialog.getByRole('textbox', { name: t('filter.atLeast') }).fill('2');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => groups('city')).toBe(2);
	});

	it('stacked bars: a legend per channel, a tooltip with the share; unstacking', async () => {
		await show(stacked, auiOf(stackedOptions));
		await expect.element(groupedBy()).toHaveDisplayValue('Product');
		expect(groups('product')).toBe(6);
		// The chart's code loads when it first shows (lazy.ts).
		await expect
			.poll(() => document.querySelectorAll('figure.au-bars li').length)
			.toBe(3);
		await userEvent.hover(document.querySelector('figure.au-bars .seg')!);
		expect(tooltip('.au-bars')).toBe(
			`Wireless Headphones Online · €10,497.12 · 52% ${t('chart.total', { total: '€20,024.07' })}`
		);
		await page
			.getByRole('combobox', { name: t('group.stackBy') })
			.selectOptions(t('group.noStacking'));
		expect(document.querySelectorAll('figure.au-bars li')).toHaveLength(0);
	});

	it('dates group by a period picked from their span: months over a year and a half', async () => {
		const { period, ...otherOptions } = JSON.parse(overTimeOptions).$;
		expect(period).toBe('quarter');
		await show(overTime, auiOf(JSON.stringify({ $: otherOptions })));
		await expect.element(groupedBy()).toHaveDisplayValue('Date');
		await expect.element(byPeriod()).toHaveValue('month');
		expect(groups('date')).toBe(18);
	});

	it('dates group by the period the options set, then the one chosen; ungrouping', async () => {
		await show(overTime, auiOf(overTimeOptions));
		await expect.element(byPeriod()).toHaveValue('quarter');
		expect(groups('date')).toBe(6);
		await byPeriod().selectOptions('year');
		await expect.poll(() => groups('date')).toBe(2);
		await page.getByRole('button', { name: t('group.ungroup') }).click();
		expect(document.querySelectorAll('.au-grouped')).toHaveLength(0);
	});
	it('labels under columns thin out to fit a narrow chart, never overlapping', async () => {
		await show(overTime, auiOf(overTimeOptions), {
			locale: 'cs-CZ',
			timeZone: 'UTC'
		});
		await page.viewport(420, 800);
		const shown = () =>
			[...document.querySelectorAll('figure.au-bars .labels text')]
				.filter((s) => s.textContent?.trim())
				.map((s) => {
					const r = document.createRange();
					r.selectNodeContents(s);
					return r.getBoundingClientRect();
				});
		await expect.poll(() => shown().length).toBeGreaterThan(1);
		const labels = shown();
		for (let i = 1; i < labels.length; i++)
			expect(labels[i].left).toBeGreaterThan(labels[i - 1].right);
	});

	it('a box plot per group of any number column, ranked by median; the median and quartiles on hover', async () => {
		await show(deliveries, auiOf(deliveryOptions));
		await expect
			.poll(
				() =>
					document.querySelectorAll('figure.au-spread [role=presentation]')
						.length
			)
			.toBe(5);
		const labels = [
			...document.querySelectorAll('figure.au-spread .row-name:not(.probe)')
		].map((s) => s.textContent?.trim());
		expect(labels[0]).toBe('Budget Freight');
		expect(labels.at(-1)).toBe('Same Day Courier');
		await userEvent.hover(
			document.querySelector('figure.au-spread [role=presentation]')!
		);
		await expect
			.poll(() => tooltip('.au-spread'))
			.toMatch(
				/^Budget Freight Median [\d.]+ (?:h|d) Middle half [\d.]+ (?:h|d) – [\d.]+ (?:h|d) From [\d.]+ (?:h|d) to [\d.]+ (?:h|d) \d+ values/
			);
	});

	it('the line is offered only for dates; a line option on categories draws bars', async () => {
		await show(pie, { $: { groupBy: columnKey('channel'), chart: 'line' } });
		await expect
			.poll(() => document.querySelectorAll('figure.au-bars').length)
			.toBe(1);
		const kinds = page
			.getByRole('combobox', { name: t('common.chart'), exact: true })
			.element() as HTMLSelectElement;
		expect([...kinds.options].map((o) => o.value)).not.toContain('line');
	});

	it('bars grouped by an object column are labeled as its cells read, not [object Object]', async () => {
		await show(nested, {
			$: { groupBy: columnKey('customer'), chart: 'bar' }
		});
		await expect
			.poll(() => document.querySelector('figure.au-bars'))
			.toBeTruthy();
		const labels = [
			...document.querySelectorAll('figure.au-bars .row-name:not(.probe)')
		].map((e) => e.textContent.trim());
		expect(labels).toContain(nested[0].customer.name);
		expect(labels.join()).not.toContain('[object Object]');
	});

	it("filters the rows once, before grouping: the groups' table takes no filter of theirs", async () => {
		const sales = [
			['Jan', 'North', 120],
			['Jan', 'South', 90],
			['Feb', 'North', 150],
			['Feb', 'South', 110],
			['Mar', 'South', 95]
		].map(([month, region, revenue]) => ({ month, region, revenue }));
		// Rows up to 130 leave South 295 in all: a filter laid on the sums again would drop it.
		await show(
			sales,
			auiOf(
				'{ "$": { "groupBy": "region" }, "revenue": { "aggregate": "sum", "filter": { "max": 130 } } }'
			)
		);
		await expect.poll(() => groups('region')).toBe(2);
		expect(document.querySelectorAll('.au-table-block .chip')).toHaveLength(1);
	});

	it('says a filter on the grouped column once, beside the grouping', async () => {
		await show(
			[
				{ region: 'North', n: 1 },
				{ region: 'South', n: 2 },
				{ region: 'North', n: 3 }
			],
			auiOf(
				'{ "$": { "groupBy": "region" }, "region": { "filter": ["North"] } }'
			)
		);
		await expect.poll(() => groups('region')).toBe(1);
		const chips = [...document.querySelectorAll('.au-table-block .chip')];
		expect(chips).toHaveLength(1);
		expect(chips[0].closest('.au-grouped')).toBeTruthy();
	});
});

describe('the pie chart example', () => {
	renderOnce(async () => {
		await show(pie, auiOf(pieOptions));
		await expect
			.poll(() => document.querySelector('figure.au-pie .slice'))
			.toBeTruthy();
	});
	const pieFigure = () => document.querySelector<HTMLElement>('figure.au-pie')!;
	const pieTip = () => tooltip('.au-pie');

	it("the report's groups and their measure, as listed in its legend", async () => {
		const [table] = reportOf(pie, auiOf(pieOptions), {
			locale: 'en-US',
			timeZone: 'UTC'
		});
		const legend = () =>
			[...document.querySelectorAll('figure.au-pie li')].map((li) =>
				li.textContent?.replace(/\s+/g, ' ').trim()
			);
		await expect.poll(() => legend().length).toBe(table.groups!.list.length);
		for (const g of table.groups!.list)
			expect(
				legend().some((l) => l?.startsWith(`${g.label} ${g.measure.text}`))
			).toBe(true);
	});

	it('draws a pie with its title and legend into one SVG, and a PNG of it', async () => {
		rightClick(pieFigure());
		// Image, SVG and CSV.
		await expect.poll(() => downloadChoices().elements().length).toBe(3);
		await closeMenu();
		const svg = chartSvg(pieFigure())!;
		const words = [...svg.querySelectorAll(':scope > text')].map(
			(t) => t.textContent
		);
		const names = [...pieFigure().querySelectorAll('.name')].map((n) =>
			n.textContent?.trim()
		);
		expect(words[0]).toBe(
			pieFigure().querySelector('.chart-title')?.textContent?.trim()
		);
		for (const name of names)
			expect(words.some((w) => w?.startsWith(name))).toBe(true);
		expect(svg.querySelector(':scope > svg path')).toBeTruthy();
		const png = await svgPng(svg);
		expect(png.type).toBe('image/png');
		expect(png.size).toBeGreaterThan(1000);
	});

	it('a finger dragging over the chart shows nothing; a mouse hovering does', async () => {
		const slice = document.querySelector('figure.au-pie .slice')!;
		pointer(slice, 'pointermove', 'touch');
		expect(pieTip()).toBeUndefined();
		pointer(slice, 'pointermove', 'mouse');
		await expect.poll(pieTip).toBeTruthy();
		pointer(slice, 'pointerleave', 'mouse');
		await expect.poll(pieTip).toBeUndefined();
	});

	it('a tap shows a tooltip and keeps it after the finger lifts, until a tap elsewhere', async () => {
		const [first, second] = document.querySelectorAll('figure.au-pie .slice');
		pointer(first, 'pointerdown', 'touch');
		pointer(first, 'pointerleave', 'touch');
		await expect.poll(pieTip).toBeTruthy();
		const firstTip = pieTip();
		pointer(second, 'pointerdown', 'touch');
		await expect.poll(pieTip).not.toBe(firstTip);
		pointer(document.body, 'pointerdown', 'touch');
		await expect.poll(pieTip).toBeUndefined();
	});

	// Switches the chart to bars and groups by another column: last.
	it('a pie by channel: toolbar, slices, tooltip; switching to bars', async () => {
		await expect.element(groupedBy()).toHaveDisplayValue('Channel');
		expect(groups('channel')).toBe(3);
		const slices = document.querySelectorAll('figure.au-pie svg .slice');
		expect(slices).toHaveLength(3);
		expect(
			[...document.querySelectorAll('figure.au-pie li')].map((li) =>
				li.textContent?.replace(/\s+/g, ' ').trim()
			)
		).toEqual([
			'Online €22,266.93 52%',
			'Store €13,345.21 31%',
			'Partner €7,368.90 17%'
		]);
		await userEvent.hover(slices[0]);
		expect(pieTip()).toBe('Online €22,266.93 · 52%');
		expect(
			document.querySelectorAll('figure.au-pie svg .slice.dim')
		).toHaveLength(2);

		// Sums are the group's own calculation: marked, as ∑. The count is in the items cell, not a column.
		const calculated = [...document.querySelectorAll('thead th')]
			.filter((th) =>
				th.querySelector(`.au-derived[aria-label="${t('table.calculated')}"]`)
			)
			.map((th) => th.textContent?.trim());
		expect(calculated).toEqual([
			t('table.sumOf', { column: 'Units' }),
			t('table.sumOf', { column: 'Revenue' })
		]);
		// Each sum's sign shows as the totals row's icon; the heading's text keeps the character.
		expect(
			[...document.querySelectorAll('thead .au-th-sort .sr-only + .line-icon')]
				.length
		).toBe(2);

		await page
			.getByRole('combobox', { name: t('common.chart'), exact: true })
			.selectOptions(t('group.bar'));
		expect(document.querySelectorAll('figure.au-pie')).toHaveLength(0);
		expect(document.querySelectorAll('figure.au-bars')).toHaveLength(1);

		await groupedBy().selectOptions('Product');
		await expect.poll(() => groups('product')).toBe(6);
	});
});

describe('a column named as a sum, shown under each row', () => {
	it('has the sum’s icon in its label there too', async () => {
		const rows = [
			{ team: 'x', total: 5, note: 'a' },
			{ team: 'y', total: 2, note: 'b' }
		];
		await show(
			rows,
			auiOf(
				JSON.stringify({
					total: { label: '∑ Amount', detail: true },
					note: { detail: true }
				})
			)
		);
		await expect
			.poll(() => document.querySelector('.details .sr-only + .line-icon'))
			.toBeTruthy();
		expect(document.querySelector('.details')!.textContent).toContain(
			'∑ Amount'
		);
	});
});

describe('a grouped table that is all a host’s pane shows', () => {
	it('keeps its controls and chart as far from the edges as a flat table’s toolbar', async () => {
		const rows = Array.from({ length: 12 }, (_, i) => ({
			team: i % 2 ? 'x' : 'y',
			total: i
		}));
		await renderView(Preview, {
			value: rows,
			auiOptions: auiOf(
				JSON.stringify({
					$: { groupBy: 'team', chart: 'bar', measure: 'total' },
					total: { aggregate: 'sum' }
				})
			),
			class: 'fills'
		});
		const left = (selector: string) => {
			const root = document.querySelector('.au-root')!;
			const at = document.querySelector(selector)!;
			return Math.round(
				at.getBoundingClientRect().left - root.getBoundingClientRect().left
			);
		};
		await expect
			.poll(() => document.querySelector('figure.au-bars .chart-title'))
			.toBeTruthy();
		expect(left('.au-table-toolbar button')).toBe(8);
		expect(left('.au-grouped label')).toBe(8);
		expect(left('figure.au-bars .chart-title')).toBe(8);
		// The table itself runs edge to edge with no frame, which would double the pane's own line.
		const frame = (el: Element) => getComputedStyle(el).borderLeftWidth;
		expect(left('.au-table-box > table')).toBe(0);
		expect(frame(document.querySelector('.au-table-box')!)).toBe('0px');
		// A group's items, a table inside the table, keep theirs.
		await page
			.getByRole('button', { name: /6 items/ })
			.first()
			.click();
		await expect
			.poll(() => document.querySelector('.au-table-box .au-table-box'))
			.toBeTruthy();
		expect(frame(document.querySelector('.au-table-box .au-table-box')!)).toBe(
			'1px'
		);
	});
});

describe('a sum named in a drop-down, a menu and the side panel', () => {
	it('shows its icon in each, the character kept in the text and the accessible name', async () => {
		const rows = Array.from({ length: 12 }, (_, i) => ({
			team: i % 2 ? 'x' : 'y',
			total: i
		}));
		await show(
			rows,
			auiOf(
				JSON.stringify({
					$: { groupBy: 'team', chart: 'bar', measure: 'total' },
					total: { aggregate: 'sum' }
				})
			)
		);
		const sum = t('table.sumOf', { column: 'Total' });
		const iconIn = (el: Element | null | undefined) =>
			el?.querySelector('.sr-only + .line-icon');

		const measure = page
			.getByRole('combobox', { name: t('group.chartMeasure') })
			.element() as HTMLSelectElement;
		// The closed control and the option in its list.
		await expect
			.poll(() => iconIn(measure.querySelector('selectedcontent')))
			.toBeTruthy();
		const option = [...measure.options].find((o) => o.value === 'total')!;
		expect(iconIn(option)).toBeTruthy();
		expect(option.text.trim()).toBe(sum);
		// The closed control follows the option picked, by its name as before.
		const chosen = () =>
			measure.querySelector('selectedcontent')!.textContent.trim();
		const picker = page.getByRole('combobox', {
			name: t('group.chartMeasure')
		});
		await picker.selectOptions(t('aggregate.count'));
		await expect.poll(chosen).toBe(t('aggregate.count'));
		await picker.selectOptions(sum);
		await expect.poll(chosen).toBe(sum);
		expect(iconIn(measure.querySelector('selectedcontent'))).toBeTruthy();

		// The column's menu: its heading.
		await openHeadingMenu(sum);
		const menu = document.querySelector('[role=menu]')!;
		expect(iconIn(menu.querySelector('.title-text'))).toBeTruthy();
		await page
			.getByRole('menuitemradio', { name: t('common.settings') })
			.click();

		// The side panel: the column's line in its list, which its settings open under.
		await expect
			.poll(() => document.querySelector('.au-column-settings'))
			.toBeTruthy();
		const line = document
			.querySelector('.au-column-settings')!
			.closest('li')!
			.querySelector('.pick');
		expect(iconIn(line)).toBeTruthy();
		await expect
			.element(page.getByRole('button', { name: sum, exact: true }).last())
			.toBeVisible();
	});
});

describe('the line chart example', () => {
	renderOnce(async () => {
		await show(line, auiOf(lineOptions));
		await expect
			.poll(() => document.querySelectorAll('figure.au-line polyline').length)
			.toBe(3);
	});
	const plot = () =>
		document.querySelector<HTMLElement>('figure.au-line [role=presentation]')!;
	const lineTip = () => tooltip('.au-line');

	it('a line per series over time; hovering a period lists each series there', async () => {
		expect(document.querySelectorAll('figure.au-line li')).toHaveLength(3);
		await userEvent.hover(plot());
		await expect
			.poll(lineTip)
			.toMatch(/Organic search · [\d,]+ Paid ads · [\d,]+ Social · [\d,]+$/);
		await userEvent.unhover(plot());
		await expect.poll(lineTip).toBeFalsy();
	});

	it('a tap on the line chart keeps its tooltip after the finger lifts, until a tap elsewhere', async () => {
		pointer(plot(), 'pointerdown', 'touch');
		pointer(plot(), 'pointerleave', 'touch');
		await expect.poll(lineTip).toBeTruthy();
		pointer(document.body, 'pointerdown', 'touch');
		await expect.poll(lineTip).toBeFalsy();
	});
});

describe('the treemap example', () => {
	renderOnce(async () => {
		await show(treemap, auiOf(treemapOptions));
		await expect
			.poll(() => document.querySelectorAll('figure.au-treemap .cell').length)
			.toBeGreaterThan(0);
	});
	const figure = () =>
		document.querySelector<HTMLElement>('figure.au-treemap')!;
	const cells = () => [...figure().querySelectorAll('.cell')];
	const area = (g: Element) => {
		const r = g.querySelector('rect')!;
		return Number(r.getAttribute('width')) * Number(r.getAttribute('height'));
	};
	const services = new Set(treemap.map((r) => r.service));

	it('a rectangle per group, every one of them, the biggest first and largest', async () => {
		expect(cells()).toHaveLength(services.size);
		const areas = cells().map(area);
		expect(areas.every((a) => a > 0)).toBe(true);
		expect(areas[0]).toBe(Math.max(...areas));
		expect(cells()[0].querySelector('.name')?.textContent).toBe('Compute');
		// The smallest is too small for words; its name is on hover.
		expect(cells().at(-1)!.querySelector('.name')).toBeNull();
		expect(figure().querySelector('.chart-title')?.textContent?.trim()).toBe(
			'∑ Cost by service'
		);
	});

	it('hovering a rectangle names its group, its amount and its share', async () => {
		await userEvent.hover(cells()[0].querySelector('rect')!);
		await expect
			.poll(() => tooltip('.au-treemap'))
			.toMatch(/^Compute \$[\d,.]+ · \d+%$/);
		await userEvent.unhover(cells()[0].querySelector('rect')!);
	});

	it('copies as an image, an SVG or CSV, like the other charts', async () => {
		rightClick(figure());
		await expect.poll(() => downloadChoices().elements().length).toBe(3);
		await userEvent.keyboard('{Escape}');
		const svg = chartSvg(figure())!;
		expect(svg.querySelectorAll('rect').length).toBeGreaterThanOrEqual(
			services.size
		);
	});
});

describe('a pie with too many groups', () => {
	it('offers the treemap, which shows every group', async () => {
		// Thirty stores of about the same size: folded, "Other" would hold most of the pie.
		const rows = Array.from({ length: 30 }, (_, i) => ({
			store: `Store ${i + 1}`,
			sales: 100 + i
		}));
		await show(
			rows,
			auiOf(
				JSON.stringify({
					sales: { aggregate: 'sum' },
					$: {
						groupBy: 'store',
						chart: 'pie',
						measure: 'sales'
					}
				})
			)
		);
		await page.getByRole('button', { name: t('chart.pieShowTreemap') }).click();
		await expect
			.poll(() => document.querySelectorAll('figure.au-treemap .cell').length)
			.toBe(30);
		await expect
			.element(
				page.getByRole('combobox', { name: t('common.chart'), exact: true })
			)
			.toHaveValue('treemap');
	});
});

describe('a line chart split by a column', () => {
	it('draws a series that sums below zero where it falls, not at zero', async () => {
		await show(
			salesWithRefunds,
			auiOf(
				JSON.stringify({
					$: {
						groupBy: 'date',
						period: 'month',
						chart: 'line',
						measure: 'amount',
						split: 'channel'
					}
				})
			)
		);
		const plot = () =>
			document.querySelector<HTMLElement>(
				'figure.au-line [role=presentation]'
			)!;
		await expect.poll(plot).toBeTruthy();
		// The middle period, February: its refunds net −5.
		await userEvent.hover(plot());
		await expect.poll(() => tooltip('.au-line')).toMatch(/Refunds · [−-]5$/);
		await userEvent.unhover(plot());
	});
});

describe('clicking a grouped chart filters the table to its rows', () => {
	const orders = [
		{ id: 1, channel: 'Online', region: 'EU', amount: 10 },
		{ id: 2, channel: 'Online', region: 'US', amount: 20 },
		{ id: 3, channel: 'Store', region: 'EU', amount: 5 }
	];

	async function clickOrderChart(
		options: Record<string, unknown>,
		figureSelector: string,
		itemSelector: string,
		index: number,
		expectedCount: number
	) {
		await show(orders, auiOf(JSON.stringify({ $: options })));
		await expect
			.poll(() => document.querySelectorAll(itemSelector).length)
			.toBe(expectedCount);
		document
			.querySelectorAll<Element>(itemSelector)
			[index].dispatchEvent(new MouseEvent('click', { bubbles: true }));
		await expect.poll(() => document.querySelector(figureSelector)).toBeNull();
		await expect
			.poll(() => document.querySelectorAll('tbody tr').length)
			.toBe(1);
	}

	it.each([
		['bar', 'figure.au-bars', 'figure.au-bars .seg', 1, 2, 'Store'],
		['pie', 'figure.au-pie', 'figure.au-pie svg .slice', 1, 2, 'Store'],
		['treemap', 'figure.au-treemap', 'figure.au-treemap .cell', 1, 2, 'Store']
	])(
		'a click on a %s item filters to that group and ungroups',
		async (chart, fig, item, idx, count, text) => {
			await clickOrderChart(
				{ groupBy: 'channel', chart },
				fig,
				item,
				idx,
				count
			);
			expect(document.querySelector('tbody tr')?.textContent).toContain(text);
		}
	);

	it('a click on a split bar segment filters by both group and split', async () => {
		await clickOrderChart(
			{ groupBy: 'channel', chart: 'bar', split: 'region' },
			'figure.au-bars',
			'figure.au-bars .seg',
			0,
			3
		);
		const row = document.querySelector('tbody tr')?.textContent ?? '';
		expect(row).toContain('Online');
		expect(row).toContain('EU');
	});

	it('a click on the bar of no date keeps every row counted there, text that is no date too', async () => {
		const dates = ['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08'];
		const rows = [...dates, '2026-02-01', 'to be set', ''].map((date, id) => ({
			id,
			date
		}));
		const options = { groupBy: 'date', period: 'month', chart: 'bar' };
		await show(rows, auiOf(JSON.stringify({ $: options })));
		const bars = () => document.querySelectorAll('figure.au-bars .seg');
		await expect.poll(() => bars().length).toBe(3);
		// The group says what is true of both, in the table and under its bar.
		const none = t('group.noDate');
		expect(
			bodyRows().at(-1)?.querySelector('[data-key="date"]')?.textContent?.trim()
		).toBe(none);
		expect(document.querySelector('figure.au-bars')?.textContent).toContain(
			none
		);
		bars()[2].dispatchEvent(new MouseEvent('click', { bubbles: true }));
		await expect
			.poll(() => document.querySelector('figure.au-bars'))
			.toBeNull();
		await expect
			.poll(() => document.querySelectorAll('tbody tr').length)
			.toBe(2);
	});

	it('a click on a date-bucketed line chart filters to that period and ungroups', async () => {
		const refundsLine = {
			groupBy: 'date',
			period: 'month',
			chart: 'line',
			measure: 'amount',
			split: 'channel'
		};
		await show(salesWithRefunds, auiOf(JSON.stringify({ $: refundsLine })));
		const plot = () =>
			document.querySelector<HTMLElement>(
				'figure.au-line [role=presentation]'
			)!;
		await expect.poll(plot).toBeTruthy();
		const r = plot().getBoundingClientRect();
		// Click the right edge (March, the 3rd of 3 periods: 2 rows).
		plot().dispatchEvent(
			new MouseEvent('click', {
				bubbles: true,
				clientX: r.right - 2,
				clientY: r.top + r.height / 2
			})
		);
		await expect
			.poll(() => document.querySelector('figure.au-line'))
			.toBeNull();
		await expect
			.poll(() => document.querySelectorAll('tbody tr').length)
			.toBe(2);
	});
});
