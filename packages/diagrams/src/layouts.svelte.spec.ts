import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import {
	closeMenu,
	renderView,
	showMarkdown,
	withPlugin
} from '@arbitrary-ui/viewer/render/table-testing';
import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { diagramName } from './diagram-page-testing';
import { t } from './i18n/index';
import { expectWithin } from '@arbitrary-ui/core/timing-testing';
import states300 from './states-300.mmd?raw';
import { diagrams } from './viewer';

const fence = (code: string) => `\`\`\`mermaid\n${code}\n\`\`\`\n`;

/** Lists the long tasks (50 ms and over) on the page while `run` runs, in ms. */
async function longTasks(run: () => Promise<void>): Promise<number[]> {
	const seen: number[] = [];
	const observer = new PerformanceObserver((list) => {
		for (const e of list.getEntries()) seen.push(Math.round(e.duration));
	});
	observer.observe({ type: 'longtask' });
	try {
		await run();
		// Entries come a task after the one they time.
		await new Promise((r) => setTimeout(r, 50));
		for (const e of observer.takeRecords()) seen.push(Math.round(e.duration));
	} finally {
		observer.disconnect();
	}
	return seen;
}

/** Waits for the diagram named `name` to be drawn, no layout under way, and returns its SVG. */
async function laidOut(name: string): Promise<SVGSVGElement> {
	const svg = page.getByRole('img', { name });
	await expect.element(svg).toBeVisible();
	const el = svg.element() as SVGSVGElement;
	await expect
		.poll(
			() => !el.closest('[aria-busy]') && el.querySelectorAll('.node').length
		)
		.toBeGreaterThan(0);
	return el;
}

/** Picks `direction` from the diagram's menu. */
async function turn(svg: SVGSVGElement, direction: 'RL' | 'TB') {
	svg.dispatchEvent(
		new MouseEvent('contextmenu', {
			bubbles: true,
			cancelable: true,
			clientX: 20,
			clientY: 20
		})
	);
	await expect.element(page.getByRole('menu')).toBeVisible();
	await page
		.getByRole('menuitemradio', { name: t('diagrams.towards', { direction }) })
		.click();
	await closeMenu();
}

// 300 states in 25 composite ones, which its name counts too.
const big = () => diagramName('diagrams.states', 325);

describe('a diagram dagre lays out', () => {
	withPlugin(diagrams);

	it('of 300 states draws without holding up the page for 100 ms', async () => {
		// Loads the diagrams' code first: what is timed is the drawing, not loading the code.
		await showMarkdown(fence('stateDiagram-v2\n  [*] --> A\n  A --> [*]'));
		await laidOut(diagramName('diagrams.states', 1));

		const name = big();
		let svg: SVGSVGElement | undefined;
		const tasks = await longTasks(async () => {
			await renderView(Preview, { value: parseMarkdown(fence(states300)) });
			svg = await laidOut(name);
		});
		expect(svg!.querySelectorAll('.node').length).toBeGreaterThan(300);
		expectWithin(Math.max(0, ...tasks), 100);
	});

	it('draws a direction switched back at once, from the layout kept', async () => {
		const name = big();
		await renderView(Preview, { value: parseMarkdown(fence(states300)) });
		const svg = await laidOut(name);
		const down = svg.getAttribute('viewBox');

		await turn(svg, 'RL');
		// The drawing before stays, dimmed, while the new one is laid out.
		expect(svg.closest('[aria-busy]')).not.toBeNull();
		expect(svg.getAttribute('viewBox')).toBe(down);
		await expect.poll(() => svg.getAttribute('viewBox')).not.toBe(down);
		await laidOut(name);

		await turn(svg, 'TB');
		expect(svg.closest('[aria-busy]')).toBeNull();
		expect(svg.getAttribute('viewBox')).toBe(down);
	});

	it('shows a frame of about its size and its name while laid out the first time', async () => {
		// A direction no spec above asks for: not a layout already kept.
		const code = states300.replace(
			'stateDiagram-v2',
			'stateDiagram-v2\n  direction LR'
		);
		await renderView(Preview, { value: parseMarkdown(fence(code)) });
		const name = big();
		const busy = page.getByText(name, { exact: true });
		await expect.element(busy).toBeVisible();
		const frame = busy.element().closest('[aria-busy]')!.querySelector('svg')!;
		const [, , w, h] = frame.getAttribute('viewBox')!.split(' ').map(Number);
		expect(w).toBeGreaterThan(h);
		await laidOut(name);
	});

	it('lays a class diagram out the way its menu asks', async () => {
		await showMarkdown(
			fence('classDiagram\n  Order <|-- WebOrder\n  WebOrder <|-- GiftOrder')
		);
		const svg = (await page
			.getByRole('img', { name: diagramName('diagrams.classes', 3) })
			.element()) as SVGSVGElement;
		const ratio = () => {
			const [, , w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number);
			return w / h;
		};
		expect(ratio()).toBeLessThan(1);
		await turn(svg, 'RL');
		await expect.poll(ratio).toBeGreaterThan(1);
	});
});
