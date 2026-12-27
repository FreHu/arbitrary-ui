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

describe('a row the reader takes for the header of a table', () => {
	it.each([
		['without rows', `${HEAD}\nBob,${BOB}\n`],
		[
			'whose column under it is empty',
			`name,email,city,n\nAnn,ann@example.com,Brno,1\n\nBob,${BOB},Brno\nEve,,Brno\n`
		],
		['where the masks hide nothing else', `${EMPTY}\nBob,${BOB}\n`],
		['though it starts with the masked name', `${HEAD}\nemail,${BOB}\n`],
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

/** Makes CSVs of many shapes from a seed, each cell under a heading with a text found nowhere else. */
class Csvs {
	#seed: number;
	#made = 0;

	constructor(seed: number) {
		this.#seed = seed;
	}

	#int(n: number) {
		this.#seed = (Math.imul(this.#seed, 1103515245) + 12345) >>> 0;
		return (this.#seed >>> 8) % n;
	}

	#pick<T>(of: readonly T[]): T {
		return of[this.#int(of.length)];
	}

	#cell(): string {
		const own = `Q${(++this.#made).toString().padStart(6, '0')}Q`;
		return this.#pick([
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
		const width = 2 + this.#int(3);
		const names = Array.from({ length: width }, (_, i) =>
			i === 1 ? 'email' : this.#pick(['name', 'city', 'note', 'email', '2025'])
		);
		const line = (kind: string, cells: string[]) =>
			[...(section ? [section, kind] : []), ...cells].join(',');
		const lines = [line('Header', names)];
		for (let n = this.#int(5); n > 0; n--) {
			// A blank line, and fewer cells than the header has: what may read as a table of its own.
			if (!section && !this.#int(5)) lines.push('');
			const filled = this.#int(4) ? width : 1 + this.#int(width);
			lines.push(
				line(
					'Data',
					Array.from({ length: filled }, () => this.#cell())
				)
			);
			if (!this.#int(12)) lines.push(line('Header', names));
		}
		return lines;
	}

	next(): string {
		const titles = Array.from({ length: 1 + this.#int(3) }, () =>
			this.#pick(['People', 'People', 'People 2'])
		);
		const shape = this.#int(4);
		const lines = titles.flatMap((title) => {
			if (shape === 0) return [...this.#table(), ''];
			if (shape === 1) return [title, ...this.#table(), ''];
			if (shape === 2) return [`[${title}]`, ...this.#table()];
			return this.#table(title);
		});
		return lines.join(this.#pick(['\n', '\r\n']));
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
