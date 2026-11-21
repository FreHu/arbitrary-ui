import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import {
	renderOnce,
	showMarkdown,
	withPlugin
} from '@arbitrary-ui/viewer/render/table-testing';
import { svgFile } from '@arbitrary-ui/viewer/render/svg-file';
import { diagrams } from './viewer';

withPlugin(diagrams);

const fence = (code: string) => `\`\`\`mermaid\n${code}\n\`\`\`\n`;

/** Closes the open menu, so the next test's menu is the only one on the page. */
async function closeMenu() {
	await userEvent.keyboard('{Escape}');
	await expect.element(page.getByRole('menu')).not.toBeInTheDocument();
}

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
	await page.getByRole('menuitemcheckbox', { name: 'Show the code' }).click();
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
				fence('classDiagram\n  A <|-- B')
			].join('\n')
		)
	);

	it('draw: each node’s text in its shape, edges with their labels, none overlapping', async () => {
		const chart = page.getByRole('img', { name: 'Flowchart · 5 steps' });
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
		const chart = page.getByRole('img', { name: 'State diagram · 4 states' });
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
			name: 'Chart: North: Web 3, Phone 2, Target 4; South: Web 5, Phone 4, Target 4'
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
		expect(figure.textContent).toContain('Mermaid diagram');
		expect(figure.hasAttribute('data-drawn')).toBe(false);
	});

	it('draw a sequence diagram: lifelines, messages in order, a note, a block, numbers on request', async () => {
		const chart = page.getByRole('img', {
			name: 'Sequence diagram · 2 participants'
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
			.getByRole('menuitemcheckbox', { name: 'Number the messages' })
			.click();
		await expect
			.poll(() =>
				[...svg.querySelectorAll('.number-text')].map((n) => n.textContent)
			)
			.toEqual(['1', '2', '3']);
		await closeMenu();
	});

	it('lay out again from the right-click menu: the other way, without labels, with the code', async () => {
		const chart = page.getByRole('img', { name: 'Flowchart · 3 steps' });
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
		await page.getByRole('menuitemradio', { name: 'Right' }).click();
		await expect.poll(() => size()[0] > size()[1]).toBe(true);

		await menu();
		await page
			.getByRole('menuitemcheckbox', { name: 'Labels on lines' })
			.click();
		await expect.poll(() => svg.querySelectorAll('.edge-label').length).toBe(0);
		await page.getByRole('menuitemcheckbox', { name: 'Show the code' }).click();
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

	it('draw an XY chart as one of the viewer’s bar charts: its bars as columns, its lines over them', async () => {
		const chart = page.getByRole('figure', {
			name: 'Orders per month: Jul: Series 1 740, Web 500, Phone 240; Aug: Series 1 810, Web 520, Phone 290; Sep: Series 1 905, Web 610, Phone 295'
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
		).toEqual(['Series 1', 'Web', 'Phone']);
		expect(
			[...figure.querySelectorAll('text.axis-title')].map((t) => t.textContent)
		).toEqual(['Orders', 'Month']);

		// Its menu: the code added to the picture and the CSV.
		await showCodeFrom(figure, (menu) =>
			expect(menu.textContent).toMatch(/Image.*CSV/)
		);
	});
});
