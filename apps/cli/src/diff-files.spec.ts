import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
// Images are read through their plugin, as the command installs it.
import '@arbitrary-ui/shipped/install-core';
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

const o = { sidecars: true, language: 'en' } as const;

const folder = new TempFolder();
const write = (files: Record<string, string>) => folder.writeAll(files);

describe('diffFiles', () => {
	const calls = example(
		'get-order.first-call.json',
		'get-order.second-call.json'
	);

	it('two API responses under the aui file among them: the one real difference', async () => {
		const paths = [...calls, ...example('get-order.aui.json')];
		expect(await diffFiles(paths, { ...o, format: 'markdown' })).toEqual({
			text: changeText(
				'first',
				'second',
				'order.shipping.estimatedDelivery',
				'2026-11-12',
				'2026-11-14'
			),
			warnings: []
		});
		const patch = await diffFiles(paths, { ...o, format: 'patch' });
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
		expect((await diffFiles(paths, { ...o, format: 'patch' })).text).toBe(
			'[\n  {\n    "op": "replace",\n    "path": "/id",\n    "value": 12345678901234567891\n  }\n]\n'
		);
	});

	it('writes a masked field masked, as the app shows the comparison', async () => {
		const [a, b] = write({
			'a.json': '{ "user": { "token": "sk_live_aaaaaaaaaaaaaaaaaaaaaaaa" } }',
			'b.json': '{ "user": { "token": "sk_live_bbbbbbbbbbbbbbbbbbbbbbbb" } }'
		});
		const { text } = await diffFiles([a, b], {
			...o,
			format: 'patch',
			auiText: '{ "token": { "mask": "prefix" } }'
		});
		expect(JSON.parse(text)).toEqual([
			{ op: 'replace', path: '/user/token', value: 'sk_live_bbbb…' }
		]);
		expect(text).not.toContain('bbbbbbbbbbbbbbbbbb');
	});

	it('without the aui file every difference counts; --options lays rules over', async () => {
		const paths = calls;
		const all = JSON.parse(
			(await diffFiles(paths, { ...o, format: 'patch' })).text
		) as { path: string }[];
		expect(all.map((op) => op.path)).toContain('/requestId');
		const some = JSON.parse(
			(
				await diffFiles(paths, {
					...o,
					format: 'patch',
					auiText:
						'{ "requestId": { "compare": false }, "timestamp": { "compare": false } }'
				})
			).text
		) as { path: string }[];
		expect(some.length).toBe(all.length - 2);
	});

	it('two markdown files: their difference line by line, as git diff writes it, in the order of their names', async () => {
		const paths = write({
			'plan.final.md': '# Plan\n\nPack on Thursday.\n',
			'plan.draft.md': '# Plan\n\nPack on Friday.\n'
		});
		expect((await diffFiles(paths, { ...o, format: 'markdown' })).text).toBe(
			[
				'===================================================================',
				'--- plan.draft.md',
				'+++ plan.final.md',
				'@@ -1,3 +1,3 @@',
				' # Plan',
				' ',
				'-Pack on Friday.',
				'+Pack on Thursday.',
				''
			].join('\n')
		);
	});

	it('two CSV exports: rows by their key, in the order of their names', async () => {
		const paths = write({
			'prices.2026-10.csv': 'sku,price\nA,1\nB,3\n',
			'prices.2026-09.csv': 'sku,price\nA,1\nB,2\n'
		});
		expect((await diffFiles(paths, { ...o, format: 'markdown' })).text).toBe(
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
		expect((await diffFiles([a, b], { ...o, format: 'markdown' })).text).toBe(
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
		await expect(
			diffFiles([one], { ...o, format: 'markdown' })
		).rejects.toThrow(/two data files/);
		const paths = write({ 'b.json': '{"a": 1}', 'c.json': '[1, 2]' });
		await expect(diffFiles(paths, { ...o, format: 'patch' })).rejects.toThrow(
			/neither/
		);
	});

	it('stops on an aui file among them that isn’t JSON, as export does', async () => {
		const paths = write({
			'a.json': '{"x": 1}',
			'b.json': '{"x": 2}',
			'rules.aui.json': '{ "x": '
		});
		await expect(
			diffFiles(paths, { ...o, format: 'markdown' })
		).rejects.toThrow(/^rules\.aui\.json: not JSON\./);
	});

	it('reads the folder’s aui.json up to --root, and none with --data-only', async () => {
		const [a, b] = write({
			'a.json': '{"id": 1, "at": "x"}',
			'b.json': '{"id": 2, "at": "y"}',
			'aui.json': '{ "at": { "compare": false } }'
		});
		const paths = async (sidecars: boolean) =>
			(
				JSON.parse(
					(await diffFiles([a, b], { ...o, sidecars, format: 'patch' })).text
				) as { path: string }[]
			).map((op) => op.path);
		expect(await paths(true)).toEqual(['/id']);
		expect(await paths(false)).toEqual(['/id', '/at']);
	});

	it('without --root, reads the aui.json of the folder that holds both files, and those below it', async () => {
		const [a, b] = write({
			'prod/a.json': '{"id": 1, "at": "x", "by": "p"}',
			'test/b.json': '{"id": 2, "at": "y", "by": "q"}',
			'aui.json': '{ "at": { "compare": false } }',
			'prod/aui.json': '{ "by": { "compare": false } }'
		});
		const { text } = await diffFiles([a, b], { ...o, format: 'patch' });
		expect(
			(JSON.parse(text) as { path: string }[]).map((op) => op.path)
		).toEqual(['/id']);
	});

	it('reads each data file’s own aui file beside it, and names what it says wrong', async () => {
		const [a, b] = write({
			'a.json': '{"id": 1}',
			'b.json': '{"id": 2}',
			'a.aui.json': '{ "id": { "bogus": 1 } }',
			'b.aui.json': '{ "id": '
		});
		const { warnings } = await diffFiles([a, b], { ...o, format: 'patch' });
		expect(warnings).toEqual([
			expect.stringMatching(/^a\.aui\.json: /),
			expect.stringMatching(/^b\.aui\.json: /)
		]);
		const without = await diffFiles([a, b], {
			...o,
			sidecars: false,
			format: 'patch'
		});
		expect(without.warnings).toEqual([]);
	});

	it('lists an expected change apart, with its reason, and doesn’t count it as a difference', async () => {
		const [oct, nov] = write({
			'pay.2026-10.csv': 'id,salary\nE04,2800\nE17,3000\n',
			'pay.2026-11.csv': 'id,salary\nE04,2950\nE17,3300\n',
			'rules.aui.json': JSON.stringify({
				$: {
					expected: {
						E17: {
							salary: { from: 3000, to: 3300, note: 'Raise, HR ticket 412.' }
						}
					}
				}
			})
		});
		const md = (
			await diffFiles([oct, nov, join(dirname(oct), 'rules.aui.json')], {
				...o,
				format: 'markdown'
			})
		).text;
		const [differences, expected] = md.split(
			`**${t('patch.expectedHeading')}**`
		);
		expect(differences).toContain('E04');
		expect(differences).not.toContain('E17');
		expect(expected).toContain('id E17.salary');
		expect(expected).toContain('Raise, HR ticket 412.');
		const patch = JSON.parse(
			(
				await diffFiles([oct, nov, join(dirname(oct), 'rules.aui.json')], {
					...o,
					format: 'patch'
				})
			).text
		) as unknown[];
		expect(patch).toHaveLength(1);
	});

	it("compares two images' details, as the app does under them; the field naming each file is no difference", async () => {
		const pair = join(
			import.meta.dirname,
			'../../../packages/images/src/examples/images/landing-page-light-and-dark'
		);
		const files = ['1-light.png', '2-dark.png'].map((n) => join(pair, n));
		const patch = JSON.parse(
			(await diffFiles(files, { ...o, format: 'patch' })).text
		) as { op: string; path: string; value: unknown }[];
		// Same size, depth and colors; the files differ in length (and when each last changed).
		expect(patch).toContainEqual({
			op: 'replace',
			path: '/fileSize',
			value: 80033
		});
		expect(patch.map((p) => p.path)).not.toContain('/image');
		expect(patch.map((p) => p.path)).not.toContain('/width');
	});
});
