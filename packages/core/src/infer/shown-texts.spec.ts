import { describe, expect, it } from 'vitest';
import { resolveOptions, type AuiOptions } from './aui';
import { markdownSearchShape, parseMarkdown } from './markdown';
import { ShownTexts, type ShownBy } from './shown-texts';
import { searchValues, ValueList } from './value-search';
import { parseResponse } from './wire';

const by = (auiOptions: AuiOptions = {}): ShownBy => ({
	format: { locale: 'en-US', timeZone: 'UTC' },
	optionsAt: (path) => resolveOptions(auiOptions, path)
});

const orders = [
	{
		status: 'P',
		placed: '2026-08-15T10:00:00Z',
		total: 1234.5,
		currency: 'EUR',
		paid: true
	},
	{
		status: 'R',
		placed: '2026-03-01T10:00:00Z',
		total: 1234.5,
		currency: 'CZK',
		paid: false
	}
];
const options: AuiOptions = {
	status: { values: { P: 'Paid', R: 'Refunded' } }
};

/** Finds the paths of what `text` finds in `doc`, shown as `auiOptions` say, with the text each was found in. */
const found = (doc: unknown, text: string, auiOptions = options, more = {}) => {
	const r = searchValues(doc, { text, ...more }, 1000, () =>
		new ShownTexts(doc, by(auiOptions)).step()
	);
	expect(r.total).toBe(r.hits.length);
	return r.hits.map((h) => [h.path.join('.'), h.text]);
};

describe('a search of what values show as', () => {
	it('finds a code by its name, a date and an amount as they read', () => {
		expect(found(orders, 'paid')).toEqual([['0.status', 'Paid']]);
		expect(found(orders, 'aug 15')).toEqual([
			['0.placed', expect.stringContaining('Aug 15, 2026')]
		]);
		// Each amount in its own currency, though the number is the same.
		expect(found(orders, '€1,234.50')).toEqual([['0.total', '€1,234.50']]);
		expect(found(orders, 'refun.*d$', options, { regex: true })).toEqual([]);
		expect(found(orders, 'Refun.*d$', options, { regex: true })).toEqual([
			['1.status', 'Refunded']
		]);
	});

	it('finds a value as written too, and once where both match', () => {
		expect(found(orders, '1234.5').map(([at]) => at)).toEqual([
			'0.total',
			'1.total'
		]);
		expect(found(orders, '2026')).toEqual([
			['0.placed', '2026-08-15T10:00:00Z'],
			['1.placed', '2026-03-01T10:00:00Z']
		]);
	});

	it('finds each word anywhere, one as shown and one as written', () => {
		expect(found(orders, 'paid eur', options, { words: true })).toEqual([
			['0', 'Paid · EUR']
		]);
	});

	it('leaves out what is masked or hidden, and true and false', () => {
		expect(
			found(orders, 'paid', { status: { ...options.status, mask: 'redact' } })
		).toEqual([]);
		expect(
			found(orders, 'paid', { status: { ...options.status, hidden: true } })
		).toEqual([]);
		expect(found(orders, 'yes')).toEqual([]);
	});

	it('reads a percent as its column does, settled by another item', () => {
		const hosts = [{ cpuPercent: 0.4 }, { cpuPercent: 3 }];
		expect(found(hosts, '0.4%', {})).toEqual([['0.cpuPercent', '0.4%']]);
		expect(found(hosts, '40%', {})).toEqual([]);
	});

	it('keeps a markdown file’s own text as it is, and each block to its own options', () => {
		const doc = markdownSearchShape(
			parseMarkdown(
				'2026-08-15\n\n| code |\n|---|\n| P |\n\n| code |\n|---|\n| P |\n'
			)
		);
		expect(found(doc, 'aug', {})).toEqual([]);
		expect(
			found(doc, 'paid', {
				'$.blocks[2].rows[].code': { values: { P: 'Paid' } }
			})
		).toEqual([['blocks.2.rows.0.code', 'Paid']]);
	});
});

describe('ShownTexts', () => {
	it.each([
		['a table', orders],
		['a plain value', 'text'],
		['what is empty', { a: null, b: '', c: [], d: {}, e: undefined, f: [[]] }],
		[
			'numbers past a double',
			parseResponse(
				'{"a": 0.1234567890123456789012, "b": [1, 12345678901234567890]}'
			).value
		],
		[
			'a markdown file',
			markdownSearchShape(
				parseMarkdown(
					'---\ntitle: A\n---\n# One\n\nText\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```json\n{"x": [1, 2]}\n```\n'
				)
			)
		],
		[
			'a markdown file without front matter',
			markdownSearchShape(parseMarkdown('# One\n'))
		]
	])('gives a text for each value ValueList holds: %s', (_, doc) => {
		const list = new ValueList(doc);
		list.grow();
		expect(new ShownTexts(doc, by()).step()).toHaveLength(list.size);
	});

	it('walks however deep a document nests', () => {
		let deep: unknown = 'bottom';
		for (let i = 0; i < 20_000; i++) deep = { in: deep };
		expect(new ShownTexts(deep, by()).step()).toEqual([null]);
	});

	it('works a slice at a time, the same as at once', () => {
		const many = Array.from({ length: 500 }, (_, i) => ({
			...orders[i % 2],
			i
		}));
		const texts = new ShownTexts(many, by(options));
		const out: (string | null)[] = [];
		let slices = 0;
		while (!texts.done) {
			out.push(...texts.step(() => true));
			slices++;
		}
		expect(slices).toBeGreaterThan(10);
		expect(out).toEqual(new ShownTexts(many, by(options)).step());
	});
});
