import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { stringify } from 'yaml';
import { pathAt } from './locate';

// What one cursor move costs where the editor shows the path under the cursor: pathAt near the
// start, middle and end of the 100k-row example (`npm run examples` writes it), and of YAML.
const HUGE = join(
	import.meta.dirname,
	'../../../examples/src/01-tables/07-huge-table.json'
);

test.skipIf(!existsSync(HUGE))(
	'pathAt across a large document',
	{ timeout: 120_000 },
	() => {
		const json = readFileSync(HUGE, 'utf8');
		const rows = JSON.parse(json) as unknown[];
		const yaml = stringify(rows.slice(0, 5000));
		for (const [format, text] of [
			['json', json],
			['yaml', yaml]
		] as const) {
			for (const [k, at] of [0.01, 0.5, 0.99].entries()) {
				const offset = Math.floor(text.length * at);
				// First in this text (after an edit), then moving on through it unchanged.
				const fresh = text + ' '.repeat(k + 1);
				let start = performance.now();
				expect(pathAt(fresh, offset, format).length).toBeGreaterThan(0);
				const first = performance.now() - start;
				start = performance.now();
				for (let i = 0; i < 5; i++) pathAt(fresh, offset + i, format);
				const next = (performance.now() - start) / 5;
				console.log(
					`${format} ${(text.length / 1e6).toFixed(1)} MB, at ${at * 100}%: first ${first.toFixed(1)} ms, then ${next.toFixed(1)} ms`
				);
			}
		}
	}
);
