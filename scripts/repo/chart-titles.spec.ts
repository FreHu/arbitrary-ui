// A chart's heading is drawn by ChartTitle.svelte, which shows a sum's ∑ as the totals row's icon.
// A component that draws its own shows the character instead: it uses ChartTitle, or is listed here
// with why its heading never names a sum.
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../lib/run.ts';

const OWN_HEADING: Record<string, string> = {
	'packages/viewer/src/render/charts/ChartTitle.svelte': 'the one way',
	'packages/viewer/src/render/diagram/GraphView.svelte':
		'beside its drop-downs, the graph’s kind in the app’s own words'
};

const drawing = globSync('{packages,apps}/*/src/**/*.svelte', { cwd: repoRoot })
	.map((f) => f.replaceAll('\\', '/'))
	.filter((f) =>
		/class="chart-title\b/.test(readFileSync(path.join(repoRoot, f), 'utf8'))
	);

describe('a chart’s heading', () => {
	it('is drawn by ChartTitle', () => {
		expect(drawing.sort()).toEqual(Object.keys(OWN_HEADING).sort());
	});
});
