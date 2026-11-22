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
	const calls = example(
		'get-order.first-call.json',
		'get-order.second-call.json'
	);

	it('two API responses under the hints file among them: the one real difference', async () => {
		const paths = [...calls, ...example('get-order.hints.json')];
		expect(await diffFiles(paths, { format: 'markdown' })).toEqual({
			text: '**Differences from first to second**\n\n- `order.shipping.estimatedDelivery`: `2026-11-12` → `2026-11-14`\n',
			warnings: []
		});
		const patch = await diffFiles(paths, { format: 'patch' });
		expect(JSON.parse(patch.text)).toEqual([
			{
				op: 'replace',
				path: '/order/shipping/estimatedDelivery',
				value: '2026-11-14'
			}
		]);
	});

	it('a patch writes an integer past 2^53 as written', async () => {
		const paths = write({
			'a.json': '{"id": 12345678901234567890}',
			'b.json': '{"id": 12345678901234567891}'
		});
		expect((await diffFiles(paths, { format: 'patch' })).text).toBe(
			'[\n  {\n    "op": "replace",\n    "path": "/id",\n    "value": 12345678901234567891\n  }\n]\n'
		);
	});

	it('without the hints file every difference counts; --hints lays rules over', async () => {
		const paths = calls;
		const all = JSON.parse(
			(await diffFiles(paths, { format: 'patch' })).text
		) as { path: string }[];
		expect(all.map((op) => op.path)).toContain('/requestId');
		const some = JSON.parse(
			(
				await diffFiles(paths, {
					format: 'patch',
					hints:
						'{ "requestId": { "compare": false }, "timestamp": { "compare": false } }'
				})
			).text
		) as { path: string }[];
		expect(some.length).toBe(all.length - 2);
	});

	it('two CSV exports: rows by their key, in the order of their names', async () => {
		const paths = write({
			'prices.2026-10.csv': 'sku,price\nA,1\nB,3\n',
			'prices.2026-09.csv': 'sku,price\nA,1\nB,2\n'
		});
		expect((await diffFiles(paths, { format: 'markdown' })).text).toBe(
			'**Differences from prices.2026-09 to prices.2026-10**\n\n- `sku B.price`: `2` → `3`\n'
		);
	});

	it('reads files in their own encoding, as export does: UTF-16 CSV compares by its columns', async () => {
		const utf16 = (s: string) =>
			Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(s, 'utf16le')]);
		const [a, b] = ['prices.2026-09.csv', 'prices.2026-10.csv'].map((name) =>
			join(dir, name)
		);
		writeFileSync(a, utf16('sku,city\nA,Žilina\n'));
		writeFileSync(b, utf16('sku,city\nA,Košice\n'));
		expect((await diffFiles([a, b], { format: 'markdown' })).text).toBe(
			'**Differences from prices.2026-09 to prices.2026-10**\n\n- `sku A.city`: `Žilina` → `Košice`\n'
		);
	});

	it('says why when the files aren’t two to compare', async () => {
		const [one] = write({ 'a.json': '{}' });
		await expect(diffFiles([one], { format: 'markdown' })).rejects.toThrow(
			/two data files/
		);
		const paths = write({ 'b.json': '{"a": 1}', 'c.json': '[1, 2]' });
		await expect(diffFiles(paths, { format: 'patch' })).rejects.toThrow(
			/neither/
		);
	});

	it('stops on a hints file among them that isn’t JSON, as export does', async () => {
		const paths = write({
			'a.json': '{"x": 1}',
			'b.json': '{"x": 2}',
			'a.hints.json': '{ "x": '
		});
		await expect(diffFiles(paths, { format: 'markdown' })).rejects.toThrow(
			/^a\.hints\.json: not JSON\./
		);
	});
});
