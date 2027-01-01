// Checks that no text goes out in its own format with a piece its value lacks: a mask looks at the value, so such a
// piece would go out in the clear. Searches the bytes that go out, not what they read as.
import { describe, expect, it } from 'vitest';
import { masked } from '../infer/as-shown';
import { cellReading, type AuiOptions } from '../infer/aui';
import { stringify } from '../infer/json';
import { parseResponse } from '../infer/wire';
import { HiddenValues } from './hidden-values';
import { maskedFile, masksOf } from './masked-file';
import { workFiles } from './work-files';
import { random } from '../infer/infer-testing';

const EMAIL: AuiOptions = { email: { mask: 'email' } };

/** Gives the data file of a zip of `text`, shown as `value`. */
function zipped(
	name: string,
	text: string,
	auiOptions = EMAIL,
	value = parseResponse(text, name, cellReading(auiOptions)).value
) {
	const [file] = workFiles({
		name,
		text,
		value,
		auiOptions,
		auiText: '',
		css: '',
		schema: '',
		schemaFiles: {}
	});
	return { name: file.name, text: String(file.data) };
}

/** Gives the text of the file as another document carries it, or why it stays behind. */
async function carried(name: string, text: string, auiOptions = EMAIL) {
	const file = await maskedFile(
		name,
		new TextEncoder().encode(text),
		[masksOf(auiOptions)!],
		auiOptions,
		new HiddenValues()
	);
	return typeof file === 'string' ? file : new TextDecoder().decode(file.bytes);
}

const HEAD =
	'name,email,city\nAnn,ann@example.com,Brno\nCid,cid@example.com,Praha\n';
const EMPTY = 'name,email,city\nAnn,,Brno\nCid,,Praha\n';
const BOB = 'bob.secret@example.com';

describe('a short row after a blank line, which is one of the table before', () => {
	it.each([
		['the last one', `${HEAD}\nBob,${BOB}\n`],
		[
			'with a row under it',
			`name,email,city,n\nAnn,ann@example.com,Brno,1\n\nBob,${BOB},Brno\nEve,,Brno\n`
		],
		['the only one with an address', `${EMPTY}\nBob,${BOB}\n`],
		['that starts with the masked name', `${HEAD}\nemail,${BOB}\n`]
	])('%s: goes out as CSV with its address masked', async (_, text) => {
		const file = zipped('a.csv', text);
		expect(file.name).toBe('a.csv');
		for (const out of [file.text, await carried('a.csv', text)]) {
			expect(out).toContain('@example.com');
			expect(out).not.toContain('bob.secret');
		}
	});
});

describe('a row the reader takes for the header of a table', () => {
	it.each([
		['in a [Name] section', `[Header]\nRun,5\n\n[Data]\nBob,${BOB},Brno\n`],
		[
			'with rows, in a section further on',
			`[Data]\nid,email,n\n1,ann@example.com,2\n\n[More]\nBob,${BOB},Brno\nEve,,Brno\n`
		]
	])(
		'%s: the zip holds JSON without it, and a carried file stays behind',
		async (_, text) => {
			const file = zipped('a.csv', text);
			expect(file.name).toBe('a.json');
			expect(file.text).not.toContain('bob.secret');
			expect(await carried('a.csv', text)).toBe('format');
		}
	);

	it('a row of labels under the header, which is in no item', () => {
		const rows = Array.from({ length: 6 }, (_, i) => `${i},${i}5\n`).join('');
		const text = `id,n\nBob,${BOB}\n${rows}`;
		expect(parseResponse(text, 'a.csv').value).toHaveLength(6);
		expect(zipped('a.csv', text).text).not.toContain('bob.secret');
	});
});

describe('tables whose titles are written again', () => {
	const table = (email: string) => `name,email\nAnn,${email}\n`;
	it.each([
		[
			'under title lines',
			`People\n${table('ann@example.com')}\nPeople\n${table(BOB)}\nPeople 2\nid,city\n1,Brno\n2,Praha\n`
		],
		[
			'in [Name] sections',
			`[Data]\nid,email,n\n1,ann@example.com,2\n[Data]\nid,email,n\n1,${BOB},2\n[Data 2]\nid,city,n\n1,Brno,2\n`
		],
		[
			'in a statement keyed by section',
			`Trades,Header,id,email\nTrades,Data,1,ann@example.com\nFees,Header,id,fee\nFees,Data,1,2\nTrades,Header,id,email\nTrades,Data,1,${BOB}\nTrades 2,Header,id,city\nTrades 2,Data,1,Brno\n`
		]
	])('%s: each is masked in its cells', async (_, text) => {
		const out = text.replace('ann@', 'a•••@').replace('bob.secret@', 'b•••@');
		expect(zipped('a.csv', text)).toEqual({ name: 'a.csv', text: out });
		expect(await carried('a.csv', text)).toBe(out);
	});
});

describe('text the masks hide nothing in', () => {
	it.each([
		['a.json', `{ "contact": { "email": "${BOB}" }, "contact": null }`],
		[
			'a.ndjson',
			`{"contact":{"email":"${BOB}"},"contact":null}\n{"contact":null}\n`
		],
		[
			'a.ndjson',
			`{"contact":{"email":"${BOB}"},"contact":null}\n{"n":1}\n{"n":2}\n{"n":3}\n{"n":\n`
		],
		[
			'a.ndjson',
			`\uFEFF{"contact":{"email":"${BOB}"},"contact":null}\n{"n":1}\n{"n":2}\n{"n":3}\n{"n":\n`
		],
		['a.yaml', `contact:\n  email: ${BOB}\ncontact: 1\n`],
		['a.yaml', `contact:\n  <<: { email: ${BOB} }\n  email: null\n`],
		[
			'a.log',
			`level=info email=${BOB} email= msg=in\nlevel=warn email= msg=out\n`
		]
	])(
		'%s goes out without the value a repeated key drops: %s',
		async (name, text) => {
			expect(stringify(parseResponse(text, name).value)).not.toContain(
				'bob.secret'
			);
			expect(zipped(name, text).text).not.toContain('bob.secret');
			expect(await carried(name, text)).not.toContain('bob.secret');
		}
	);

	it.each([
		['a.csv', `${EMPTY}\nMade by hand on Monday\n`],
		['a.csv', 'name,phone,city\nAnn,,Brno\nCid,,Praha\n'],
		['a.csv', 'id,email,n\n1,,NA\n2,,5\n'],
		['a.json', '// Of Ann\n{ "n": 1.50 }'],
		['a.yaml', '# Of Ann\nbase: &b\n  n: 1.50\nown:\n  <<: *b\n'],
		['a.txt', 'Dear Ann,\nsee you.\n'],
		['a.toml', '# Of Ann\nn = 1.50\n']
	])(
		'%s goes as written where the value holds all of it: %s',
		async (name, text) => {
			expect(zipped(name, text)).toEqual({ name, text });
			expect(await carried(name, text)).toBe(text);
		}
	);

	it('newer text than the value it goes with goes as that value', () => {
		const { value } = parseResponse(EMPTY, 'a.csv');
		const file = zipped('a.csv', `${EMPTY}Bob,${BOB},Brno\n`, EMAIL, value);
		expect(file.name).toBe('a.json');
		expect(file.text).not.toContain('bob.secret');
	});
});

/** Picks from a seed, and makes texts found nowhere else. */
class Made {
	#random: () => number;
	#made = 0;

	constructor(seed: number) {
		this.#random = random(seed);
	}

	int(n: number) {
		return Math.floor(this.#random() * n);
	}

	pick<T>(of: readonly T[]): T {
		return of[this.int(of.length)];
	}

	own = () => `Q${(++this.#made).toString().padStart(6, '0')}Q`;
}

/** Makes CSVs of many shapes, each cell under a heading with a text of its own. */
class Csvs extends Made {
	#cell(): string {
		const own = this.own();
		return this.pick([
			own,
			`a${own}@example.com`,
			`"say ""${own}"" now"`,
			`"one\n${own}"`,
			`"${own}, b"`,
			''
		]);
	}

	/** Makes the lines of a table; `section` starts each line of a statement keyed by section. */
	#table(section?: string): string[] {
		const width = 2 + this.int(3);
		const names = Array.from({ length: width }, (_, i) =>
			i === 1 ? 'email' : this.pick(['name', 'city', 'note', 'email', '2025'])
		);
		const line = (kind: string, cells: string[]) =>
			[...(section ? [section, kind] : []), ...cells].join(',');
		const lines = [line('Header', names)];
		for (let n = this.int(5); n > 0; n--) {
			// A blank line, and fewer cells than the header has: what may read as a table of its own.
			if (!section && !this.int(5)) lines.push('');
			const filled = this.int(4) ? width : 1 + this.int(width);
			lines.push(
				line(
					'Data',
					Array.from({ length: filled }, () => this.#cell())
				)
			);
			if (!this.int(12)) lines.push(line('Header', names));
		}
		return lines;
	}

	next(): string {
		const titles = Array.from({ length: 1 + this.int(3) }, () =>
			this.pick(['People', 'People', 'People 2'])
		);
		const shape = this.int(4);
		const lines = titles.flatMap((title) => {
			if (shape === 0) return [...this.#table(), ''];
			if (shape === 1) return [title, ...this.#table(), ''];
			if (shape === 2) return [`[${title}]`, ...this.#table()];
			return this.#table(title);
		});
		return lines.join(this.pick(['\n', '\r\n']));
	}
}

it.each([1, 2, 3])(
	'no cell of a generated CSV goes out that the masked data lacks, seed %i',
	async (seed) => {
		const csvs = new Csvs(seed);
		const kept = { zipped: 0, carried: 0 };
		for (let i = 0; i < 150; i++) {
			const text = csvs.next();
			const { value } = parseResponse(text, 'a.csv');
			const shown = stringify(masked(value, EMAIL));
			const leaks = (out: string) =>
				(out.match(/Q\d{6}Q/g) ?? []).filter((cell) => !shown.includes(cell));
			const file = zipped('a.csv', text, EMAIL, value);
			if (file.name === 'a.csv') kept.zipped++;
			expect({ text, leaks: leaks(file.text) }).toEqual({ text, leaks: [] });
			const other = await carried('a.csv', text);
			if (other !== 'format') kept.carried++;
			expect({ text, leaks: leaks(other) }).toEqual({ text, leaks: [] });
		}
		// Not by turning all of them into JSON.
		expect(Math.min(kept.zipped, kept.carried)).toBeGreaterThan(40);
	}
);

const NAMES = ['email', 'email', 'name', 'note', 'contact', 'n'];

/** Makes JSONC: comments, odd spacing, trailing commas, a key written twice now and then. */
class Jsons extends Made {
	readonly name = 'a.jsonc';

	#gap = () =>
		this.pick(['', '', ' ', '\t', '\n  ', '\r\n', ' // c\n', ' /* c */ ']);

	#value(depth: number): string {
		const kind = this.int(depth ? 9 : 6);
		if (kind < 3) return `"a${this.own()}@example.com"`;
		if (kind === 3) return `"\\"${this.own()}\\u0041\\n"`;
		if (kind === 4) return this.pick(['null', 'true', '1.50', '""']);
		if (kind === 5)
			return JSON.stringify(`{"email":"${this.own()}@x.com","n":1}`);
		const items = Array.from({ length: this.int(4) }, () => {
			const value = this.#value(depth - 1);
			return kind === 6
				? `${this.#gap()}${value}`
				: `${this.#gap()}"${this.pick(NAMES)}${this.int(5) ? this.int(99) : ''}"${this.#gap()}:${this.#gap()}${value}`;
		});
		const last = items.length && !this.int(4) ? ',' : '';
		const [open, close] = kind === 6 ? '[]' : '{}';
		return `${open}${items.join(`${this.#gap()},`)}${last}${this.#gap()}${close}`;
	}

	next = () =>
		`${this.#gap()}{"email": ${this.#value(1)},${this.#gap()} "a": ${this.#value(3)}, "b": ${this.#value(3)}}`;
}

/** Makes YAML: anchors, aliases and merges, every kind of quotes, block texts, several documents. */
class Yamls extends Made {
	readonly name = 'a.yaml';
	#scalars: string[] = [];
	#maps: string[] = [];

	#note = () => this.pick(['', '', '', ' # c', '\t# c']);

	#scalar(indent: string, inFlow = false): string {
		const own = this.own();
		if (this.#scalars.length && !this.int(5))
			return `*${this.pick(this.#scalars)}`;
		const anchor = `s${own}`.toLowerCase().replaceAll('q', '');
		const kind = this.int(inFlow ? 5 : 8);
		const text = [
			`a${own}@example.com`,
			`"a \\"${own}\\" b"`,
			`'it''s ${own}'`,
			`81${own}`,
			this.pick(['null', '1.50', 'true', '0x1F']),
			`|${this.pick(['', '-', '+'])}\n${indent}  one\n${indent}  ${own}\n`,
			`>\n${indent}  ${own}\n\n${indent}  two`,
			`one\n${indent}  ${own}`
		][kind];
		if (this.int(5)) return text;
		this.#scalars.push(anchor);
		return `&${anchor} ${text}`;
	}

	#map(indent: string, depth: number): string {
		const lines: string[] = [];
		const names = new Set<string>();
		for (let n = 1 + this.int(4); n > 0; n--) names.add(this.pick(NAMES));
		for (const name of names) {
			if (!this.int(12)) lines.push(`${indent}# c`);
			lines.push(`${indent}${name}:${this.#child(indent, depth)}`);
			if (!this.int(25))
				lines.push(`${indent}${name}: ${this.#scalar(indent)}`);
		}
		if (this.#maps.length && !this.int(3))
			lines.splice(
				this.int(lines.length + 1),
				0,
				`${indent}<<: *${this.pick(this.#maps)}`
			);
		return lines.join('\n');
	}

	/** Makes what follows a key's colon. */
	#child(indent: string, depth: number): string {
		const kind = this.int(depth ? 8 : 4);
		if (kind < 4) {
			const text = this.#scalar(indent);
			return ` ${text}${text.includes('\n') ? '' : this.#note()}`;
		}
		if (kind === 4)
			return ` { email: ${this.#scalar('', true)}, n: [${this.#scalar('', true)}, ${this.#scalar('', true)}] }${this.#note()}`;
		if (kind === 5) {
			const under = this.pick([indent, `${indent}  `]);
			return Array.from(
				{ length: 1 + this.int(3) },
				() => `\n${under}- ${this.#map(`${under}  `, 0).trimStart()}`
			).join('');
		}
		const anchor = `m${this.own()}`.toLowerCase().replaceAll('q', '');
		const map = this.#map(`${indent}  `, depth - 1);
		if (this.int(3)) return `${this.#note()}\n${map}`;
		this.#maps.push(anchor);
		return ` &${anchor}\n${map}`;
	}

	next = () => {
		const docs = Array.from({ length: this.int(5) ? 1 : 2 }, () => {
			this.#scalars = [];
			this.#maps = [];
			return Array.from(
				{ length: 2 + this.int(3) },
				(_, i) => `k${i}:${this.#child('', 2)}`
			).join('\n');
		});
		return `# c\n${docs.join('\n---\n')}\n`.replaceAll(
			'\n',
			this.pick(['\n', '\n', '\r\n'])
		);
	};
}

describe.each([
	['JSONC', Jsons],
	['YAML', Yamls]
] as const)('generated %s', (_, Texts) => {
	it.each([1, 2, 3])(
		'gives out nothing the masked data lacks, seed %i',
		async (seed) => {
			const texts = new Texts(seed);
			const { name } = texts;
			let kept = 0;
			let read = 0;
			for (let i = 0; i < 100; i++) {
				const text = texts.next();
				let value: unknown;
				try {
					value = parseResponse(text, name).value;
				} catch {
					continue;
				}
				read++;
				const shown = masked(value, EMAIL);
				const lacks = (out: string) =>
					(out.match(/Q\d{6}Q/g) ?? []).filter(
						(own) => !stringify(shown).includes(own)
					);
				const file = zipped(name, text, EMAIL, value);
				expect(file.name).toBe(name);
				expect({ text, leaks: lacks(file.text) }).toEqual({ text, leaks: [] });
				expect(stringify(parseResponse(file.text, name).value)).toBe(
					stringify(shown)
				);
				expect(await carried(name, text)).toBe(file.text);
				const comments = (of: string) => of.match(/ c\b/g)?.length ?? 0;
				if (shown !== value && comments(file.text) === comments(text)) kept++;
			}
			expect(read).toBeGreaterThan(80);
			expect(kept).toBeGreaterThan(20);
		}
	);
});

describe('a JSON log with a progress bar, whose bare carriage return ends a line', () => {
	it('is written anew where a record after the bar writes a key twice, the hidden one gone', async () => {
		const text = `{"id":1,"email":""}\n10%\r{"email":"${BOB}","email":""}\n{"id":3,"email":""}\n`;
		const out = await carried('app.log', text);
		expect(out).toContain('{"message":"10%"}');
		expect(out).not.toContain(BOB);
	});
});
