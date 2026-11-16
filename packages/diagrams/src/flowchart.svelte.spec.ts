import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import {
	showMarkdown,
	withPlugin
} from '@arbitrary-ui/viewer/render/table-testing';
import { diagrams } from './viewer';

withPlugin(diagrams);

const fence = (code: string) => `\`\`\`mermaid\n${code}\n\`\`\`\n`;

describe('Mermaid flowcharts', () => {
	it('draw: each node’s text in its shape, edges with their labels, none overlapping', async () => {
		await showMarkdown(
			fence(
				'flowchart LR\n  A[Order placed] --> B{Paid?}\n  B -- yes --> C[Pick]\n  B -- no --> D[Remind]\n  D --> B\n  subgraph Warehouse\n    C --> E[(Stock)]\n  end'
			)
		);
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

	it('leave a diagram it doesn’t draw as its code, under its caption', async () => {
		await showMarkdown(fence('sequenceDiagram\n  A->>B: hi'));
		await expect.element(page.getByText('Mermaid diagram')).toBeVisible();
		await expect.element(page.getByText(/sequenceDiagram/)).toBeVisible();
		expect(document.querySelector('figure[data-drawn]')).toBeNull();
	});
});
