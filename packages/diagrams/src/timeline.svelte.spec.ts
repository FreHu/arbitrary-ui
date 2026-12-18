import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { svgFile } from '@arbitrary-ui/viewer/render/charts/svg-file';
import {
	renderOnce,
	showMarkdown,
	withPlugin
} from '@arbitrary-ui/viewer/render/table-testing';
import { drawnDiagram, fence, showCodeOf } from './diagram-page-testing';
import { t } from './i18n/index';
import { diagrams } from './viewer';

withPlugin(diagrams);

const label = (n: number) => t('diagrams.timeline', { count: n, n: String(n) });

/** Returns a drawn box's text, its lines one space apart. */
const linesOf = (el: Element) =>
	[...el.querySelectorAll('tspan')].map((s) => s.textContent?.trim()).join(' ');

describe('Mermaid timelines', () => {
	renderOnce(() =>
		showMarkdown(
			[
				fence(
					'timeline\n  title Warehouse moves\n  section Lease\n    2024 : Lease signed : Keys handed over\n  section Build-out\n    2025 : Zone C added<br>for returns\n         : Racking bought for the new zone, delivered in three parts\n    2026 : Scanners replaced'
				),
				fence('timeline\n  2024 : Lease signed\n  2025 : Zone C added'),
				fence('timeline\n  10:30 : Standup')
			].join('\n')
		)
	);

	it('draw periods left to right, events under each, sections banded in their colors', async () => {
		const svg = await drawnDiagram(label(3));
		const periods = [...svg.querySelectorAll('.period')];
		expect(
			periods.map((p) => linesOf(p.querySelector('.period-label')!))
		).toEqual(['2024', '2025', '2026']);
		expect(
			periods.map((p) => [...p.querySelectorAll('.event')].map(linesOf))
		).toEqual([
			['Lease signed', 'Keys handed over'],
			[
				'Zone C added for returns',
				'Racking bought for the new zone, delivered in three parts'
			],
			['Scanners replaced']
		]);
		expect([...svg.querySelectorAll('.band')].map(linesOf)).toEqual([
			'Lease',
			'Build-out'
		]);

		// Left to right on one row, each event under the line, under the one before.
		const box = (el: Element) =>
			el.querySelector('rect')!.getBoundingClientRect();
		const boxes = periods.map(box);
		for (const [i, b] of boxes.slice(1).entries()) {
			expect(b.left).toBeGreaterThan(boxes[i].right);
			expect(b.top).toBe(boxes[i].top);
		}
		const axis = svg.querySelector('.axis')!.getBoundingClientRect();
		const events = [...periods[1].querySelectorAll('.event')];
		expect(box(events[0]).top).toBeGreaterThan(axis.bottom);
		expect(box(events[1]).top).toBeGreaterThan(box(events[0]).bottom);
		// The long event wraps to the column, its text inside its box.
		expect(events[1].querySelectorAll('tspan').length).toBeGreaterThan(1);
		const text = events[1].querySelector('text')!.getBoundingClientRect();
		expect(text.left).toBeGreaterThanOrEqual(box(events[1]).left);
		expect(text.right).toBeLessThanOrEqual(box(events[1]).right);

		// A section's periods share its color; the next section has another.
		const stroke = (el: Element) =>
			getComputedStyle(el.querySelector('rect')!).stroke;
		expect(stroke(periods[1])).toBe(stroke(periods[2]));
		expect(stroke(periods[0])).not.toBe(stroke(periods[1]));

		// The text stays text in the SVG taken along; the menu shows the code.
		expect(svgFile(svg)).toContain('Scanners replaced');
		await showCodeOf(svg);
	});

	it('give each period a color of its own when there are no sections', async () => {
		const svg = await drawnDiagram(label(2));
		expect(svg.querySelectorAll('.band')).toHaveLength(0);
		const [a, b] = [...svg.querySelectorAll('.period-box')];
		expect(getComputedStyle(a).stroke).not.toBe(getComputedStyle(b).stroke);
	});

	it('leave a period with a colon in it as code, as Mermaid can’t read it', async () => {
		const code = page.getByText(/10:30 : Standup/);
		await expect.element(code).toBeVisible();
		expect(code.element().closest('figure')!.hasAttribute('data-drawn')).toBe(
			false
		);
	});
});
