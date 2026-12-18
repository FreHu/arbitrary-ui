import { describe, expect, it, vi } from 'vitest';
import { runLayout, type LayoutRequest } from './dagre-run';
import { fakeMeasure } from './diagram-testing';
import { parseFlowchart } from './flowchart';
import { flowchartJob, placeFlowchart } from './layout';
import { LayoutCache, layoutKey } from './layout-cache';
import { estimateSize, layoutCost, SYNC_UP_TO } from './layout-estimate';
import type { LayoutMessage } from './layout-handler';
import { LayoutQueue } from './layout-queue';

const chart = parseFlowchart(
	[
		'flowchart TD',
		'  subgraph S["Packing"]',
		'    a[Pick] -->|ok| b{Weigh?}',
		'  end',
		'  b --> c((Ship))',
		'  c -.-> a'
	].join('\n')
)!;

describe('a layout request', () => {
	it('holds the measured sizes, subgraphs and label boxes, and nothing a worker can’t receive', () => {
		const { request } = flowchartJob(chart, fakeMeasure, {
			direction: 'LR',
			spacing: 'compact'
		});
		expect(request.graph).toMatchObject({
			rankdir: 'LR',
			nodesep: 20,
			ranksep: 28
		});
		expect(request.nodes.map((n) => n.id)).toEqual(['a', 'b', 'c']);
		expect(request.nodes[0]).toEqual({
			id: 'a',
			width: 4 * 7 + 32,
			height: 16 + 20,
			parent: 'S'
		});
		expect(request.clusters).toEqual([{ id: 'S' }]);
		expect(request.edges.map((e) => [e.from, e.to, e.width])).toEqual([
			['a', 'b', 2 * 7 + 8],
			['b', 'c', 0],
			['c', 'a', 0]
		]);
		expect(structuredClone(request)).toEqual(request);
	});

	it('leaves the labels’ boxes out when the menu hides labels', () => {
		const { request } = flowchartJob(chart, fakeMeasure, { labels: false });
		expect(request.edges.every((e) => !e.width && !e.height)).toBe(true);
	});

	it('draws from a reply that went through a worker as from dagre on the page', () => {
		const job = flowchartJob(chart, fakeMeasure);
		const reply = structuredClone(runLayout(structuredClone(job.request)));
		expect(job.finish(reply)).toEqual(placeFlowchart(chart, fakeMeasure));
	});

	it('leaves the reply as it came, so a kept layout draws the same again', () => {
		const job = flowchartJob(chart, fakeMeasure);
		const reply = runLayout(job.request);
		const before = structuredClone(reply);
		job.finish(reply);
		expect(reply).toEqual(before);
		expect(job.finish(reply)).toEqual(job.finish(before));
	});
});

describe('kept layouts', () => {
	const result = { nodes: [], clusters: [], edges: [] };

	it('are named by everything in the request: another direction is another layout', () => {
		const down = flowchartJob(chart, fakeMeasure).request;
		const right = flowchartJob(chart, fakeMeasure, { direction: 'LR' }).request;
		expect(layoutKey(down)).toBe(
			layoutKey(flowchartJob(chart, fakeMeasure).request)
		);
		expect(layoutKey(down)).not.toBe(layoutKey(right));
	});

	it('let go of the one used longest ago', () => {
		const cache = new LayoutCache(2);
		cache.set('a', result);
		cache.set('b', result);
		cache.get('a');
		cache.set('c', result);
		expect([cache.get('a'), cache.get('b'), cache.get('c')]).toEqual([
			result,
			undefined,
			result
		]);
	});
});

describe('the layout queue', () => {
	const request = (n: number): LayoutRequest => ({
		...flowchartJob(chart, fakeMeasure).request,
		nodes: [{ id: `n${n}`, width: n, height: n }],
		clusters: [],
		edges: []
	});
	const result = { nodes: [], clusters: [], edges: [] };

	/** Returns a queue whose worker replies only when told, and what it was sent. */
	function setup() {
		const sent: LayoutMessage[] = [];
		const restart = vi.fn();
		const cache = new LayoutCache();
		const queue = new LayoutQueue({
			send: (m) => sent.push(m),
			restart,
			cache
		});
		return { queue, sent, restart, cache };
	}
	const tick = () => new Promise<void>((r) => queueMicrotask(r));

	it('sends one request at a time, and each asker’s latest only', async () => {
		const { queue, sent } = setup();
		const [one, two] = [{}, {}];
		const done = vi.fn();
		queue.ask(one, 'a', request(1), done);
		queue.ask(two, 'b', request(2), done);
		queue.ask(two, 'c', request(3), done);
		await tick();
		expect(sent.map((m) => m.request.nodes[0].id)).toEqual(['n1']);
		queue.reply({ id: sent[0].id, result });
		expect(sent.map((m) => m.request.nodes[0].id)).toEqual(['n1', 'n3']);
		expect(done).toHaveBeenCalledTimes(1);
	});

	it('keeps what comes back, for every asker waiting for the same', async () => {
		const { queue, sent, cache } = setup();
		const [one, two] = [vi.fn(), vi.fn()];
		queue.ask({}, 'a', request(1), one);
		queue.ask({}, 'a', request(1), two);
		await tick();
		queue.reply({ id: sent[0].id, result });
		expect(sent).toHaveLength(1);
		expect([one, two].map((f) => f.mock.calls.length)).toEqual([1, 1]);
		expect(cache.get('a')).toBe(result);
	});

	it('stops a layout nobody waits for any more, and ignores its late reply', async () => {
		const { queue, sent, restart, cache } = setup();
		const owner = {};
		queue.ask(owner, 'a', request(1), () => {});
		await tick();
		queue.ask(owner, 'b', request(2), () => {});
		await tick();
		expect(restart).toHaveBeenCalledTimes(1);
		expect(sent.map((m) => m.request.nodes[0].id)).toEqual(['n1', 'n2']);
		queue.reply({ id: sent[0].id, result });
		expect(cache.get('a')).toBeUndefined();
	});

	it('forgets a diagram that is gone', async () => {
		const { queue, sent, restart } = setup();
		const owner = {};
		queue.ask(owner, 'a', request(1), () => {});
		await tick();
		queue.drop(owner);
		await tick();
		expect(restart).toHaveBeenCalledTimes(1);
		expect(sent).toHaveLength(1);
	});

	it('sends the request under way again when its worker was lost', async () => {
		const { queue, sent } = setup();
		queue.ask({}, 'a', request(1), () => {});
		await tick();
		queue.lost();
		expect(sent.map((m) => m.request.nodes[0].id)).toEqual(['n1', 'n1']);
	});

	it('takes a reply given while sending, as a page without a worker gives it', async () => {
		const cache = new LayoutCache();
		const queue: LayoutQueue = new LayoutQueue({
			send: (m) => queue.reply({ id: m.id, result }),
			restart: () => {},
			cache
		});
		const done = vi.fn();
		queue.ask({}, 'a', request(1), done);
		expect(done).not.toHaveBeenCalled();
		await tick();
		expect(done).toHaveBeenCalledTimes(1);
	});
});

describe('before dagre runs', () => {
	it('lays out a small flowchart on the page and a big one in the worker', () => {
		const steps = (n: number, subgraph = false) =>
			parseFlowchart(
				[
					'flowchart TD',
					...(subgraph ? ['subgraph S'] : []),
					...Array.from({ length: n - 1 }, (_, i) => `N${i} --> N${i + 1}`),
					...(subgraph ? ['end'] : [])
				].join('\n')
			)!;
		const cost = (n: number, subgraph?: boolean) =>
			layoutCost(flowchartJob(steps(n, subgraph), fakeMeasure).request);
		expect(cost(40)).toBeLessThanOrEqual(SYNC_UP_TO);
		expect(cost(80)).toBeGreaterThan(SYNC_UP_TO);
		expect(cost(40, true)).toBeGreaterThan(SYNC_UP_TO);
	});

	it('guesses the size of a chain as dagre draws it, a line back left out', () => {
		const chain = parseFlowchart(
			[
				'flowchart TD',
				...Array.from({ length: 9 }, (_, i) => `N${i} --> N${i + 1}`),
				'N9 --> N0'
			].join('\n')
		)!;
		for (const direction of ['TB', 'LR'] as const) {
			const job = flowchartJob(chain, fakeMeasure, { direction });
			const guess = estimateSize(job.request);
			const drawn = job.finish(runLayout(job.request));
			const [long, short] =
				direction === 'TB'
					? (['height', 'width'] as const)
					: (['width', 'height'] as const);
			expect(guess[long] / drawn[long]).toBeCloseTo(1, 1);
			expect(guess[short]).toBeLessThan(guess[long] / 3);
		}
	});

	/** Writes four subgraphs of five steps in a row. */
	const subgraphs = () => {
		const code = ['flowchart TD'];
		for (let g = 0; g < 4; g++) {
			code.push(`subgraph S${g}`);
			for (let i = 0; i < 5; i++) code.push(`N${g}_${i}[Step ${i}]`);
			code.push('end');
			for (let i = 0; i < 4; i++) code.push(`N${g}_${i} --> N${g}_${i + 1}`);
			if (g) code.push(`N${g - 1}_4 --> N${g}_0`);
		}
		return parseFlowchart(code.join('\n'))!;
	};

	it('guesses the size of subgraphs in a row, one under another', () => {
		const job = flowchartJob(subgraphs(), fakeMeasure);
		const guess = estimateSize(job.request);
		const drawn = job.finish(runLayout(job.request));
		for (const side of ['width', 'height'] as const) {
			expect(guess[side] / drawn[side]).toBeGreaterThan(0.6);
			expect(guess[side] / drawn[side]).toBeLessThan(1.5);
		}
	});
});
