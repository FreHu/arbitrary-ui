import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { diffFiles } from './diff-files';

const EXAMPLE = join(
	import.meta.dirname,
	'../../../packages/examples/src/04-comparisons/71-api-responses-with-comparison-rules'
);
const example = (...names: string[]) => names.map((n) => join(EXAMPLE, n));

let dir: string;
const write = (files: Record<string, string>) =>
	Object.entries(files).map(([name, text]) => {
		writeFileSync(join(dir, name), text);
		return join(dir, name);
	});

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'arbitrary-ui-diff-'));
});

describe('diffFiles', () => {
	it('two API responses under the hints file among them: the one real difference', () => {
		const paths = example(
			'get-order.first-call.json',
			'get-order.second-call.json',
			'get-order.hints.json'
		);
		expect(diffFiles(paths, { format: 'markdown' })).toEqual({
			text: '**Differences from first to second**\n\n- `order.shipping.estimatedDelivery`: `2026-11-12` → `2026-11-14`\n',
			warnings: []
		});
		expect(JSON.parse(diffFiles(paths, { format: 'patch' }).text)).toEqual([
			{
				op: 'replace',
				path: '/order/shipping/estimatedDelivery',
				value: '2026-11-14'
			}
		]);
	});

	it('without the hints file every difference counts; --hints lays rules over', () => {
		const paths = example(
			'get-order.first-call.json',
			'get-order.second-call.json'
		);
		const all = JSON.parse(diffFiles(paths, { format: 'patch' }).text) as {
			path: string;
		}[];
		expect(all.map((op) => op.path)).toContain('/requestId');
		const some = JSON.parse(
			diffFiles(paths, {
				format: 'patch',
				hints:
					'{ "requestId": { "compare": false }, "timestamp": { "compare": false } }'
			}).text
		) as { path: string }[];
		expect(some.length).toBe(all.length - 2);
	});

	it('two CSV exports: rows by their key, in the order of their names', () => {
		const paths = write({
			'prices.2026-10.csv': 'sku,price\nA,1\nB,3\n',
			'prices.2026-09.csv': 'sku,price\nA,1\nB,2\n'
		});
		expect(diffFiles(paths, { format: 'markdown' }).text).toBe(
			'**Differences from prices.2026-09 to prices.2026-10**\n\n- `sku B.price`: `2` → `3`\n'
		);
	});

	it('says why when the files aren’t two to compare', () => {
		const [one] = write({ 'a.json': '{}' });
		expect(() => diffFiles([one], { format: 'markdown' })).toThrow(
			/two data files/
		);
		const paths = write({ 'b.json': '{"a": 1}', 'c.json': '[1, 2]' });
		expect(() => diffFiles(paths, { format: 'patch' })).toThrow(/neither/);
	});
});
