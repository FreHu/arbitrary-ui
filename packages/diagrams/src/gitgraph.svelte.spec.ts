import { describe, expect, it } from 'vitest';
import {
	diagramName,
	drawnDiagram,
	expectLeftAsCode,
	showHiddenCodeOf,
	showMermaid,
	svgFileOf
} from './diagram-page-testing';

const label = (n: number) => diagramName('diagrams.gitGraph', n);

describe('Mermaid git graphs', () => {
	showMermaid(
		'gitGraph\n  commit id: "init"\n  branch develop\n  commit id: "api" tag: "v0.1"\n  branch feature\n  commit\n  checkout develop\n  commit id: "fix" type: REVERSE\n  checkout main\n  commit type: HIGHLIGHT\n  cherry-pick id: "api"\n  merge develop tag: "v1.0"',
		'gitGraph TB:\n  commit id: "a" tag: "v1"\n  branch b\n  commit id: "b1"\n  checkout main\n  merge b',
		'gitGraph\n  commit\n  checkout nowhere'
	);

	it('draw a lane per branch, commits as dots, written ids and tags as text', async () => {
		const svg = await drawnDiagram(label(7));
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

		await showHiddenCodeOf(svg);

		const file = svgFileOf(svg);
		expect(file).toContain('cherry-pick:api');
	});

	it('draw top to bottom: time runs down, lanes side by side', async () => {
		const svg = await drawnDiagram(label(3));
		const at = [...svg.querySelectorAll('.commit')].map((c) =>
			c.getBoundingClientRect()
		);
		expect(at[1].top).toBeGreaterThan(at[0].top);
		expect(at[1].left).toBeGreaterThan(at[0].left);
		expect(at[2].left).toBe(at[0].left);
	});

	it('leave a checkout of a missing branch as code', async () => {
		await expectLeftAsCode(/checkout nowhere/);
	});
});
