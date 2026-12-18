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

const label = (n: number) => t('diagrams.gitGraph', { count: n, n: String(n) });

describe('Mermaid git graphs', () => {
	renderOnce(() =>
		showMarkdown(
			[
				fence(
					'gitGraph\n  commit id: "init"\n  branch develop\n  commit id: "api" tag: "v0.1"\n  branch feature\n  commit\n  checkout develop\n  commit id: "fix" type: REVERSE\n  checkout main\n  commit type: HIGHLIGHT\n  cherry-pick id: "api"\n  merge develop tag: "v1.0"'
				),
				fence(
					'gitGraph TB:\n  commit id: "a" tag: "v1"\n  branch b\n  commit id: "b1"\n  checkout main\n  merge b'
				),
				fence('gitGraph\n  commit\n  checkout nowhere')
			].join('\n')
		)
	);

	it('draw a lane per branch, commits as dots, written ids and tags as text', async () => {
		const chart = page.getByRole('img', { name: label(7) });
		await expect.element(chart).toBeVisible();
		const svg = chart.element() as SVGSVGElement;
		expect(
			[...svg.querySelectorAll('.branch')].map((b) => b.textContent?.trim())
		).toEqual(['main', 'develop', 'feature']);
		const commits = [...svg.querySelectorAll('.commit')];
		expect(commits).toHaveLength(7);
		expect(
			commits.map((c) =>
				[...c.classList]
					.filter((k) => k !== 'commit' && !k.startsWith('svelte-'))
					.join(' ')
			)
		).toEqual([
			'normal',
			'normal',
			'normal',
			'reverse',
			'highlight',
			'normal cherry-pick',
			'normal merge'
		]);
		// Only the ids the code writes: none made up for the rest.
		const texts = [...svg.querySelectorAll('text')].map((s) =>
			s.textContent?.trim()
		);
		expect(texts).toEqual(
			expect.arrayContaining([
				'init',
				'api',
				'fix',
				'v0.1',
				'v1.0',
				'cherry-pick:api'
			])
		);
		expect(texts).toHaveLength(3 + 3 + 3);
		// Left to right in the order written, each branch's dots on its own lane in its own color.
		const at = commits.map((c) => c.getBoundingClientRect());
		for (const [i, b] of at.slice(1).entries())
			expect(b.left).toBeGreaterThan(at[i].left);
		expect(at[1].top).toBeGreaterThan(at[0].top);
		expect(at[2].top).toBeGreaterThan(at[1].top);
		expect(at[3].top).toBe(at[1].top);
		const fill = (c: Element) =>
			getComputedStyle(c.querySelector('.fill')!).fill;
		expect(fill(commits[1])).toBe(fill(commits[3]));
		expect(fill(commits[1])).not.toBe(fill(commits[0]));
		// The branches' lines: three leaving, one merging back, the rest along a lane.
		expect(svg.querySelectorAll('.branch-line')).toHaveLength(7);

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
		expect(file).toContain('cherry-pick:api');
	});

	it('draw top to bottom: time runs down, lanes side by side', async () => {
		const chart = page.getByRole('img', { name: label(3) });
		await expect.element(chart).toBeVisible();
		const at = [...chart.element().querySelectorAll('.commit')].map((c) =>
			c.getBoundingClientRect()
		);
		expect(at[1].top).toBeGreaterThan(at[0].top);
		expect(at[1].left).toBeGreaterThan(at[0].left);
		expect(at[2].left).toBe(at[0].left);
	});

	it('leave a checkout of a missing branch as code', async () => {
		const code = page.getByText(/checkout nowhere/);
		await expect.element(code).toBeVisible();
		expect(code.element().closest('figure')!.hasAttribute('data-drawn')).toBe(
			false
		);
	});
});
