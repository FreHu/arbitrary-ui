import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { diffFiles } from './diff-files';
import { TempFolder } from './files-testing';

const EXAMPLE = join(
	import.meta.dirname,
	'../../../packages/examples/src/comparisons/api-responses-with-comparison-rules'
);
const example = (...names: string[]) => names.map((n) => join(EXAMPLE, n));

/** Writes the Markdown a diff of one changed value gives: heading, then its line. */
const changeText = (
	before: string,
	after: string,
	path: string,
	from: string,
	to: string
) =>
	`**${t('patch.heading', { before, after })}**

- ${t('patch.changed', { path: `\`${path}\``, before: `\`${from}\``, after: `\`${to}\`` })}
`;

const folder = new TempFolder();
const write = (files: Record<string, string>) => folder.writeAll(files);

describe('diffFiles', () => {
	const calls = example(
		'get-order.first-call.json',
		'get-order.second-call.json'
	);

	it('two API responses under the aui file among them: the one real difference', async () => {
		const paths = [...calls, ...example('get-order.hints.json')];
		expect(await diffFiles(paths, { format: 'markdown' })).toEqual({
			text: changeText(
				'first',
				'second',
				'order.shipping.estimatedDelivery',
				'2026-11-12',
				'2026-11-14'
			),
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

	it('without the aui file every difference counts; --hints lays rules over', async () => {
		const paths = calls;
		const all = JSON.parse(
			(await diffFiles(paths, { format: 'patch' })).text
		) as { path: string }[];
		expect(all.map((op) => op.path)).toContain('/requestId');
		const some = JSON.parse(
			(
				await diffFiles(paths, {
					format: 'patch',
					auiOptions:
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
			changeText('prices.2026-09', 'prices.2026-10', 'sku B.price', '2', '3')
		);
	});

	it('reads files in their own encoding, as export does: UTF-16 CSV compares by its columns', async () => {
		const utf16 = (s: string) =>
			Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(s, 'utf16le')]);
		const [a, b] = ['prices.2026-09.csv', 'prices.2026-10.csv'].map((name) =>
			join(folder.dir, name)
		);
		writeFileSync(a, utf16('sku,city\nA,Žilina\n'));
		writeFileSync(b, utf16('sku,city\nA,Košice\n'));
		expect((await diffFiles([a, b], { format: 'markdown' })).text).toBe(
			changeText(
				'prices.2026-09',
				'prices.2026-10',
				'sku A.city',
				'Žilina',
				'Košice'
			)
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

	it('stops on an aui file among them that isn’t JSON, as export does', async () => {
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
