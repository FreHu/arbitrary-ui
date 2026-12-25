import { describe, expect, it } from 'vitest';
import { readAui } from '../infer/aui';
import {
	entryOffers,
	kindsDiffer,
	patternOf,
	sharedSchemaName,
	type EntryOffer
} from './shared-schema';

const MONTHS = ['orders-2026-05.csv', 'orders-2026-06.csv'];
const SCHEMA = 'orders.schema.json';
const ENTRY =
	'{ "$": { "match": "orders-2026-*.csv", "schema": "orders.schema.json" } }';

/** Lists the offers for MONTHS, where the file takes an entry. */
function offers(text?: string, others: string[] = []): EntryOffer[] {
	const found = entryOffers(MONTHS, others, SCHEMA, text);
	if ('refused' in found) throw new Error('refused');
	return found;
}

describe('patternOf', () => {
	it('is what the names share, no number cut in two', () => {
		expect(patternOf(MONTHS)).toBe('orders-2026-*.csv');
		expect(patternOf(['o-15.json', 'o-25.json'])).toBe('o-*.json');
		expect(patternOf(['orders.json', 'orders-2.json'])).toBe('orders*.json');
	});

	it('is none where they share too little', () => {
		expect(patternOf(['may.json', 'june.json'])).toBeUndefined();
		expect(patternOf(['orders-1.csv', 'orders-2.json'])).toBeUndefined();
	});
});

describe('sharedSchemaName', () => {
	it('is the word the names share, else the folder’s name', () => {
		const name = (...names: string[]) => sharedSchemaName(names, 'exports');
		expect(name(...MONTHS)).toBe('orders.schema.json');
		expect(name('orders.json', 'orders-2.json')).toBe('orders.schema.json');
		expect(name('shop-eu-1.csv', 'shop-eu-2.json')).toBe('shop-eu.schema.json');
		expect(name('2026-05-refunds.csv', '2026-06-refunds.csv')).toBe(
			'refunds.schema.json'
		);
		expect(name('may.csv', 'june.csv')).toBe('exports.schema.json');
		expect(sharedSchemaName(['may.csv', 'june.csv'], '')).toBe(
			'data.schema.json'
		);
	});
});

describe('kindsDiffer', () => {
	it('names the first two files that differ, and what each holds', () => {
		const files = [
			{ name: 'a.json', value: [1] },
			{ name: 'b.json', value: [] },
			{ name: 'c.json', value: { id: 1 } }
		];
		expect(kindsDiffer(files)).toBe(
			"a.json holds a list and c.json holds an object, so one schema can't describe both. Give files of one kind."
		);
		expect(kindsDiffer(files.slice(0, 2))).toBeUndefined();
	});
});

describe('entryOffers', () => {
	it('writes a new file’s entry by the pattern', () => {
		const [offer, ...more] = offers();
		expect(more).toEqual([]);
		expect(offer).toMatchObject({
			matches: MONTHS,
			also: [],
			overruled: [],
			entry: { $: { match: 'orders-2026-*.csv', schema: SCHEMA } }
		});
		expect(offer.text).toBe(`{
	"$": {
		"files": [
			${ENTRY}
		]
	}
}
`);
	});

	it.each([
		[
			'beside other entries, keys and comments',
			`{
  // For accounting.
  "amount": { "format":"money" },
  "$": {
    "files": [
      { "$": { "match": "refunds-*.csv" }, "amount": {"label": "Refund"} }| // since May
+
    ],
    "heading": "Orders"
  }
}
`,
			['|', ','],
			['+', `      ${ENTRY}`]
		],
		[
			'in a list that ends with a comma',
			'{\n\t"$": {\n\t\t"files": [\n\t\t\t{ "$": { "match": "a" } },\n+\n\t\t]\n\t}\n}\n',
			['+', `\t\t\t${ENTRY},`]
		],
		[
			'on the one line there is',
			'{ "$": { "files": [{ "$": { "match": "a" } }+] }, "id": {} }',
			['+', `, ${ENTRY}`]
		],
		[
			'where there are no entries yet',
			'{\r\n  "$": {\r\n    "heading": "A"|\r\n+\r\n  },\r\n  "id": {"label": "No."}\r\n}\r\n',
			['|', ','],
			['+', `    "files": [\r\n      ${ENTRY}\r\n    ]`]
		],
		[
			'where no setting is there yet',
			'{\n\t"id": { "label": "No." }|\n+\n}\n',
			['|', ','],
			['+', `\t"$": {\n\t\t"files": [\n\t\t\t${ENTRY}\n\t\t]\n\t}`]
		]
	])('leaves the rest of the file as written: %s', (_, text, ...marks) => {
		const put = (by: (mark: [string, string]) => string) =>
			(marks as [string, string][]).reduce(
				(s, m) => s.replace(m[0], () => by(m)),
				text
			);
		// Without the marks, and the line break the new line brings.
		const before = put(() => '').replace(/\r?\n(?=\r?\n)/, '');
		const [{ text: out }] = offers(before);
		expect(out).toBe(put(([, by]) => by));
	});

	it('gives the schema to the entry with the same match, and says which it replaces', () => {
		const entry = (schema?: string) =>
			`{ "$": { "files": [{ "$": { "match": ["orders-2026-*.csv"]${schema ? `, "schema": "${schema}"` : ''} }, "id": { "label": "No." } }] } }`;
		const [added] = offers(entry());
		expect(added.replaces).toBeUndefined();
		expect(readAui(added.text)).toMatchObject({
			entries: [{ file: { id: { label: 'No.' } } }],
			schemas: ['files[0] $']
		});
		const [replaced] = offers(entry('old.json'));
		expect(replaced.replaces).toBe('old.json');
		expect(replaced.text).toBe(entry(SCHEMA));
	});

	it('offers the names too where the pattern matches files not picked, and says which', () => {
		const [byPattern, byName, ...more] = offers('', [
			'orders-2026-04.csv',
			'refunds.csv'
		]);
		expect(more).toEqual([]);
		expect(byPattern.also).toEqual(['orders-2026-04.csv']);
		expect(byName).toMatchObject({
			entry: { $: { match: MONTHS } },
			matches: MONTHS,
			also: []
		});
	});

	it('says which files a later entry gives another schema', () => {
		const [offer] = offers(
			'{ "$": { "files": [{ "$": { "match": "orders-2026-*.csv" } }, { "$": { "match": "*-06.csv", "schema": "june.json" } }] } }'
		);
		expect(offer.overruled).toEqual(['orders-2026-06.csv']);
	});

	it('offers nothing where the file names the schema for all of them already', () => {
		expect(offers(offers()[0].text)).toEqual([]);
		expect(offers(`{ "$": { "schema": "${SCHEMA}" } }`)).toEqual([]);
	});

	it('refuses a file that isn’t JSON, or holds no list of entries', () => {
		const refused = (text: string) => entryOffers(MONTHS, [], SCHEMA, text);
		expect(refused('{ "$": ')).toEqual({ refused: { parseErrorAt: 7 } });
		expect(refused('[]')).toEqual({ refused: { notObject: true } });
		expect(refused('{ "$": { "files": 3 } }')).toEqual({
			refused: { notObject: true }
		});
		expect(refused('{ "$": 3 }')).toEqual({ refused: { notObject: true } });
	});
});
