// Times dagre by a diagram's size, for where layout-estimate.ts stops laying out on the page
// (SYNC_UP_TO): flowcharts in subgraphs of 10 with a few lines back, and state diagrams in
// composite states of 12, the shapes the measured big diagrams have.
import { expect, test } from 'vitest';
import { runLayout } from './dagre-run';
import { fakeMeasure } from './diagram-testing';
import { flowchartJob } from './layout';
import { readMermaid } from './mermaid';

/** Writes a flowchart of `n` steps in subgraphs of 10, every third one with a line back. */
function flowchart(n: number): string {
	const lines = ['flowchart TD'];
	for (let g = 0; g * 10 < n; g++) {
		lines.push(`  subgraph S${g}["Stage ${g + 1}"]`);
		for (let i = g * 10; i < Math.min(n, (g + 1) * 10); i++)
			lines.push(
				i % 7 === 3
					? `    N${i}{"Check ${i}?"}`
					: `    N${i}["Pack parcel ${i}"]`
			);
		lines.push('  end');
	}
	for (let i = 1; i < n; i++) {
		lines.push(
			i % 7 === 4 ? `  N${i - 1} -->|yes| N${i}` : `  N${i - 1} --> N${i}`
		);
		if (i % 3 === 0) lines.push(`  N${i} -.->|retry| N${Math.max(0, i - 5)}`);
	}
	return lines.join('\n');
}

/** Writes a state diagram of `n` states in composite states of 12, with a line across for every fourth. */
function states(n: number): string {
	const lines = ['stateDiagram-v2', '  [*] --> S0'];
	for (let g = 0; g * 12 < n; g++) {
		lines.push(`  state Phase${g} {`);
		for (let i = g * 12 + 1; i < Math.min(n, (g + 1) * 12); i++)
			lines.push(`    S${i - 1} --> S${i} : step`);
		lines.push('  }');
	}
	for (let g = 1; g * 12 < n; g++)
		lines.push(`  S${g * 12 - 1} --> S${g * 12} : next phase`);
	for (let i = 0; i < n / 4; i++)
		lines.push(`  S${(i * 7) % n} --> S${(i * 13 + 5) % n} : retry`);
	lines.push(`  S${n - 1} --> [*]`);
	return lines.join('\n');
}

const requestOf = (code: string) => {
	const read = readMermaid(code);
	if (read?.kind !== 'flowchart' && read?.kind !== 'state')
		throw new Error('not a flowchart');
	return flowchartJob(read.chart, fakeMeasure).request;
};

for (const [kind, write] of [
	['flowchart', flowchart],
	['state diagram', states]
] as const)
	test(`dagre, ${kind}`, { timeout: 120_000 }, async ({ bench }) => {
		const results = await bench.compare(
			...[10, 20, 40, 80, 160].map((n) => {
				const request = requestOf(write(n));
				return bench(`${kind}, ${n} nodes`, () => {
					runLayout(request);
				});
			})
		);
		expect(results).toBeTruthy();
	});
