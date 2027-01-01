import { describe, expect, it } from 'vitest';
import { parseDelimited } from '../infer/formats/csv';
import { cellReading, parseAui, type AuiOptions } from '../infer/aui';
import { parseJson, stringify } from '../infer/json';
import { masked } from '../infer/as-shown';
import { parseResponse } from '../infer/wire';
import { combineFiles } from './combine';
import {
	comparisonFiles,
	workFiles,
	workFilesWith,
	type WorkDoc
} from './work-files';
import { readBeside } from './read-beside';
import { schemaLeftOut } from './schema-note';
import { install } from '../plugins';

const csv = 'name,card\nAnn,4111111111111111\nBob,5500005555555559\n';
const doc = (over: Partial<WorkDoc> = {}): WorkDoc => ({
	name: 'orders.csv',
	text: csv,
	value: parseDelimited(csv).rows,
	auiOptions: {},
	auiText: '',
	css: '',
	schema: '',
	schemaFiles: {},
	...over
});
const names = (d: WorkDoc) => workFiles(d).map((f) => f.name);

describe('workFiles', () => {
	it('the data as written, and beside it only what has content, by the names the app reads', () => {
		expect(workFiles(doc())).toEqual([{ name: 'orders.csv', data: csv }]);
		expect(
			names(
				doc({
					auiText: '{ "card": { "label": "Card" } }',
					css: '.au-root { color: red }',
					schema: '{ "$ref": "common.schema.json" }',
					schemaFiles: { 'common.schema.json': '{}' }
				})
			)
		).toEqual([
			'orders.csv',
			'orders.aui.json',
			'orders.css',
			'orders.schema.json',
			'common.schema.json'
		]);
	});

	it('its folder’s aui file goes beside the data, with no label lost to merging it and nothing for other files', () => {
		const card = { card: { label: { sk: 'Karta' }, hidden: true } };
		const folder = `{
			// Zelda leaves in May
			"$": { "files": [
				{ "$": { "match": ["orders.csv", "nda.csv"] }, "name": { "label": "Who" } },
				{ "$": { "match": "nda.csv" }, "name": { "label": "Client" } }
			] },
			"client": { "values": { "1": "Acme Corp" } },
			${JSON.stringify(card).slice(1)}`;
		const files = workFiles(
			doc({
				auiText: '{ "name": { "label": "Name" } }',
				schemaFiles: { 'common.schema.json': '{}' },
				folderAui: [{ path: 'data/tables/aui.json', text: folder }]
			})
		);
		expect(files).toEqual([
			{ name: 'orders.csv', data: csv },
			{ name: 'orders.aui.json', data: '{ "name": { "label": "Name" } }' },
			{
				name: 'aui.json',
				data: `${stringify(
					{
						$: {
							files: [{ $: { match: 'orders.csv' }, name: { label: 'Who' } }]
						},
						...card
					},
					'\t'
				)}\n`
			},
			{ name: 'common.schema.json', data: '{}' }
		]);
	});

	it('a schema its folder’s aui file names goes under the data’s name, which is read before that one', async () => {
		const files = workFiles(
			doc({
				schema: '{ "title": "Shared" }',
				folderAui: [
					{ path: 'aui.json', text: '{ "$": { "schema": "shop.json" } }' }
				]
			})
		);
		const unzipped = new Map(files.map((f) => [f.name, f.data as string]));
		const read = await readBeside(
			{
				read: (p) => {
					const text = unzipped.get(p);
					return Promise.resolve(
						text === undefined ? undefined : new TextEncoder().encode(text)
					);
				}
			},
			'orders.csv'
		);
		expect(read.schema).toBe('{ "title": "Shared" }');
		expect(
			schemaLeftOut({ name: 'orders.csv', text: csv, ...read }, read)
		).toBeUndefined();
	});

	it('a folder’s aui file goes where something in it applies, and not at all where nothing does', () => {
		const beside = (text: string) =>
			names(doc({ folderAui: [{ path: 'tables/aui.json', text }] }));
		expect(beside('{ "$": { "view": "table" } }')).toEqual([
			'orders.csv',
			'aui.json'
		]);
		expect(beside('{ "client": { "label": "Client" } }')).toEqual([
			'orders.csv'
		]);
	});
});

it.each(['d/t.csv', 'd//t.csv', 'd/./t.csv'])(
	'a folder’s aui file goes with what it says of a file the document embeds from a folder below: %s',
	async (path) => {
		const files: Record<string, string> = {
			'd/t.csv': 'email,ms\nann@example.com,1\n'
		};
		const text = `[T](${path} "embed")\n`;
		const aui =
			'{ "email": { "mask": "redact" }, "ms": { "label": "Took" }, "client": { "label": "Client" } }';
		const { files: zipped } = await workFilesWith(
			doc({
				name: 'note.md',
				text,
				value: parseResponse(text, 'note.md').value,
				auiOptions: parseAui(aui).auiOptions,
				folderAui: [{ path: 'aui.json', text: aui }]
			}),
			{
				files: Object.keys(files),
				read: (p) =>
					Promise.resolve(
						p in files ? new TextEncoder().encode(files[p]) : undefined
					)
			}
		);
		const beside = zipped.find((f) => f.name === 'aui.json');
		expect(parseJson(String(beside?.data ?? '{}'))).toEqual({
			email: { mask: 'redact' },
			ms: { label: 'Took' }
		});
	}
);

it('a zip takes a file the aui file’s options use, and none its words or comments mention', async () => {
	const files = ['a.png', 'b.png', 's.json', 'money.json', 'salaries.json'];
	const auiText = `{
		// salaries.json stays here
		"$": {
			"heading": "Team costs, without salaries.json",
			"notes": { "Ann": "See salaries.json" },
			"schema": "s.json",
			"compute": { "icon": "if(n > 1, 'a.png', './b.png')", "why": "'not salaries.json'" }
		},
		"n": { "label": "salaries.json", "description": "salaries.json", "values": { "1": "salaries.json" } }
	}`;
	const { files: zipped } = await workFilesWith(
		doc({ name: 'd.json', text: '[{"n":1}]', value: [{ n: 1 }], auiText }),
		{
			files,
			read: (p) =>
				Promise.resolve(
					files.includes(p)
						? new TextEncoder().encode(
								p === 's.json'
									? '{"description":"salaries.json","items":{"$ref":"money.json#/x"}}'
									: '{}'
							)
						: undefined
				)
		}
	);
	expect(
		zipped
			.map((f) => f.name)
			.filter((n) => files.includes(n))
			.sort()
	).toEqual(['a.png', 'b.png', 'money.json', 's.json']);
});

describe('data with masks', () => {
	const SECRET = 'ann.secret@example.com';
	const MASK = 'a•••@example.com';
	/** Stands in comments, which go as written. */
	const OTHER = 'bob@example.com';
	const email = { email: { mask: 'email' as const } };
	/** Hands over the data file `name` that holds `text`, read and masked as `auiOptions` say. */
	const handed = (
		name: string,
		text: string,
		auiOptions: AuiOptions = email
	) => {
		const { value } = parseResponse(text, name, cellReading(auiOptions));
		const [file] = workFiles(doc({ name, text, value, auiOptions }));
		return { name: file.name, text: String(file.data) };
	};

	it.each([
		[
			'its separator, quotes, line ends and byte order mark',
			`\uFEFFname;email;note\r\n"Ann";"${SECRET}";"a ""b"""\r\n Bob ;${SECRET};\r\n`
		],
		[
			'its tabs, and no line end',
			`name\temail\nAnn\t${SECRET}\nBob\t${SECRET}`
		],
		['its sep= line', `sep=;\nname;email\nAnn;${SECRET}\nBob;${SECRET}\n`],
		[
			'blank lines and a header written again',
			`name,email\nAnn,${SECRET}\n\nname,email\nBob,${SECRET}\n`
		],
		[
			'details above the table',
			`Report:;People\nMade by:;Ann\n\nname;email;age;city\nAnn;${SECRET};5;Brno\nBob;${SECRET};6;Brno\nCid;;7;Brno\n`
		],
		[
			'a totals row',
			`name,email,n\nAnn,${SECRET},1\nBob,${SECRET},2\nCid,${SECRET},4\nTotal,,7\n`
		],
		[
			'several tables, each under its title',
			`People\nname,email\nAnn,${SECRET}\nBob,${SECRET}\n\nOrders\nid,email,n\n1,${SECRET},2\n2,${SECRET},3\n`
		],
		[
			'[Name] sections',
			`[Header]\nemail,${SECRET}\nRun,5\n\n[Data]\nid,email,n\n1,${SECRET},2\n2,${SECRET},3\n`
		],
		[
			'a statement keyed by section',
			`Trades,Header,id,email\nTrades,Data,1,${SECRET}\nTrades,Data,2,${SECRET}\nFees,Header,email,fee\nFees,Data,${SECRET},3\n`
		]
	])('a CSV stays a CSV, masked in its cells alone: %s', (_, text) => {
		expect(handed('people.csv', text)).toEqual({
			name: 'people.csv',
			text: text.replaceAll(SECRET, MASK)
		});
	});

	it('a CSV’s title and notes go as written, as a mask covers a field', () => {
		const text = `People of ${SECRET}\nname,email,n\nAnn,x@example.com,1\nBob,y@example.com,2\n\nMade by ${SECRET} today\n`;
		expect(handed('people.csv', text).text).toBe(
			text.replace('x@', 'x•••@').replace('y@', 'y•••@')
		);
	});

	it('a CSV in the file’s own regional format, or without a header, by its aui file', () => {
		expect(
			handed(
				'a.csv',
				'id;amount;card\n1;1.234,50;4111 1111\n2;2,5;5500 2222\n',
				{
					$: { sourceLocale: 'de' },
					card: { mask: 'redact' }
				}
			).text
		).toBe('id;amount;card\n1;1.234,50;••••••••\n2;2,5;••••••••\n');
		expect(
			handed('a.csv', `Ann,${SECRET}\nBob,${SECRET}\n`, {
				$: { header: false },
				'column 2': { mask: 'email' }
			}).text
		).toBe(`Ann,${MASK}\nBob,${MASK}\n`);
	});

	it('a grid’s cell, by its column’s letter', () => {
		const text = `People\n\n,,${SECRET}\n1,2,3,4\nx\n5,6\n`;
		const { value } = parseResponse(text, 'g.csv');
		expect(value).toContainEqual({ Row: 3, C: SECRET });
		expect(handed('g.csv', text, { C: { mask: 'redact' } }).text).toBe(
			'People\n\n,,••••••••\n1,2,••••••••,4\nx\n5,6\n'
		);
	});

	it('numbers among empty cells', () => {
		expect(
			handed('a.csv', 'id,card\n1,4111111111111111\n2,\n3,5500005555555559\n', {
				card: { mask: 'redact' }
			})
		).toEqual({
			name: 'a.csv',
			text: 'id,card\n1,••••••••\n2,\n3,••••••••\n'
		});
	});

	it.each([
		[
			'stray quotes',
			`name,email\n"Ann" x,${SECRET}\nBob,b@example.com\nCid,c@example.com\n`
		],
		[
			'a quote never closed',
			`name,email\nBob,b@example.com\nAnn,"${SECRET}\nCid,c@example.com\n`
		],
		[
			'a row with more fields than the header',
			`name,email\nBob,b@example.com\nCid,c@example.com\nDan,d@example.com\nEve,e@example.com\nAnn,${SECRET},x\n`
		]
	])('a CSV with %s goes as JSON', (_, text) => {
		const file = handed('people.csv', text);
		expect(file.name).toBe('people.json');
		expect(file.text).not.toContain('ann.secret');
		expect(parseJson(file.text)).toBeTypeOf('object');
	});

	it('a CSV whose totals would be told from its items no more goes as JSON', () => {
		const file = handed('a.csv', 'name,n\nAnn,1\nBob,2\nCid,4\n,7\n', {
			n: { mask: 'redact' }
		});
		expect(file.name).toBe('a.json');
	});

	it('JSON lines keep their format, numbers as written', () => {
		expect(
			handed(
				'a.ndjson',
				`{"email":"${SECRET}","n":1.50}\n{"email":"b@example.com","n":2}\n`
			)
		).toEqual({
			name: 'a.ndjson',
			text: `{"email":"${MASK}","n":1.50}\n{"email":"b•••@example.com","n":2}\n`
		});
	});

	it.each([
		[
			'a.jsonc',
			'comments, spacing and a trailing comma',
			`// Of ${OTHER}\n{\n\t"email" : "${SECRET}", // ${OTHER}\r\n\t"n": [1.50,  2],\n}\n`
		],
		['a.json', 'one line', `{"n":1.50,"a":{"email":"${SECRET}"}}`],
		[
			'a.yaml',
			'comments, quotes and spacing',
			`# Of ${OTHER}\nn:   1.50 # one\nlist: [ "a", 'b' ]\npeople:\n- email: ${SECRET}   # ${OTHER}\n  name: 'Ann'\n- {name: "Bob", email: ${SECRET}}\n`
		],
		[
			'a.yaml',
			'the quotes a value has',
			`- email: "${SECRET}"\n- email: '${SECRET}'\r\n- email: !!str ${SECRET}\n`
		],
		[
			'a.yaml',
			'several documents',
			`%YAML 1.2\n---\nemail: ${SECRET}\n...\n---\n# two\nemail: ${SECRET}\n`
		],
		[
			'a.yaml',
			'an anchored value, masked wherever it is used',
			`base: &b\n  email: &e ${SECRET}\nown:\n  <<: *b\n  n: 1\nmore:\n  email: *e\n`
		]
	])('%s keeps all but the masked values as written: %s', (name, _, text) => {
		expect(handed(name, text)).toEqual({
			name,
			text: text.replaceAll(SECRET, MASK)
		});
	});

	it('a number masked in JSON becomes a text, and a list or an object one mask', () => {
		const redact = {
			card: { mask: 'redact' as const },
			all: { mask: 'redact' as const }
		};
		expect(
			handed(
				'a.jsonc',
				'{ "card": 4111, /* a */ "all": [1, { "card": 2 }], "n": 1 }',
				redact
			).text
		).toBe('{ "card": "••••••••", /* a */ "all": "••••••••", "n": 1 }');
		expect(
			handed(
				'a.yaml',
				'card: 4111 # a\nall:\n- 1\n- card: 2\nn:\n  all:\n    x: 1\n  b: [ {all: [1, 2]} ]\n',
				redact
			).text
		).toBe(
			'card: •••••••• # a\nall:\n  ••••••••\nn:\n  all:\n      ••••••••\n  b: [ {all: ••••••••} ]\n'
		);
	});

	it('a block or folded text in YAML, whatever follows it', () => {
		expect(
			handed(
				'a.yaml',
				`a:\n  email: |\n    ${SECRET}\n    two\n\n  n: 1 # one\nb:\n  email: >-\n    ${SECRET}\n`,
				{ email: { mask: 'redact' } }
			).text
		).toBe('a:\n  email: ••••••••\n\n  n: 1 # one\nb:\n  email: ••••••••\n');
	});

	it.each([
		['the anchor’s field has no mask', `x: &d ${SECRET}\nemail: *d\n`],
		['the alias’s field has none', `email: &d ${SECRET}\nx: *d\n`],
		[
			'a merge brings it in under a place with a mask alone',
			`base: &b\n  mail: ${SECRET}\nown:\n  <<: *b\n`,
			{ '$.own.mail': { mask: 'email' as const } }
		],
		[
			'the masked value holds an anchor used elsewhere',
			`email:\n  a: &d ${SECRET}\nx: *d\n`
		],
		['a key is written twice', `email: ${SECRET}\nn: 1\nn: 2\n`]
	])(
		'YAML is written anew where %s',
		(_, text, auiOptions: AuiOptions = email) => {
			const file = handed('a.yaml', `# one\n${text}`, auiOptions);
			expect(file.name).toBe('a.yaml');
			expect(file.text).not.toMatch(/# one|[&*]/);
			const { value } = parseResponse(text, 'a.yaml');
			expect(parseResponse(file.text, 'a.yaml').value).toEqual(
				masked(value, auiOptions)
			);
		}
	);

	it.each([
		['a.toml', `email = "${SECRET}"\n`],
		['a.xml', `<a><email>${SECRET}</email></a>`],
		['a.log', `level=info email=${SECRET}\nlevel=warn email=${SECRET}\n`]
	])('%s goes as JSON', (name, text) => {
		const file = handed(name, text);
		expect(file.name).toBe('a.json');
		expect(file.text).toContain(MASK);
		expect(file.text).not.toContain(SECRET);
	});
});

describe('comparisonFiles', () => {
	const v1 = '{ "a": 1 }';
	const v2 = '{ "a": 2 }';
	const files = [
		{ name: 'config.v1.json', data: v1 },
		{ name: 'config.v1.aui.json', data: '{ "a": { "label": "A" } }' },
		{ name: 'config.v2.json', data: new TextEncoder().encode(v2) }
	];
	const combined = combineFiles([
		{ name: 'config.v1.json', text: v1 },
		{ name: 'config.v2.json', text: v2 }
	]);
	const comparison = {
		files,
		text: combined.text,
		auiText: combined.auiText!
	};
	const shown = (over: Partial<WorkDoc> = {}) =>
		doc({
			name: 'config.v1 + config.v2.json',
			text: combined.text,
			value: parseJson(combined.text),
			auiText: combined.auiText,
			...over
		});

	it('each file compared, with what was opened beside it, as read', () => {
		expect(comparisonFiles(comparison, shown())).toEqual(files);
	});

	it('the combined document once the data, options or CSS changed, or a mask hides something', () => {
		for (const over of [
			{ text: `${combined.text} ` },
			{ auiText: '{}' },
			{ css: 'td { color: red }' },
			{ auiOptions: { '$.v1.a': { mask: 'redact' as const } } }
		]) {
			const got = comparisonFiles(comparison, shown(over));
			expect(got).toEqual(workFiles(shown(over)));
			expect(got[0].name).toBe('config.v1 + config.v2.json');
		}
	});

	it.each([
		[
			'two files of one name: the second numbered',
			['a.json', 'a.json'],
			['a.json', 'a (2).json']
		],
		[
			// Or the zip would hold one of the two.
			'numbered past a name another file has',
			['a.json', 'a.json', 'a (2).json'],
			['a.json', 'a (3).json', 'a (2).json']
		]
	])('%s', (_, named, zipped) => {
		const same = named.map((name, i) => ({ name, data: String(i) }));
		expect(
			comparisonFiles(
				{ files: same, text: 'x', auiText: '' },
				doc({ text: 'x', value: 'x' })
			).map((f) => f.name)
		).toEqual(zipped);
	});
});

describe('a document a mask on "$" hides whole', () => {
	it('goes as the mask, with nothing beside it that tells what it holds', () => {
		const files = workFiles(
			doc({
				auiText: '{ "$": { "mask": "redact", "notes": { "Ann": "Left" } } }',
				auiOptions: {
					$: { mask: 'redact', heading: 'Orders', notes: { Ann: 'Left' } },
					name: { label: 'Ann or Bob' }
				},
				folderAui: [
					{ path: 'aui.json', text: '{ "name": { "label": "Ann" } }' }
				],
				schema:
					'{ "items": { "properties": { "name": { "enum": ["Ann"] } } } }',
				css: 'td { color: red }'
			})
		);
		expect(files.map((f) => f.name)).toEqual([
			'orders.json',
			'orders.aui.json',
			'orders.css'
		]);
		expect(files[0].data).toBe('"••••••••"\n');
		expect(parseJson(String(files[1].data))).toEqual({
			$: { mask: 'redact', heading: 'Orders' }
		});
	});
});

describe('workFiles of a file read from its bytes', () => {
	install({
		name: 'tunes',
		files: [
			{
				extensions: ['.tune'],
				mime: 'audio/x-tune',
				document: () => ({}),
				companion: { extension: '.lrc', join: (d) => d }
			}
		]
	});
	const original = new Uint8Array([80, 65, 82, 49, 0, 21]);
	const value = { rows: [{ card: '4111111111111111' }] };
	const bytes = (over: Partial<WorkDoc> = {}) =>
		doc({
			name: 'song.tune',
			text: JSON.stringify(value),
			value,
			original,
			...over
		});

	it('its own bytes under its own name, not the JSON they read as', () => {
		expect(workFiles(bytes())).toEqual([{ name: 'song.tune', data: original }]);
	});

	it('never those bytes once a mask hides a value in them, and never JSON under their name', () => {
		const files = workFiles(
			bytes({ auiOptions: { card: { mask: 'redact' } } })
		);
		expect(files.map((f) => f.name)).toEqual(['song.json']);
		expect(files[0].data).not.toContain('4111111111111111');
	});

	it('with the file beside it that joins its document: a song’s lyrics', async () => {
		const { files } = await workFilesWith(bytes(), {
			files: ['song.tune', 'song.lrc'],
			read: (path) => Promise.resolve(new TextEncoder().encode(path))
		});
		expect(files.map((f) => f.name)).toEqual(['song.tune', 'song.lrc']);
	});
});
