import { expect, test } from 'vitest';
import { exampleText, hasExample } from '../testing';
import { jsonDuplicates } from './duplicates';
import { parseJson } from './json';

// Measures what looking for repeated keys adds to reading JSON, on the 100k-row example (`npm run
// examples` writes it) and the wide one. The full scan is what text that fails the colon count
// pays: a key repeated near the end makes the huge example do so.
const HUGE = '01-tables/07-huge-table.json';
const WIDE = '01-tables/25-wide-export.json';

test.skipIf(!hasExample(HUGE))(
	'repeated keys across a large document',
	{ timeout: 600_000 },
	async ({ bench }) => {
		const huge = await exampleText(HUGE);
		const wide = await exampleText(WIDE);
		const repeated = huge.replace(/\}\]\s*$/, ',"id":1}]');
		expect(jsonDuplicates(repeated, parseJson(repeated))).toHaveLength(1);
		const results = await bench.compare(
			bench('huge: parseJson', () => {
				parseJson(huge);
			}),
			bench('huge: parseJson + jsonDuplicates', () => {
				jsonDuplicates(huge, parseJson(huge));
			}),
			bench('huge, a key repeated: parseJson + jsonDuplicates', () => {
				jsonDuplicates(repeated, parseJson(repeated));
			}),
			bench('wide: parseJson', () => {
				parseJson(wide);
			}),
			bench('wide: parseJson + jsonDuplicates', () => {
				jsonDuplicates(wide, parseJson(wide));
			})
		);
		expect(results).toBeTruthy();
	}
);
