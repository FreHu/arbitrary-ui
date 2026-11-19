import { expect, test } from 'vitest';
import { stringify } from 'yaml';
import { exampleText, hasExample } from '../testing';
import { pathAt } from './locate';

// Measures what one cursor move costs where the editor shows the path under the cursor: pathAt near the
// start, middle and end of the 100k-row example (`npm run examples` writes it), and of YAML.
const HUGE = '01-tables/07-huge-table.json';

test.skipIf(!hasExample(HUGE))(
	'pathAt across a large document',
	{ timeout: 120_000 },
	async () => {
		const json = await exampleText(HUGE);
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
