import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import {
	closeMenu,
	renderOnce,
	showMarkdown,
	withPlugin
} from '@arbitrary-ui/viewer/render/table-testing';
import { svgFile } from '@arbitrary-ui/viewer/render/charts/svg-file';
import { diagrams } from './viewer';
import { t } from './i18n/index';
import { t as appT } from '@arbitrary-ui/core/i18n/language.svelte';

withPlugin(diagrams);

const series1 = t('diagrams.series', { n: 1 });

const fence = (code: string) => `\`\`\`mermaid\n${code}\n\`\`\`\n`;

/** Right-click a drawn chart, look at its menu, and show the block's code under it. */
async function showCodeFrom(
	figure: HTMLElement,
	look: (menu: Element) => void = () => {}
) {
	figure.dispatchEvent(
		new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
	);
	const menu = page.getByRole('menu').first();
	await expect.element(menu).toBeVisible();
	look(menu.element());
	await page
		.getByRole('menuitemcheckbox', { name: t('diagrams.showCode') })
		.click();
	const pre = figure.closest('figure.au-fence')!.querySelector('pre')!;
	await expect.poll(() => pre.checkVisibility()).toBe(true);
	await closeMenu();
}

describe('Mermaid diagrams', () => {
	// Every block in one document, drawn once. Read-only tests first; each after them changes
	// only its own figure (a menu, the code shown).
	renderOnce(() =>
		showMarkdown(
			[
				fence(
					'flowchart LR\n  A[Order placed] --> B{Paid?}\n  B -- yes --> C[Pick]\n  B -- no --> D[Remind]\n  D --> B\n  subgraph Warehouse\n    C --> E[(Stock)]\n  end'
				),
				fence('flowchart TB\n  A[One] -->|first| B[Two]\n  B --> C[Three]'),
				fence(
					'sequenceDiagram\n  actor Customer\n  participant Shop\n  Customer->>+Shop: Place order\n  loop until paid\n    Shop-->>Customer: Reminder\n  end\n  Note over Shop: Retries three times\n  Shop-->>-Customer: Confirmation'
				),
				fence(
					'stateDiagram-v2\n  [*] --> Pending\n  Pending --> Split\n  state Split <<fork>>\n  Split --> Packing\n  Split --> Billing\n  state Packing {\n    [*] --> Pick\n    Pick --> [*]\n  }\n  Packing --> [*]\n  Billing --> [*]'
				),
				fence(
					'pie title Orders by channel\n  "Web" : 612\n  "Phone" : 140\n  "Marketplace" : 248'
				),
				fence(
					'quadrantChart\n  title Reach and engagement of campaigns\n  x-axis Low Reach --> High Reach\n  y-axis Low Engagement --> High Engagement\n  quadrant-1 We should expand\n  quadrant-2 Need to promote\n  quadrant-3 Re-evaluate\n  quadrant-4 May be improved\n  Campaign A: [0.3, 0.6]\n  Campaign B: [0.45, 0.23]\n  Campaign C: [0.57, 0.69] radius: 12'
				),
				fence(
					'xychart-beta\n  title Orders per month\n  x-axis Month [Jul, Aug, Sep]\n  y-axis "Orders" 0 --> 1200\n  bar [740, 810, 905]\n  line "Web" [500, 520, 610]\n  line "Phone" [240, 290, 295]'
				),
				fence(
					'xychart horizontal\n  x-axis [North, South]\n  bar "Web" [3, 5]\n  bar "Phone" [2, 4]\n  line "Target" [4, 4]'
				),
				fence(
					'quadrantChart\n  title Ideas to sort\n  quadrant-1 Build now\n  quadrant-2 Toys\n  quadrant-3 Drop\n  quadrant-4 Chores'
				),
				fence(
					'flowchart LR\n  accTitle: Returns route\n  accDescr {\n    A return is checked,\n    then refunded.\n  }\n  R[Return] --> F[Refund]'
				),
				fence(
					'pie\n  accTitle: Payment methods\n  accDescr: Cards take most orders.\n  "Card" : 8\n  "Cash" : 2'
				),
				fence(
					`pie title Visits by city\n${[
						'Oslo',
						'Bergen',
						'Turku',
						'Espoo',
						'Malmö',
						'Lund',
						'Aarhus',
						'Odense',
						'Tartu',
						'Riga',
						'Kaunas',
						'Vilnius'
					]
						.map((city) => `  "${city}" : 1`)
						.join('\n')}`
				),
				fence('classDiagram\n  A <|-- B')
			].join('\n')
		)
	);

	it('draw: each node’s text in its shape, edges with their labels, none overlapping', async () => {
		const chart = page.getByRole('img', {
			name: t('diagrams.flowchart', { count: 5, n: '5' })
		});
		await expect.element(chart).toBeVisible();
		const svg = chart.element() as SVGSVGElement;
		const nodes = [...svg.querySelectorAll<SVGGElement>('.node')];
		expect(nodes.map((n) => n.textContent?.trim())).toEqual([
			'Order placed',
			'Paid?',
			'Pick',
			'Remind',
			'Stock'
		]);
		expect(svg.querySelectorAll('.edge')).toHaveLength(5);
		expect(
			[...svg.querySelectorAll('.edge-label')].map((l) => l.textContent?.trim())
		).toEqual(['yes', 'no']);
		expect(svg.querySelector('.cluster')?.textContent?.trim()).toBe(
			'Warehouse'
		);
		// Laid out: no two nodes' boxes overlap.
		const boxes = nodes.map((n) => n.getBoundingClientRect());
		for (const [i, a] of boxes.entries())
			for (const b of boxes.slice(i + 1))
				expect(
					a.right <= b.left
						|| b.right <= a.left
						|| a.bottom <= b.top
						|| b.bottom <= a.top
				).toBe(true);
		// The code stays, hidden, for search and copying.
		const pre = svg.closest('figure')!.querySelector('pre')!;
		expect(pre.checkVisibility()).toBe(false);
	});

	it('draw a state diagram: start and end dots, a fork’s bar, a composite state framed', async () => {
		const chart = page.getByRole('img', {
			name: t('diagrams.states', { count: 4, n: '4' })
		});
		await expect.element(chart).toBeVisible();
		const svg = chart.element() as SVGSVGElement;
		expect(svg.querySelectorAll('.node.start')).toHaveLength(2);
		expect(svg.querySelectorAll('.node.end')).toHaveLength(2);
		expect(svg.querySelectorAll('.node.fork')).toHaveLength(1);
		expect(svg.querySelector('.cluster')?.textContent?.trim()).toBe('Packing');
		const pick = [...svg.querySelectorAll('.node')].find(
			(n) => n.textContent?.trim() === 'Pick'
		)!;
		const frame = svg.querySelector('.cluster rect')!.getBoundingClientRect();
		const box = pick.getBoundingClientRect();
		expect(box.left).toBeGreaterThan(frame.left);
		expect(box.right).toBeLessThan(frame.right);
	});

	it('draw a horizontal XY chart’s bars across, several side by side, a line down them', async () => {
		const chart = page.getByRole('figure', {
			name: `${t('diagrams.xyChart')}: North: Web 3, Phone 2, Target 4; South: Web 5, Phone 4, Target 4`
		});
		await expect.element(chart).toBeVisible();
		const [northWeb, northPhone, southWeb] = [
			...chart.element().querySelectorAll('rect.seg')
		].map((c) => c.getBoundingClientRect());
		expect(northPhone.top).toBeGreaterThanOrEqual(northWeb.bottom);
		expect(southWeb.top).toBeGreaterThan(northPhone.bottom);
		expect(southWeb.width).toBeGreaterThan(northWeb.width);
		const line = chart.element().querySelector('polyline')!;
		const [a, b] = [...line.points];
		expect(a.x).toBeCloseTo(b.x, 3);
		expect(b.y).toBeGreaterThan(a.y);
	});

	it('leave a diagram it doesn’t draw as its code, under its caption', async () => {
		const code = page.getByText(/classDiagram/);
		await expect.element(code).toBeVisible();
		const figure = code.element().closest('figure')!;
		expect(figure.textContent).toContain(
			appT('value.markdownFence', { lang: 'mermaid' })
		);
		expect(figure.hasAttribute('data-drawn')).toBe(false);
	});

	it('draw a sequence diagram: lifelines, messages in order, a note, a block, numbers on request', async () => {
		const chart = page.getByRole('img', {
			name: t('diagrams.sequence', { count: 2, n: '2' })
		});
		await expect.element(chart).toBeVisible();
		const svg = chart.element() as SVGSVGElement;
		const messages = [...svg.querySelectorAll('.message')];
		expect(messages.map((m) => m.textContent?.trim())).toEqual([
			'Place order',
			'Reminder',
			'Confirmation'
		]);
		const ys = messages.map((m) => m.getBoundingClientRect().top);
		expect(ys).toEqual([...ys].sort((a, b) => a - b));
		expect(svg.querySelectorAll('.lifeline')).toHaveLength(2);
		expect(svg.querySelector('.block.loop')?.textContent).toContain(
			'[until paid]'
		);
		expect(svg.querySelectorAll('.activation')).toHaveLength(1);
		expect(svg.querySelector('.actor')).not.toBeNull();

		svg.dispatchEvent(
			new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
		);
		await page
			.getByRole('menuitemcheckbox', { name: t('diagrams.numbered') })
			.click();
		await expect
			.poll(() =>
				[...svg.querySelectorAll('.number-text')].map((n) => n.textContent)
			)
			.toEqual(['1', '2', '3']);
		await closeMenu();
	});

	it('lay out again from the right-click menu: the other way, without labels, with the code', async () => {
		const chart = page.getByRole('img', {
			name: t('diagrams.flowchart', { count: 3, n: '3' })
		});
		await expect.element(chart).toBeVisible();
		const svg = chart.element() as SVGSVGElement;
		const size = () => [svg.width.baseVal.value, svg.height.baseVal.value];
		const [w, h] = size();
		expect(h).toBeGreaterThan(w);

		const menu = async () => {
			svg.dispatchEvent(
				new MouseEvent('contextmenu', {
					bubbles: true,
					cancelable: true,
					clientX: 20,
					clientY: 20
				})
			);
			await expect.element(page.getByRole('menu')).toBeVisible();
		};
		await menu();
		await page
			.getByRole('menuitemradio', {
				name: t('diagrams.towards', { direction: 'LR' })
			})
			.click();
		await expect.poll(() => size()[0] > size()[1]).toBe(true);

		await menu();
		await page
			.getByRole('menuitemcheckbox', { name: t('diagrams.lineLabels') })
			.click();
		await expect.poll(() => svg.querySelectorAll('.edge-label').length).toBe(0);
		await page
			.getByRole('menuitemcheckbox', { name: t('diagrams.showCode') })
			.click();
		const pre = svg.closest('figure')!.querySelector('pre')!;
		await expect.poll(() => pre.checkVisibility()).toBe(true);
		await closeMenu();

		// As a file, it keeps the look the page's stylesheet gave it.
		const file = svgFile(svg);
		expect(file).toContain('xmlns="http://www.w3.org/2000/svg"');
		expect(file).not.toContain('class=');
		expect(file).toMatch(/<rect[^>]*style="fill:rgb/);
	});

	it('draw a pie as the viewer’s own pie chart, its menu with the code added', async () => {
		await expect.element(page.getByText('Orders by channel')).toBeVisible();
		// The viewer's pie, inside the block's own figure.
		const figure = page
			.getByText('Orders by channel')
			.element()
			.closest<HTMLElement>('figure.au-pie')!;
		expect(
			[...figure.querySelectorAll('.value')].map((v) => v.textContent)
		).toEqual(['612', '140', '248']);
		await showCodeFrom(figure);
	});

	it('draw a pie with more slices than colors, the smallest folded into “Other”', async () => {
		// Five of twelve equal slices fold: an "Other" past a quarter, which a table's pie refuses.
		const title = page.getByText('Visits by city');
		await expect.element(title).toBeVisible();
		const figure = title.element().closest<HTMLElement>('figure.au-pie')!;
		const names = [...figure.querySelectorAll('.name')].map((n) =>
			n.textContent?.trim()
		);
		expect(names).toHaveLength(8);
		expect(names.at(-1)).toBe(appT('group.other', { count: 5 }));
		expect(figure.querySelectorAll('path.slice')).toHaveLength(8);
	});

	it('draw a quadrant chart as Mermaid does, in the viewer’s own: quarters and points named, axes by their ends, no numbers', async () => {
		const title = page.getByText('Reach and engagement of campaigns');
		await expect.element(title).toBeVisible();
		const figure = title.element().closest<HTMLElement>('figure.au-scatter')!;
		expect(
			[...figure.querySelectorAll('.au-quadrant')].map((q) => q.textContent)
		).toEqual([
			'We should expand',
			'Need to promote',
			'Re-evaluate',
			'May be improved'
		]);
		await expect
			.poll(() =>
				[...figure.querySelectorAll('text.point-name')]
					.filter((t) => t.getAttribute('visibility') !== 'hidden')
					.map((t) => t.textContent)
					.sort()
			)
			.toEqual(['Campaign A', 'Campaign B', 'Campaign C']);
		// Each axis's ends under (beside) its halves, as Mermaid draws them; its 0–1 positions not shown.
		expect(
			[...figure.querySelectorAll('text.end')].map((e) => e.textContent)
		).toEqual(['Low Reach', 'High Reach', 'Low Engagement', 'High Engagement']);
		expect(figure.querySelectorAll('text.tick')).toHaveLength(0);
		expect(figure.textContent).not.toContain('correlation');
		// No column to plot against: the scatter's choice of one isn't offered.
		expect(figure.querySelector('select')).toBeNull();
		await showCodeFrom(figure);
	});

	it('draw a quadrant chart with no points yet as Mermaid does: each quarter’s name in its middle', async () => {
		const title = page.getByText('Ideas to sort');
		await expect.element(title).toBeVisible();
		const figure = title.element().closest<HTMLElement>('figure.au-scatter')!;
		const center = (e: Element) => {
			const r = e.getBoundingClientRect();
			return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
		};
		const quarters = [...figure.querySelectorAll('rect.quarter')].map(center);
		const names = [...figure.querySelectorAll('.au-quadrant')];
		expect(names.map((n) => n.textContent?.trim())).toEqual([
			'Build now',
			'Toys',
			'Drop',
			'Chores'
		]);
		// Drawn top left, top right, bottom left, bottom right; named top right first, as Mermaid counts.
		const order = [1, 0, 2, 3];
		for (const [q, name] of names.entries()) {
			const at = center(name);
			const quarter = quarters[order[q]];
			expect(Math.abs(at.x - quarter.x)).toBeLessThan(2);
			expect(Math.abs(at.y - quarter.y)).toBeLessThan(4);
		}
	});

	it('name and describe a diagram for screen readers as its accTitle and accDescr say', async () => {
		const route = page.getByRole('img', { name: 'Returns route' });
		await expect.element(route).toBeVisible();
		expect(route.element().querySelector('desc')?.textContent).toBe(
			'A return is checked, then refunded.'
		);
		// Its lines aren't read as steps.
		expect(route.element().querySelectorAll('.node')).toHaveLength(2);
		const pie = page.getByRole('img', { name: 'Payment methods' });
		await expect.element(pie).toBeVisible();
		expect(pie.element().querySelector('desc')?.textContent).toBe(
			'Cards take most orders.'
		);
	});

	it('draw an XY chart as one of the viewer’s bar charts: its bars as columns, its lines over them', async () => {
		const chart = page.getByRole('figure', {
			name: `Orders per month: Jul: ${series1} 740, Web 500, Phone 240; Aug: ${series1} 810, Web 520, Phone 290; Sep: ${series1} 905, Web 610, Phone 295`
		});
		await expect.element(chart).toBeVisible();
		const figure = chart.element() as HTMLElement;
		// One chart for the block: the lines drawn over its bars.
		expect(
			figure
				.closest('figure.au-fence')!
				.querySelectorAll('figure.au-bars, figure.au-line')
		).toHaveLength(1);
		const columns = [...figure.querySelectorAll<SVGRectElement>('rect.seg')];
		expect(columns).toHaveLength(3);
		// Columns: as tall as their values on the range 0 to 1200, side by side.
		const [jul, , sep] = columns.map((c) => c.getBoundingClientRect());
		expect(sep.height).toBeGreaterThan(jul.height);
		expect(sep.left).toBeGreaterThan(jul.right);
		expect(jul.height).toBeCloseTo((192 * 740) / 1200, 0);
		expect(figure.querySelectorAll('polyline')).toHaveLength(2);
		expect(
			[...figure.querySelectorAll('.legend-item')].map((l) =>
				l.textContent?.trim()
			)
		).toEqual([series1, 'Web', 'Phone']);
		expect(
			[...figure.querySelectorAll('text.axis-title')].map((t) => t.textContent)
		).toEqual(['Orders', 'Month']);

		// Its menu: the code added to the picture and the CSV.
		await showCodeFrom(figure, (menu) =>
			expect(menu.textContent).toMatch(/Image.*CSV/)
		);
	});
});
