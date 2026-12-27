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
	'../../../packages/examples/src/comparisons/api-responses-and-their-noise'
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
/** Lists the paths a JSON Patch changes. */
const patchPaths = (text: string) =>
	(JSON.parse(text) as { path: string }[]).map((op) => op.path);

describe('diffFiles', () => {
	const calls = example(
		'get-order.first-call.json',
		'get-order.second-call.json'
	);

	it('two API responses under the aui file among them: the one real difference', async () => {
		const paths = [...calls, ...example('get-order.aui.json')];
		const names =
			'requestId, timestamp, order.status, order.note, order.warehouses, order.lines[].price, and order.total';
		const leftOut = t('compare.leftOutByRules', { count: 7, n: '7', names });
		expect(await diffFiles(paths, { ...o, format: 'markdown' })).toEqual({
			text: `${changeText(
				'first',
				'second',
				'order.shipping.estimatedDelivery',
				'2026-11-12',
				'2026-11-14'
			)}\n${leftOut}\n`,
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

	it('two languages: the translations with wrong placeholders, beside a patch as warnings', async () => {
		const paths = write({
			'en.json': '{ "left": "{count} left", "save": "Save" }',
			'cs.json': '{ "left": "zbývá {cout}", "save": "Uložit" }'
		});
		const problem = 'en has no {cout}. Did you mean {count}?';
		const said = await diffFiles(paths, { ...o, format: 'markdown' });
		expect(said.text).toContain(
			`\n**${t('placeholders.heading')}**\n\n- \`left\` (cs): ${problem}\n`
		);
		const patch = await diffFiles(paths, { ...o, format: 'patch' });
		expect(patch.warnings).toEqual([`left (cs): ${problem}`]);
	});

	describe('two long decimals that differ past the 17th digit', () => {
		const A = '0.12345678901234567890001';
		const B = '0.12345678901234567890002';

		it('differ, each written with its digits', async () => {
			const paths = write({
				'd1.json': `{"v": ${A}}`,
				'd2.json': `{"v": ${B}}`
			});
			expect((await diffFiles(paths, { ...o, format: 'markdown' })).text).toBe(
				changeText('d1', 'd2', 'v', A, B)
			);
			expect((await diffFiles(paths, { ...o, format: 'patch' })).text).toBe(
				`[\n  {\n    "op": "replace",\n    "path": "/v",\n    "value": ${B}\n  }\n]\n`
			);
		});

		it('differ as two lists of rows from CSV', async () => {
			const paths = write({
				'd1.csv': `id,v\n1,${A}\n`,
				'd2.csv': `id,v\n1,${B}\n`
			});
			const { text } = await diffFiles(paths, { ...o, format: 'markdown' });
			expect(text).toContain(A);
			expect(text).toContain(B);
		});

		it('differ under a tolerance smaller than their difference, pass one larger', async () => {
			const files = (tolerance: number) =>
				write({
					'd1.json': `{"v": ${A}}`,
					'd2.json': `{"v": ${B}}`,
					'diff.aui.json': JSON.stringify({ v: { compare: { tolerance } } })
				});
			const differs = async (tolerance: number) =>
				(
					await diffFiles(files(tolerance), { ...o, format: 'patch' })
				).text.includes('replace');
			expect(await differs(1e-24)).toBe(true);
			expect(await differs(1e-22)).toBe(false);
		});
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

	it('never says “No differences” of Android files that differ in what isn’t compared', async () => {
		const res = (language: string, inside: string) => ({
			[`res/values${language}/strings.xml`]: `<resources><string name="hi">Hi</string>${inside}</resources>`
		});
		const paths = write({
			...res('', '<integer name="max">5</integer>'),
			...res('-en', '<integer name="max">6</integer>')
		});
		const { text } = await diffFiles(paths, { ...o, format: 'markdown' });
		expect(text).toContain(t('patch.noneCompared'));
		expect(text).toContain('integer.max');
		expect(text).not.toContain(t('diff.noChanges'));
		const patch = await diffFiles(paths, { ...o, format: 'patch' });
		expect(patch.warnings.join()).toContain('integer.max');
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

	it('warns of a compare rule whose path matches nothing, with the path from the comparison', async () => {
		const paths = write({
			'r1.json': '{"requestId": "a", "total": 1}',
			'r2.json': '{"requestId": "b", "total": 1}',
			'r.aui.json':
				'{"$.requestId": {"compare": false}, "$.*.gone": {"compare": false}}'
		});
		const { text, warnings } = await diffFiles(paths, {
			...o,
			format: 'patch'
		});
		expect(patchPaths(text)).toEqual(['/requestId']);
		expect(warnings).toEqual([
			'"$.requestId": its compare rule matches nothing in the files compared, so it leaves nothing out. Write it as "$.*.requestId": paths here start at the comparison, not at a file.',
			'"$.*.gone": its compare rule matches nothing in the files compared, so it leaves nothing out.'
		]);
	});

	it('two markdown files: their difference line by line, as git diff writes it, in the order given', async () => {
		// The first given sorts last by name.
		const paths = write({
			'plan.draft.md': '# Plan\n\nPack on Friday.\n',
			'final.md': '# Plan\n\nPack on Thursday.\n'
		});
		expect((await diffFiles(paths, { ...o, format: 'markdown' })).text).toBe(
			[
				'===================================================================',
				'--- plan.draft.md',
				'+++ final.md',
				'@@ -1,3 +1,3 @@',
				' # Plan',
				' ',
				'-Pack on Friday.',
				'+Pack on Thursday.',
				''
			].join('\n')
		);
	});

	describe('masks reach two markdown files as written', () => {
		/** Diffs `before` and `after`, written as a.md and b.md, under `aui` laid over as --options. */
		const diffMd = async (
			before: string,
			after: string,
			aui?: string,
			own: Record<string, string> = {}
		) => {
			const [a, b] = write({ 'a.md': before, 'b.md': after, ...own });
			return (
				await diffFiles([a, b], {
					...o,
					format: 'markdown',
					...(aui && { auiText: aui })
				})
			).text;
		};
		const hunk = (lines: string[]) =>
			[
				'===================================================================',
				'--- a.md',
				'+++ b.md',
				...lines,
				''
			].join('\n');

		it('a front matter field, by its name: the value alone, its quotes kept', async () => {
			const md = (token: string) =>
				`---\ntitle: Keys\ntoken: "${token}"\n---\n# Keys\n`;
			expect(
				await diffMd(
					md('sk_live_aaaaaaaaaaaaaaaa'),
					md('sk_live_bbbbbbbbbbbbbbbb'),
					'{ "token": { "mask": "redact" } }'
				)
			).toBe(
				hunk([
					'@@ -1,5 +1,5 @@',
					' ---',
					' title: Keys',
					'-token: "••••••••"',
					'+token: "•••••••• (2)"',
					' ---',
					' # Keys'
				])
			);
			const text = await diffMd(
				md('sk_live_aaaaaaaaaaaaaaaa'),
				md('sk_live_bbbbbbbbbbbbbbbb'),
				'{ "token": { "mask": "prefix" } }'
			);
			expect(text).not.toMatch(/a{5}|b{5}/);
			expect(text).toBe(
				hunk([
					'@@ -1,5 +1,5 @@',
					' ---',
					' title: Keys',
					'-token: "sk_live_aaaa…"',
					'+token: "sk_live_bbbb…"',
					' ---',
					' # Keys'
				])
			);
		});

		it('a table cell, by its column: the cell alone, its link with it', async () => {
			const md = (email: string) =>
				`| Name | Email |\n|---|---|\n| Ann | [${email}](mailto:${email}) |\n| Bo | — |\n`;
			const text = await diffMd(
				md('ann@x.com'),
				md('ann@y.com'),
				'{ "Email": { "mask": "email" } }'
			);
			expect(text).not.toMatch(/ann@|mailto/);
			expect(text).toContain('-| Ann | a•••@x.com |\n+| Ann | a•••@y.com |');
		});

		it('a field in a fenced JSON block, by its path', async () => {
			const md = (card: string) =>
				`Paid:\n\n\`\`\`json\n{ "card": "${card}", "amount": 5 }\n\`\`\`\n`;
			const text = await diffMd(
				md('4111 1111 1111 1111'),
				md('4111 1111 1111 4242'),
				'{ "$.b.blocks[1].value.card": { "mask": "ends" }, "$.a.blocks[1].value.card": { "mask": "ends" } }'
			);
			expect(text).not.toContain('4111');
			expect(text).toContain(
				'-{ "card": "•••• •••• •••• 1111", "amount": 5 }\n+{ "card": "•••• •••• •••• 4242", "amount": 5 }'
			);
		});

		it('a data block by its name, from each file’s own aui file', async () => {
			const md = (email: string) =>
				`# Sales\n\n\`\`\`csv #sales\nwho,total\n${email},5\n\`\`\`\n`;
			const own = { mask: 'email' };
			const text = await diffMd(md('ann@x.com'), md('bo@x.com'), undefined, {
				'a.aui.json': JSON.stringify({ '$.blocks.sales[].who': own }),
				'b.aui.json': JSON.stringify({ '$.blocks.sales[].who': own })
			});
			expect(text).not.toMatch(/ann@|bo@/);
			expect(text).toContain('-a•••@x.com,5\n+b•••@x.com,5');
		});

		it('a value with no place of its own (TOML front matter) masks its whole line', async () => {
			const md = (pin: string) => `+++\npin = "${pin}"\nother = 1\n+++\nText\n`;
			const text = await diffMd(
				md('1234'),
				md('5678'),
				'{ "pin": { "mask": "redact" } }'
			);
			expect(text).toBe(
				hunk([
					'@@ -1,5 +1,5 @@',
					' +++',
					'-••••••••',
					'+•••••••• (2)',
					' other = 1',
					' +++',
					' Text'
				])
			);
		});

		it('a plain text masked on $ is masked whole: its own aui file’s, or the comparison’s for both', async () => {
			const [a, b] = write({
				'a.txt': 'secret one\n',
				'b.txt': 'secret two\n',
				'a.txt.aui.json': '{ "$": { "mask": "redact" } }'
			});
			const { text } = await diffFiles([a, b], { ...o, format: 'markdown' });
			// One file's mask hides the other's text too: a difference would show what it hides.
			expect(text).not.toContain('secret');
			expect(text).toContain('-••••••••\n');
			expect(text).toContain('+•••••••• (2)\n');
			const both = await diffFiles([a, b], {
				...o,
				format: 'markdown',
				auiText: '{ "$": { "mask": "ends" } }'
			});
			expect(both.text).not.toContain('secret');
			expect(both.text).toContain('-•••••• •ne\n+•••••• •wo\n');
		});

		it('a pair with nothing masked diffs byte for byte as written', async () => {
			const before =
				'---\ntitle: "A"\n---\n| Who | Mail |\n|---|---|\n| Ann | ann@x.com |\r\n\n```json\n{"k": "v"}\n```\n';
			const after = before.replace('ann@x.com', 'ann@y.com');
			const masked = await diffMd(
				before,
				after,
				'{ "other": { "mask": "redact" } }'
			);
			expect(masked).toBe(await diffMd(before, after));
			expect(masked).toContain(
				'-| Ann | ann@x.com |\r\n+| Ann | ann@y.com |\r'
			);
		});
	});

	it('two CSV exports: rows by their key, from the first given to the second, whatever their names', async () => {
		const paths = write({
			'x-old.csv': 'sku,price\nA,1\nB,2\n',
			'a-new.csv': 'sku,price\nA,1\nB,3\n'
		});
		expect((await diffFiles(paths, { ...o, format: 'markdown' })).text).toBe(
			changeText('x-old', 'a-new', 'sku B.price', '2', '3')
		);
		const patch = await diffFiles(paths, { ...o, format: 'patch' });
		expect(JSON.parse(patch.text)).toEqual([
			{ op: 'replace', path: '/1/price', value: 3 }
		]);
	});

	it('writes numbers with their decimals as in the files, in the list and the patch', async () => {
		const files = {
			'old.csv': 'sku;price;note\nA;16,90;x\nB;2,00;x\nC;1 004,40;x\n',
			'new.csv': 'sku;price;note\nN;5,00;x\nA;17,40;x\nB;2,00;x\n'
		};
		const comma = await diffFiles(write(files), { ...o, format: 'markdown' });
		const list = [
			'- `sku A.price`: `16.90` → `17.40`',
			'- `sku C` removed, was `{"sku":"C","price":1004.40,"note":"x"}`',
			'- `sku N` added: `{"sku":"N","price":5.00,"note":"x"}`'
		];
		expect(comma.text.trim().split('\n').slice(2)).toEqual(list);
		const patch = await diffFiles(write(files), { ...o, format: 'patch' });
		expect(patch.text).toContain('"value": 17.40\n');
		expect(patch.text).toContain('"price": 5.00');
		expect(JSON.parse(patch.text)[0].value).toBe(17.4);
		// JSON files, lists inside them, and a change that was expected.
		const json = await diffFiles(
			write({
				'a.json': '{ "total": 16.90, "rates": [1.50, 2], "fee": 1.10 }',
				'b.json': '{ "total": 17.00, "rates": [1.70, 2, 3.00], "fee": 1.20 }'
			}),
			{
				...o,
				format: 'markdown',
				auiText:
					'{ "$": { "expected": { "$": { "fee": { "from": 1.1, "to": 1.2 } } } } }'
			}
		);
		expect(json.text.split('\n').filter((l) => l.startsWith('- '))).toEqual([
			'- `total`: `16.90` → `17.00`',
			'- `rates.0`: `1.50` → `1.70`',
			'- `rates.3.00` added: `3.00`',
			'- `fee`: `1.10` → `1.20`'
		]);
	});

	it('two CSV exports: a number counts by its value, however many decimals are written in either file', async () => {
		// `2.30` beside `1.5` alone reads as a version; beside the other file's numbers, as a number.
		const paths = write({
			'old.csv': 'id,amount\nA,1.5\nB,406.624\nC,1643.9\n',
			'new.csv': 'id,amount\nA,1.5\nB,406.62\nC,1643.90\n'
		});
		expect((await diffFiles(paths, { ...o, format: 'markdown' })).text).toBe(
			changeText('old', 'new', 'id B.amount', '406.624', '406.62')
		);
		const within = await diffFiles(paths, {
			...o,
			format: 'markdown',
			auiText: '{ "amount": { "compare": { "tolerance": 0.01 } } }'
		});
		expect(within.text).toContain(t('patch.noneCompared'));
	});

	it('says of files with the same data that they aren’t the same letter by letter', async () => {
		const textOf = async (files: Record<string, string>) =>
			(await diffFiles(write(files), { ...o, format: 'markdown' })).text;
		const said = t('compare.sameData');
		const a = '# one\na: 1\n';
		expect(await textOf({ 'a.yaml': a, 'b.yaml': '# two\na: 1\n' })).toContain(
			said
		);
		expect(await textOf({ 'a.yaml': a, 'b.yaml': a })).not.toContain(said);
		expect(await textOf({ 'a.yaml': a, 'b.yaml': 'a: 2\n' })).not.toContain(
			said
		);
	});

	it('names a value as the page does, the value as written beside it in the patch', async () => {
		const log = (level: number) =>
			`{"id":1,"level":${level},"time":1,"msg":"a"}\n{"id":2,"level":30,"time":1,"msg":"b"}\n`;
		const logs = write({ 'a.ndjson': log(40), 'b.ndjson': log(50) });
		expect((await diffFiles(logs, { ...o, format: 'markdown' })).text).toBe(
			changeText('a', 'b', 'id 1.level', 'warn', 'error')
		);
		const patch = await diffFiles(logs, { ...o, format: 'patch' });
		expect(JSON.parse(patch.text)).toEqual([
			{ op: 'replace', path: '/0/level', value: 50, text: 'error' }
		]);
		// An aui file's names, over two objects: two values of one name each say which they are.
		const named = await diffFiles(
			write({ 'x.json': '{"s":"P","n":1}', 'y.json': '{"s":"PD","n":2}' }),
			{
				...o,
				format: 'markdown',
				auiText: '{ "s": { "values": { "P": "Paid", "PD": "Paid" } } }'
			}
		);
		expect(named.text).toContain('`s`: `Paid · P` → `Paid · PD`');
		expect(named.text).toContain('`n`: `1` → `2`');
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

	it('reads the folder’s aui.json, and none with --data-only', async () => {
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

	it('says once what is wrong in the folder’s aui.json, given with the files too', async () => {
		const [a, b, aui] = write({
			'a.json': '{"id": 1, "at": "x"}',
			'b.json': '{"id": 2, "at": "y"}',
			'aui.json': '{ "at": { "compare": false, "nope": 1 } }'
		});
		const { text, warnings } = await diffFiles([a, b, aui], {
			...o,
			format: 'patch'
		});
		expect(patchPaths(text)).toEqual(['/id']);
		expect(warnings.filter((w) => w.includes('aui.json'))).toHaveLength(1);
	});

	it('reads the aui.json in each file’s own folder, never the folder that holds both', async () => {
		const [a, b] = write({
			'prod/a.json': '{"id": 1, "at": "x", "by": "p"}',
			'test/b.json': '{"id": 2, "at": "y", "by": "q"}',
			'aui.json': '{ "at": { "compare": false } }',
			'prod/aui.json': '{ "by": { "compare": false } }'
		});
		const { text } = await diffFiles([a, b], { ...o, format: 'patch' });
		expect(patchPaths(text)).toEqual(['/id', '/at']);
	});

	it('reads each data file’s own aui file beside it, and names what it says wrong', async () => {
		const [a, b] = write({
			'a.json': '{"id": 1}',
			'b.json': '{"id": 2}',
			'a.aui.json': '{ "id": { "bogus": 1 } }',
			'b.aui.json': '{ "id": { "worse": 1 } }'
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

	it.each<[string, Record<string, string>, object, string]>([
		[
			'of an item in two lists',
			{
				'a.csv': 'id,salary\nE04,2800\nE17,3000\n',
				'b.csv': 'id,salary\nE04,2800\nE17,3000\n'
			},
			{ E17: { salary: { from: 3000, to: 3300, note: 'Raise.' } } },
			'- `id E17.salary`: expected `3000` → `3300`, found `3000` (Raise.)'
		],
		[
			'in an object',
			{
				'a.json': '{"staff": {"E17": {"salary": 3000}}}',
				'b.json': '{"staff": {"E17": {"salary": 3600}}}'
			},
			{ '$.staff.E17': { salary: { from: 3000, to: 3300 } } },
			'- `staff.E17.salary`: expected `3000` → `3300`, found `3600`'
		],
		[
			'on an item of a plain list',
			{ 'a.json': '{"tags": ["a", "b"]}', 'b.json': '{"tags": ["a", "b"]}' },
			{ '$.tags': { '1': { from: 'b', to: 'c' } } },
			'- `tags.1`: expected `b` → `c`, found `b`'
		]
	])(
		'says that an expected change %s didn’t happen',
		async (_, files, expected, line) => {
			const [a, b] = write({
				...files,
				'rules.aui.json': JSON.stringify({ $: { expected } })
			});
			const paths = [a, b, join(dirname(a), 'rules.aui.json')];
			const { text } = await diffFiles(paths, { ...o, format: 'markdown' });
			expect(text.split(`**${t('patch.missedHeading')}**`)[1].trim()).toBe(
				line
			);
			const patch = await diffFiles(paths, { ...o, format: 'patch' });
			expect(patch.warnings.join('\n')).toContain('An expected change');
		}
	);

	it("compares two images' details, as the app does under them; the field naming each file is no difference", async () => {
		const pair = join(
			import.meta.dirname,
			'../../../packages/images/src/examples/images-and-sound/landing-page-light-and-dark'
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
