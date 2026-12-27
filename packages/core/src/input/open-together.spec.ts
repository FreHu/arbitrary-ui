import { t as say } from '../i18n/language.svelte';
import { describe, expect, it } from 'vitest';
import { masked, queried } from '../infer/as-shown';
import { parseJson } from '../infer/json';
import { madeUpToken, TOKEN_SIGNATURE } from '../infer/token-testing';
import { parseResponse } from '../infer/wire';
import { openTogether, type TogetherFile } from './open-together';

const json = (v: unknown) => JSON.stringify(v);

const rules = json({
	$: { compare: { trim: true } },
	requestId: { compare: false },
	total: { label: 'Total' }
});

const pair: TogetherFile[] = [
	{ name: 'call.first.json', text: json({ requestId: 'a', total: 1 }) },
	{ name: 'call.second.json', text: json({ requestId: 'b', total: 2 }) }
];

describe('openTogether', () => {
	it('names the one data file, its aui file and schema beside it, so its name says how to read it', () => {
		const notes = [
			{ name: 'notes.md', text: '# Notes' },
			{ name: 'notes.aui.json', text: '{}' },
			{ name: 'notes.schema.json', text: '{}' }
		];
		expect(openTogether(notes).name).toBe('notes.md');
		expect(openTogether(pair).name).toBeUndefined();
	});

	it('names the comparison’s own aui file, counts its rules and adds the view the files ask for', () => {
		const t = openTogether([...pair, { name: 'api.aui.json', text: rules }]);
		expect(t.auiName).toBe('api.aui.json');
		expect(t.rules).toMatchObject({ names: ['api.aui.json'], count: 2 });
		expect(parseJson(t.auiText!)).toMatchObject({ $: { view: 'pivot' } });
		expect(t.auiInvalid).toBe(false);
		expect(t.problems).toEqual([]);
	});

	it('names no rules where the comparison’s aui file sets none, or there is no comparison', () => {
		const labels = {
			name: 'api.aui.json',
			text: json({ total: { label: 'T' } })
		};
		expect(openTogether([...pair, labels]).rules?.count).toBe(0);
		expect(
			openTogether([pair[0], { name: 'call.first.aui.json', text: rules }])
				.rules
		).toBeUndefined();
	});

	it('names a compared file’s own aui file and a folder’s aui.json opened with them where their rules apply', () => {
		const own = { name: 'call.first.aui.json', text: rules };
		expect(openTogether([...pair, own]).rules).toMatchObject({
			names: ['call.first.aui.json'],
			count: 2
		});
		const t = openTogether([
			...pair,
			own,
			{ name: 'call.second.aui.json', text: rules },
			{
				name: 'api.aui.json',
				text: json({ requestId: { compare: { trim: true } } })
			},
			{ name: 'aui.json', text: json({ total: { compare: false } }) }
		]);
		// `requestId` counts once, the comparison's own; both compared files set `$` alike, each named.
		expect(t.rules).toMatchObject({
			names: [
				'api.aui.json',
				'call.first.aui.json',
				'call.second.aui.json',
				'aui.json'
			],
			count: 3
		});
	});

	it('names no file whose rules disagree, as none of them applies', () => {
		const t = openTogether([
			...pair,
			{
				name: 'call.first.aui.json',
				text: json({ requestId: { compare: false } })
			},
			{
				name: 'call.second.aui.json',
				text: json({ requestId: { compare: { trim: true } } })
			}
		]);
		expect(t.rules).toMatchObject({ names: [], count: 0 });
	});

	it('says when the files compared aren’t the same letter by letter', () => {
		const [{ text }] = pair;
		const of = (second: string) =>
			openTogether([
				{ name: 'a.json', text },
				{ name: 'b.json', text: second }
			]).rules;
		expect(of(`${text}\n`)?.textsDiffer).toBe(true);
		expect(of(text)).toBeUndefined();
	});

	it('names the keys a compared file writes twice, only the last of which is compared', () => {
		const twice = '{ "a": 1, "a": 2, "in": { "b": 1, "b": 1 } }';
		for (const other of [
			{ name: 'y.json', text: '{ "a": 2 }' },
			{ name: 'y.yaml', text: 'a: 2\na: 3\n' }
		])
			expect(
				openTogether([{ name: 'x.json', text: twice }, other]).rules?.leftOut
			).toEqual([
				say('compare.leftOutTwice', {
					names: other.name.endsWith('yaml')
						? 'x.a, x.in.b, and y.a'
						: 'x.a and x.in.b'
				})
			]);
	});

	it('lays the folders’ aui.json under the parts’ own, under the comparison’s, in the reader’s language', () => {
		const t = openTogether(
			[
				...pair,
				{
					name: 'call.first.aui.json',
					text: json({ total: { label: 'First total', format: 'chip' } })
				},
				{
					name: 'api.aui.json',
					text: json({ total: { label: { en: 'Sum', cs: 'Součet' } } })
				}
			],
			{
				folders: [
					{
						path: 'aui.json',
						text: json({ total: { label: 'Far', description: 'Far' } })
					}
				]
			}
		);
		const options = t.optionsIn('cs');
		expect(options.total).toMatchObject({
			label: 'Součet',
			description: 'Far'
		});
		expect(options['$.first.total']).toMatchObject({ format: 'chip' });
	});

	it('leaves out a folder’s aui.json the folders already read, so it is said wrong once', () => {
		const folder = json({ total: { label: 'Total', nope: 1 } });
		const t = openTogether(
			[
				{ ...pair[0], path: 'calls/call.first.json' },
				{ name: 'aui.json', text: folder, path: 'calls/aui.json' },
				{ ...pair[1], path: 'calls/call.second.json' }
			],
			{ folders: [{ path: 'calls/aui.json', text: folder }] }
		);
		expect(t.problems).toHaveLength(1);
		expect(t.problems[0].name).toBe('calls/aui.json');
		// Indexes still count the files as given.
		expect(t.sources.map((s) => s.index)).toEqual([0, 2]);
	});

	it('applies a folder’s aui.json opened with the files from elsewhere as their folder’s, never as the comparison’s', () => {
		const t = openTogether([
			...pair,
			{
				name: 'aui.json',
				text: json({ total: { label: 'T', nope: 1 } })
			}
		]);
		expect(t.auiName).toBeUndefined();
		expect(t.optionsIn('en').total).toMatchObject({ label: 'T' });
		expect(t.problems.map((p) => p.name)).toEqual(['aui.json']);
	});

	it('compares the aui.json of a folder and of one in it, neither as options of the other', () => {
		const t = openTogether([
			{ name: 'aui.json', path: 'aui.json', text: '{"id": {"label": "A"}}' },
			{ name: 'aui.json', path: 'q3/aui.json', text: '{"id": {"label": "B"}}' }
		]);
		expect(t.sources).toHaveLength(2);
		expect(t.auiName).toBeUndefined();
		expect(t.optionsIn('en').id).toBeUndefined();
	});

	it('compares no folder’s aui.json picked with data, numbered by VS Code or not', () => {
		const at = (dir: string, name: string, n: number, text: unknown) => ({
			name: name.replace('.', ` (${n}).`),
			path: `${dir}/${name}`,
			text: json(text)
		});
		const label = json({ total: { label: 'Total' } });
		const t = openTogether(
			[
				at('a', 'orders.json', 1, { total: 1 }),
				at('a', 'aui.json', 1, { total: { label: 'Total' } }),
				at('b', 'orders.json', 2, { total: 2 }),
				at('b', 'aui.json', 2, { total: { label: 'Total' } })
			],
			{
				folders: ['a', 'b'].map((d) => ({ path: `${d}/aui.json`, text: label }))
			}
		);
		expect(t.sources.map((s) => s.index)).toEqual([0, 2]);
		expect(t.auiName).toBeUndefined();
	});

	it('names the aui file a lone data file takes: its own before one naming no file', () => {
		const t = openTogether([
			{ name: 'orders.json', text: '[]' },
			{ name: 'aui.json', text: json({ total: { label: 'Folder' } }) },
			{ name: 'orders.aui.json', text: json({ total: { label: 'Own' } }) }
		]);
		expect(t.auiName).toBe('orders.aui.json');
		expect(t.optionsIn('en').total).toMatchObject({ label: 'Own' });
	});

	it('names what the comparison’s aui file says wrong after it, and marks one that isn’t JSON', () => {
		const wrong = openTogether([
			...pair,
			{ name: 'api.aui.json', text: json({ total: { pinned: 'sideways' } }) }
		]);
		expect(wrong.problems.map((p) => p.name)).toEqual(['api.aui.json']);
		const broken = openTogether([...pair, { name: 'api.aui.json', text: '{' }]);
		expect(broken.auiInvalid).toBe(true);
	});

	it('applies a folder’s aui.json to each file compared: its paths under each, its entries that match one', () => {
		const t = openTogether(pair, {
			folders: [
				{
					path: 'aui.json',
					text: json({
						'$.total': { label: 'T' },
						$: {
							files: [
								{ $: { match: 'call.*.json' }, requestId: { hidden: true } }
							]
						}
					})
				}
			]
		});
		const options = t.optionsIn('en');
		expect(options['$.first.total']).toEqual({ label: 'T' });
		expect(options['$.second.total']).toEqual({ label: 'T' });
		expect(options['$.total']).toBeUndefined();
		expect(options.requestId).toEqual({ hidden: true });
		expect(t.problems).toEqual([]);
	});

	it('applies a `compare` on a path of a folder’s aui.json to every file compared', () => {
		const folder = json({
			'$.requestId': { compare: false, label: 'Request' }
		});
		const t = openTogether(pair, {
			folders: [{ path: 'aui.json', text: folder }]
		});
		const options = t.optionsIn('en');
		expect(options['$[].requestId']).toEqual({ compare: false });
		expect(options['$.first.requestId']).toEqual({ label: 'Request' });
		const opened = openTogether([...pair, { name: 'aui.json', text: folder }]);
		expect(opened.rules).toMatchObject({ names: ['aui.json'], count: 1 });
	});

	it('matches a folder’s entries by the file’s own name, whatever name the comparison shows', () => {
		const aui = (match: string) =>
			JSON.stringify({
				$: { files: [{ $: { match }, email: { mask: 'redact' } }] }
			});
		const books = (email: string) => JSON.stringify({ Sheet1: [{ email }] });
		const cases: [string, string, (email: string) => string][] = [
			['may.csv', 'may*.csv', (email) => `id,email\n1,${email}\n`],
			['may.csv', 'may.csv', (email) => `id,email\n1,${email}\n`],
			['may.xlsx', 'may*', books],
			['may.xlsx', 'may.xlsx', books]
		];
		for (const [file, match, text] of cases)
			for (const shown of [
				[`north/${file}`, `south/${file}`],
				[
					file.replace('.', ' (Last commit).'),
					file.replace('.', ' (Working tree).')
				],
				[file, file]
			])
				for (const sep of ['/', '\\']) {
					const dirs = shown[0].includes('commit')
						? ['north', 'north']
						: ['north', 'south'];
					const folders = [...new Set(dirs)].map((dir) => ({
						path: `${dir}/aui.json`,
						text: aui(match)
					}));
					const files = ['ann@x.com', 'bob@x.com'].map((email, i) => ({
						name: shown[i],
						path: [dirs[i], file].join(sep),
						text: text(email),
						...(file.endsWith('xlsx') && { fromBytes: true })
					}));
					const said = `${match} for ${shown.join(' and ')}`;
					for (const t of [
						openTogether(files, { folders }),
						// The same aui.json opened among them.
						openTogether([...files, { name: 'aui.json', text: aui(match) }])
					]) {
						const options = t.optionsIn('en');
						expect(options.email, said).toMatchObject({ mask: 'redact' });
						expect(
							json(queried(masked(parseResponse(t.text).value, options))),
							said
						).not.toContain('@x.com');
					}
				}
	});

	it('applies the entries of a folder’s aui.json opened with one data file that match it', () => {
		const t = openTogether([
			{ name: 'statement-2026-12.csv', text: 'amount\n3\n' },
			{
				name: 'aui.json',
				text: json({
					$: {
						files: [
							{ $: { match: 'statement-*.csv' }, amount: { label: 'Paid' } },
							{ $: { match: 'orders.json' }, amount: { hidden: true } }
						]
					}
				})
			}
		]);
		expect(t.optionsIn('en').amount).toEqual({ label: 'Paid' });
		expect(t.problems).toEqual([]);
	});

	it('says each problem once, though two layers say it', () => {
		const text = json({ total: { nope: 1 } });
		const t = openTogether([...pair, { name: 'aui.json', text }], {
			folders: [{ path: 'aui.json', text }]
		});
		expect(t.problems).toHaveLength(1);
	});

	describe('of a token', () => {
		const works = madeUpToken({ sub: 'ann', aud: 'orders' });
		const fails = madeUpToken({ sub: 'ann', aud: 'stock' });

		it('compares it by its claims, whatever its file is called, and says which are tokens', () => {
			for (const names of [
				['works.jwt', 'fails.jwt'],
				['works.txt', 'fails.txt'],
				['works', 'fails'],
				['works.json', 'fails.json']
			]) {
				const t = openTogether(
					[works, fails].map((text, i) => ({ name: names[i], text })),
					{ inOrder: true }
				);
				expect(t.skipped).toEqual([]);
				expect(parseJson(t.text)).toMatchObject({
					works: { payload: { aud: 'orders' } },
					fails: { payload: { aud: 'stock' } }
				});
				expect(t.text).not.toContain(TOKEN_SIGNATURE);
				expect(t.optionsIn('en').$).toMatchObject({ view: 'pivot' });
				expect(t.tokens).toMatchObject([
					{ name: 'works', token: { kind: 'signed' } },
					{ name: 'fails', token: { kind: 'signed' } }
				]);
			}
		});

		it('compares it with JSON too, and finds a claim’s part of its text', () => {
			const t = openTogether([
				{ name: 'token.json', text: works },
				{ name: 'claims.json', text: json({ payload: { aud: 'stock' } }) }
			]);
			expect(t.tokens?.map((n) => n.name)).toEqual(['token']);
			const hit = t.sourceAt(['token', 'payload', 'aud']);
			expect(works.slice(hit?.range?.start, hit?.range?.end)).toBe(
				works.split('.')[1]
			);
		});

		it('names no token where there is none', () => {
			expect(openTogether(pair)).not.toHaveProperty('tokens');
		});
	});

	it('reads JSON behind a guard, and a table in a text file, as the page does alone', () => {
		const t = openTogether([
			{ name: 'a.json', text: ')]}\'\n{"n": 1}' },
			{ name: 'b.json', text: '{"n": 2}' }
		]);
		expect(t.skipped).toEqual([]);
		expect(parseJson(t.text)).toEqual({ a: { n: 1 }, b: { n: 2 } });
		const tables = openTogether([
			{ name: 'a.txt', text: 'id,n\n1,2\n2,3\n' },
			{ name: 'b.txt', text: 'id,n\n1,5\n2,3\n' }
		]);
		expect(tables.optionsIn('en').$).toMatchObject({ view: 'diff' });
	});

	it('still leaves out prose beside data, with why', () => {
		const t = openTogether([
			{ name: 'a.txt', text: 'hello world' },
			{ name: 'b.json', text: '{"n": 2}' }
		]);
		expect(t.skipped).toMatchObject([
			{ name: 'a.txt', error: expect.stringContaining('not valid JSON') }
		]);
	});

	it('maps a value back to the file it came from and back again', () => {
		const t = openTogether([{ name: 'api.aui.json', text: rules }, ...pair]);
		const hit = t.sourceAt(['second', 'total']);
		expect(hit).toMatchObject({
			index: 2,
			name: 'call.second.json',
			path: ['total']
		});
		expect(t.documentPath('call.second.json', ['total'])).toEqual([
			'second',
			'total'
		]);
		expect(t.sourceAt([])).toBeUndefined();
	});

	it('lists files that couldn’t be read apart from what the aui files say wrong', () => {
		const t = openTogether([...pair, { name: 'broken.json', text: '{' }]);
		expect(t.skipped.map((s) => s.name)).toEqual(['broken.json']);
		expect(t.problems).toEqual([]);
	});

	it('hands a lone file no reader claims to the page as it is, as the Files pane does, not to JSON', () => {
		for (const [name, text] of [
			['diagram.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>'],
			['notes.txt', 'hello'],
			['LICENSE', 'MIT License'],
			['app.ts', 'const a = 1;'],
			['page.html', '<p>hi</p>']
		] as const) {
			const t = openTogether([{ name, text }]);
			expect(t.skipped, name).toEqual([]);
			expect(t.text, name).toBe(text);
		}
	});
});
