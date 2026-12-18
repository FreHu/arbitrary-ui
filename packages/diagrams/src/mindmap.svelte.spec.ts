import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import {
	renderOnce,
	showMarkdown,
	withPlugin
} from '@arbitrary-ui/viewer/render/table-testing';
import { svgFile } from '@arbitrary-ui/viewer/render/charts/svg-file';
import {
	drawnDiagram,
	fence,
	overlapping,
	showCodeOf
} from './diagram-page-testing';
import { t } from './i18n/index';
import { diagrams } from './viewer';

withPlugin(diagrams);

describe('Mermaid mind maps', () => {
	renderOnce(() =>
		showMarkdown(
			[
				fence(
					'mindmap\n  root((Warehouse))\n    Receiving\n      Count\n      Book in\n    Storage[Storage]\n      ::icon(fa fa-box)\n      Zones{{Zones}}\n      Racks)Racks(\n    Shipping(Shipping)\n      Carriers\n      Labels))Labels((\n    Returns\n      :::urgent\n      Refunds'
				),
				fence('mindmap\n  A\n    B\n  C')
			].join('\n')
		)
	);

	it('draw the root in the middle, branches either side in their own colors, each shape as written', async () => {
		const svg = await drawnDiagram(
			t('diagrams.mindmap', { count: 12, n: '12' })
		);
		const topics = [...svg.querySelectorAll<SVGGElement>('.node')];
		expect(topics).toHaveLength(12);
		const topic = (text: string) =>
			topics.find((n) => n.textContent?.trim() === text)!;
		const shapes = Object.fromEntries(
			[
				'Warehouse',
				'Storage',
				'Zones',
				'Racks',
				'Labels',
				'Shipping',
				'Count'
			].map((text) => [text, topic(text).classList[1]])
		);
		expect(shapes).toEqual({
			Warehouse: 'circle',
			Storage: 'square',
			Zones: 'hexagon',
			Racks: 'cloud',
			Labels: 'bang',
			Shipping: 'rounded',
			Count: 'default'
		});
		expect(svg.querySelectorAll('.link')).toHaveLength(11);

		// Branches either side of the root, no two topics overlapping.
		const middle = (el: Element) => {
			const r = el.getBoundingClientRect();
			return r.left + r.width / 2;
		};
		const sides = ['Receiving', 'Storage', 'Shipping', 'Returns'].map(
			(b) => middle(topic(b)) > middle(topic('Warehouse'))
		);
		expect(new Set(sides)).toEqual(new Set([true, false]));
		expect(overlapping(topics)).toEqual([]);

		// A branch's topics share its color; the next branch has another.
		const stroke = (text: string) =>
			getComputedStyle(topic(text).querySelector('.shape, .underline')!).stroke;
		expect(stroke('Racks')).toBe(stroke('Storage'));
		expect(stroke('Labels')).toBe(stroke('Shipping'));
		expect(stroke('Storage')).not.toBe(stroke('Shipping'));

		if (import.meta.env.VITE_SHOT) {
			const figure = svg.closest('figure')!;
			await page.screenshot({
				path: `${import.meta.env.VITE_SHOT}/mindmap-light.png`,
				element: figure
			});
			document.documentElement.dataset.colorScheme = 'dark';
			await page.screenshot({
				path: `${import.meta.env.VITE_SHOT}/mindmap-dark.png`,
				element: figure
			});
			delete document.documentElement.dataset.colorScheme;
		}

		// Its menu shows the code; as a file it keeps its colors.
		await showCodeOf(svg);
		expect(svgFile(svg)).toMatch(/<path[^>]*style="[^"]*stroke:rgb/);
	});

	it('leave a map with two roots as its code', async () => {
		const code = page.getByText(/mindmap\s+A\s+B\s+C/);
		await expect.element(code).toBeVisible();
		expect(code.element().closest('figure')!.hasAttribute('data-drawn')).toBe(
			false
		);
	});
});
