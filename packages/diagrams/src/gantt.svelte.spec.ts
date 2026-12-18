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

const label = (n: number) => t('diagrams.gantt', { count: n, n: String(n) });

/** Lists the classes a task's group has, less its own and Svelte's. */
const looks = (svg: Element) =>
	[...svg.querySelectorAll('.task')].map((g) =>
		[...g.classList]
			.filter((k) => k !== 'task' && !k.startsWith('svelte-'))
			.join(' ')
	);

describe('Mermaid Gantt charts', () => {
	renderOnce(() =>
		showMarkdown(
			[
				fence(
					'gantt\n  title Shop relaunch\n  dateFormat YYYY-MM-DD\n  axisFormat %e %b\n  excludes weekends\n  section Design\n    Wireframes :done, w, 2026-11-02, 4d\n    Review     :crit, done, after w, 1d\n  section Build\n    Checkout   :active, c, after w, 6d\n    Payments   :crit, 3d\n  section Launch\n    Go live    :milestone, crit, after c, 0d\n    Freeze     :vert, 2026-11-13, 0d'
				),
				fence(
					'gantt\n  dateFormat HH:mm\n  axisFormat %H:%M\n  todayMarker off\n  Doors :18:30, 30m\n  Show  :90m'
				),
				fence('gantt\n  A :a, after nowhere, 1d')
			].join('\n')
		)
	);

	it('draw a bar per task on the time axis, sections in bands, tags in their looks', async () => {
		const chart = page.getByRole('img', { name: label(5) });
		await expect.element(chart).toBeVisible();
		const svg = chart.element() as SVGSVGElement;
		expect(looks(svg)).toEqual(['done', 'done crit', 'active', 'crit', 'crit']);
		expect(svg.querySelectorAll('.bar')).toHaveLength(4);
		expect(svg.querySelectorAll('.milestone')).toHaveLength(1);
		expect(svg.querySelectorAll('.band')).toHaveLength(1);
		// Weekends are shaded; the vert line is named above the rows.
		expect(svg.querySelectorAll('.skipped').length).toBeGreaterThan(0);
		const texts = [...svg.querySelectorAll('text')].map((s) =>
			s.textContent?.trim()
		);
		expect(texts).toEqual(
			expect.arrayContaining([
				'Shop relaunch',
				'Design',
				'Build',
				'Launch',
				'Wireframes',
				'Go live',
				'Freeze'
			])
		);
		// The axis in its own format: `%e %b`.
		expect(texts).toEqual(
			expect.arrayContaining([expect.stringMatching(/^\d{1,2} Nov$/)])
		);
		// Down in the order written; each task after the one it waits on.
		const bars = [...svg.querySelectorAll('.task')].map((g) =>
			g.firstElementChild!.getBoundingClientRect()
		);
		for (const [i, b] of bars.slice(1).entries())
			expect(b.top).toBeGreaterThan(bars[i].top);
		expect(bars[1].left).toBeGreaterThanOrEqual(bars[0].right - 1);
		// Checkout's bar stops with Friday; Go live waits for its end, on Monday.
		expect(bars[4].left).toBeGreaterThan(bars[2].right);
		// Critical tasks in the danger color, done ones muted.
		const stroke = (i: number) =>
			getComputedStyle(svg.querySelectorAll('.task')[i].firstElementChild!)
				.stroke;
		expect(stroke(3)).not.toBe(stroke(2));
		expect(stroke(1)).toBe(stroke(3));

		const pre = svg.closest('figure')!.querySelector('pre')!;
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
		expect(file).toContain('Checkout');
	});

	it('draw times of day on the axis, and no line at today when the code turns it off', async () => {
		const chart = page.getByRole('img', { name: label(2) });
		await expect.element(chart).toBeVisible();
		const svg = chart.element();
		const ticks = [...svg.querySelectorAll('.tick')].map((s) =>
			s.textContent?.trim()
		);
		expect(ticks).toContain('19:00');
		expect(svg.querySelector('.today')).toBeNull();
	});

	it('leave a task after a task that isn’t there as code', async () => {
		const code = page.getByText(/after nowhere/);
		await expect.element(code).toBeVisible();
		expect(code.element().closest('figure')!.hasAttribute('data-drawn')).toBe(
			false
		);
	});
});
