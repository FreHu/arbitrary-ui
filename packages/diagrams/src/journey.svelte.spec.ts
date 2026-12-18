import { describe, expect, it } from 'vitest';
import {
	diagramName,
	drawnDiagram,
	expectLeftAsCode,
	showHiddenCodeOf,
	showMermaid,
	svgFileOf
} from './diagram-page-testing';

describe('Mermaid user journeys', () => {
	showMermaid(
		'journey\n  title Returning a parcel\n  section Online\n    Find the returns page: 3: Customer\n    Print the label: 2: Customer, Shop\n  section At the post office\n    Drop it off: 5: Customer\n    Scan it: 4: Courier',
		'journey\n  Make tea: 7: Me'
	);

	it('draw tasks under their sections, faces by score, a dot per actor', async () => {
		const svg = await drawnDiagram(diagramName('diagrams.journey', 4));
		const tasks = [...svg.querySelectorAll('.task')];
		/** Reads a task's name, its wrapped lines joined. */
		const name = (g: Element) =>
			[...g.querySelectorAll('tspan')]
				.map((s) => s.textContent?.trim())
				.join(' ');
		expect(tasks.map(name)).toEqual([
			'Find the returns page',
			'Print the label',
			'Drop it off',
			'Scan it'
		]);
		expect(
			[...svg.querySelectorAll('.section')].map((s) => s.textContent?.trim())
		).toEqual(['Online', 'At the post office']);
		expect(
			[...svg.querySelectorAll('.legend')].map((s) => s.textContent?.trim())
		).toEqual(['Customer', 'Shop', 'Courier']);
		// Left to right, a face higher the better the step, its mouth by mood.
		const boxes = tasks.map((g) =>
			g.querySelector('rect')!.getBoundingClientRect()
		);
		for (const [i, b] of boxes.slice(1).entries())
			expect(b.left).toBeGreaterThanOrEqual(boxes[i].right);
		const faces = tasks.map((g) => g.querySelector('.face')!);
		const tops = faces.map((f) => f.getBoundingClientRect().top);
		expect(tops[2]).toBeLessThan(tops[3]);
		expect(tops[3]).toBeLessThan(tops[0]);
		expect(tops[0]).toBeLessThan(tops[1]);
		expect(faces.map((f) => f.classList[1])).toEqual([
			'neutral',
			'bad',
			'good',
			'good'
		]);
		expect(tasks.map((g) => g.querySelectorAll('.actor').length)).toEqual([
			1, 2, 1, 1
		]);
		// One actor, one color, on its tasks and in the legend.
		const fill = (el: Element) => getComputedStyle(el).fill;
		const [customer] = [...svg.querySelectorAll('.legend .actor')];
		expect(fill(tasks[2].querySelector('.actor')!)).toBe(fill(customer));
		expect(fill(tasks[3].querySelector('.actor')!)).not.toBe(fill(customer));

		// The code stays, hidden, for search and copying; the menu shows it.
		await showHiddenCodeOf(svg);

		const file = svgFileOf(svg);
		expect(file).toContain('Drop it off');
	});

	it('leave a score past 5 as code', async () => {
		await expectLeftAsCode(/Make tea: 7/);
	});
});
