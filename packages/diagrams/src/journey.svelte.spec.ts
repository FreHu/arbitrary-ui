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

withPlugin(diagrams);

const fence = (code: string) => `\`\`\`mermaid\n${code}\n\`\`\`\n`;

describe('Mermaid user journeys', () => {
	renderOnce(() =>
		showMarkdown(
			[
				fence(
					'journey\n  title Returning a parcel\n  section Online\n    Find the returns page: 3: Customer\n    Print the label: 2: Customer, Shop\n  section At the post office\n    Drop it off: 5: Customer\n    Scan it: 4: Courier'
				),
				fence('journey\n  Make tea: 7: Me')
			].join('\n')
		)
	);

	it('draw tasks under their sections, faces by score, a dot per actor', async () => {
		const chart = page.getByRole('img', {
			name: t('diagrams.journey', { count: 4, n: '4' })
		});
		await expect.element(chart).toBeVisible();
		const svg = chart.element() as SVGSVGElement;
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
		const figure = svg.closest('figure')!;
		const pre = figure.querySelector('pre')!;
		expect(pre.checkVisibility()).toBe(false);
		svg.dispatchEvent(
			new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
		);
		await page
			.getByRole('menuitemcheckbox', { name: t('diagrams.showCode') })
			.click();
		await expect.poll(() => pre.checkVisibility()).toBe(true);
		await closeMenu();

		const file = svgFile(svg);
		expect(file).toContain('xmlns="http://www.w3.org/2000/svg"');
		expect(file).toContain('Drop it off');
	});

	it('leave a score past 5 as code', async () => {
		const code = page.getByText(/Make tea: 7/);
		await expect.element(code).toBeVisible();
		expect(code.element().closest('figure')!.hasAttribute('data-drawn')).toBe(
			false
		);
	});
});
