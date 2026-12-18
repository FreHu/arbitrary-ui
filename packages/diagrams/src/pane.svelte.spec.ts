import { describe, expect, it } from 'vitest';
import { diagramName, drawnDiagram, showMermaid } from './diagram-page-testing';

/** Writes a flowchart of `n` steps in a row, left to right: far wider than the column. */
const chain = (n: number) =>
	`flowchart LR\n${Array.from(
		{ length: n - 1 },
		(_, i) => `  S${i}[Step ${i}] --> S${i + 1}[Step ${i + 1}]`
	).join('\n')}`;

/** Finds how much the page scales the diagram down from its own size. */
const scaleOf = (svg: SVGSVGElement) =>
	svg.getBoundingClientRect().width / Number(svg.getAttribute('width'));
const paneOf = (svg: SVGSVGElement) =>
	svg.closest('.au-diagram')!.querySelector<HTMLElement>('.pane')!;

/** Turns the wheel over the middle of `pane`, and tells whether the page was kept from scrolling. */
function wheel(pane: HTMLElement, init: WheelEventInit) {
	const r = pane.getBoundingClientRect();
	const e = new WheelEvent('wheel', {
		bubbles: true,
		cancelable: true,
		clientX: r.left + r.width / 2,
		clientY: r.top + r.height / 2,
		...init
	});
	pane.dispatchEvent(e);
	return e.defaultPrevented;
}

describe('Diagram pane', () => {
	showMermaid(chain(30), 'flowchart LR\n  A[One] --> B[Two]');
	const wide = () => drawnDiagram(diagramName('diagrams.flowchart', 30));

	it('a diagram too wide for the column gets a pane, its text at a size that can be read', async () => {
		const svg = await wide();
		expect(svg.closest('.au-diagram')!.classList).toContain('paned');
		expect(paneOf(svg).getAttribute('role')).toBe('application');
		await expect.poll(() => scaleOf(svg)).toBeCloseTo(0.6, 2);
	});

	it('the plain wheel scrolls the page, the diagram keeps its size', async () => {
		const svg = await wide();
		await expect.poll(() => scaleOf(svg)).toBeCloseTo(0.6, 2);
		expect(wheel(paneOf(svg), { deltaY: 200 })).toBe(false);
		expect(scaleOf(svg)).toBeCloseTo(0.6, 2);
	});

	it('Ctrl+wheel zooms the diagram, and 0 fits it again', async () => {
		const svg = await wide();
		const pane = paneOf(svg);
		expect(wheel(pane, { deltaY: -200, ctrlKey: true })).toBe(true);
		await expect.poll(() => scaleOf(svg)).toBeGreaterThan(0.8);
		pane.dispatchEvent(
			new KeyboardEvent('keydown', {
				key: '0',
				bubbles: true,
				cancelable: true
			})
		);
		await expect.poll(() => scaleOf(svg)).toBeCloseTo(0.6, 2);
	});

	it('a diagram that fits the column gets no pane', async () => {
		const svg = await drawnDiagram(diagramName('diagrams.flowchart', 2));
		expect(svg.closest('.au-diagram')!.classList).not.toContain('paned');
		expect(paneOf(svg).getAttribute('role')).toBeNull();
		expect(scaleOf(svg)).toBeCloseTo(1, 2);
	});
});
