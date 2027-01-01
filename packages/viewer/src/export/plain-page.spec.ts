import { describe, expect, it, onTestFinished, vi } from 'vitest';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { FileWarning } from '@arbitrary-ui/core/input/file-warnings';
import { plainCopyIn } from './masked-testing';
import { exportHtml } from './page-testing';
import { plainPage, type PlainDoc } from './plain-page';

const plain = (value: unknown, more: Partial<PlainDoc> = {}) =>
	plainPage({
		title: 'orders',
		value,
		auiOptions: {},
		format: { locale: 'en', timeZone: 'UTC' },
		theme: '',
		css: '',
		language: 'en',
		...more
	});

/** Lists the texts of the table's cells, a row each. */
const rowsOf = (html: string) =>
	[
		.../<tbody>([\s\S]*?)<\/tbody>/.exec(html)![1].matchAll(/<tr>(.*?)<\/tr>/g)
	].map(([, row]) =>
		[...row.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map(([, x]) =>
			x.replace(/<[^>]*>/g, '')
		)
	);
const orders = (n: number) =>
	Array.from({ length: n }, (_, i) => ({ id: `A-${i}`, total: i + 0.5 }));

describe('the plain copy of a table', () => {
	it('holds the rows as the page shows them: named, sorted, filtered, formatted, totaled', () => {
		const html = plain(
			[
				{ city: 'Brno', state: 'P', total: 1200, secret: 1 },
				{ city: 'Zlín', state: 'N', total: 5, secret: 1 },
				{ city: 'Praha', state: 'P', total: 3400, secret: 1 }
			],
			{
				auiOptions: {
					$: { sort: [{ by: 'total' as never, dir: 'desc' }] },
					state: { label: 'Paid?', values: { P: 'Paid' }, filter: ['P'] },
					total: { aggregate: 'sum', currency: 'EUR' },
					secret: { hidden: true }
				}
			}
		);
		expect(html).toContain('Paid?');
		expect(html).not.toContain('Zlín');
		expect(html).not.toContain('Secret');
		expect(rowsOf(html).map((r) => r[1])).toEqual(['Paid', 'Paid']);
		expect(html).toMatch(/<tfoot>.*€4,600\.00.*<\/tfoot>/);
	});

	it('writes a date set to be relative in full, as the file is read at any later time', () => {
		const seen = { seen: '2026-11-20T10:00:00Z' };
		const auiOptions: AuiOptions = { seen: { dateFormat: 'relative' } };
		for (const value of [[seen, seen], seen])
			expect(plain(value, { auiOptions })).toContain('Nov 20, 2026');
		const format = {
			locale: 'en',
			timeZone: 'UTC',
			dates: 'relative'
		} as const;
		expect(plain([seen], { format })).toContain('Nov 20, 2026');
	});

	it('keeps the columns the page hides as few rows fill them, and says so of one an option hides', () => {
		const lines = Array.from({ length: 100 }, (_, n) => ({
			n,
			msg: 'ok',
			...(n === 42 && { err: 'timeout' })
		}));
		expect(plain(lines, { log: true })).toContain('timeout');
		const said = t('plain.hiddenColumns', { count: 1, n: '1' });
		expect(plain(lines)).toContain('timeout');
		expect(plain(lines)).not.toContain(said);
		const hidden = plain(lines, { auiOptions: { err: { hidden: true } } });
		expect(hidden).not.toContain('timeout');
		expect(hidden).toContain(said);
	});

	it('says how many items a table split along a list has no row for', () => {
		const orders = [
			{
				id: 1,
				lines: [
					{ sku: 'a', q: 1 },
					{ sku: 'b', q: 2 }
				]
			},
			{ id: 2, lines: [] }
		];
		expect(
			plain(orders, { auiOptions: { $: { unnest: ['lines'] } } })
		).toContain('1 item without lines');
	});

	it('names the rows of a split list at the top by its title option, masked where that is', () => {
		const orders = [
			{ name: 'Ann', ref: 'A-1', lines: [{ sku: 'a' }, { sku: 'b' }] },
			{ name: 'Bob', ref: 'B-2', lines: [{ sku: 'c' }] }
		];
		const root = { unnest: ['lines'], title: 'ref' };
		const html = plain(orders, { auiOptions: { $: root } });
		expect(html).toContain('A-1');
		expect(html).not.toContain('Ann');
		const masked = plain(orders, {
			auiOptions: { $: root, ref: { mask: 'redact' } }
		});
		expect(masked).not.toMatch(/A-1|B-2|Ann|Bob/);
	});

	it('sorts a column of named values by the names, as the aui file’s sort asks', () => {
		const html = plain(
			['AE', 'AD', 'AF'].map((c, n) => ({ c, n })),
			{
				auiOptions: {
					$: { sort: [{ by: columnKey('c'), dir: 'asc' }] },
					c: { values: { AD: 'Andorra', AE: 'Emirates', AF: 'Afghanistan' } }
				}
			}
		);
		expect(rowsOf(html).map(([c]) => c)).toEqual([
			'Afghanistan',
			'Andorra',
			'Emirates'
		]);
	});

	it('holds the first 100 rows, and says of how many', () => {
		expect(rowsOf(plain(orders(250)))).toHaveLength(100);
		const parts = plain(orders(250)).split(
			'Showing the first 100 of 250 items.'
		);
		// Above the table, and again at its end.
		expect(parts).toHaveLength(3);
		expect(parts[1]).toContain('<table>');
		expect(plain(orders(100))).not.toContain('Showing the first');
	});

	it('cuts a long text on one line, marks where, and says so', () => {
		const long = `Ring twice.\n${'The bell is quiet. '.repeat(20)}`;
		const html = plain([
			{ id: 1, note: long },
			{ id: 2, note: 'Short' }
		]);
		const [[, note]] = rowsOf(html);
		expect(note).toMatch(/^Ring twice\. The bell.*…$/);
		expect(note.length).toBeLessThanOrEqual(120);
		expect(html).toContain(t('plain.goesOn'));
		expect(plain([{ note: 'a' }, { note: 'b' }])).not.toContain(
			t('plain.goesOn')
		);
	});

	it('shows no value faint, as the page does, apart from a text that says the same', () => {
		const html = plain([
			{ id: 1, note: null },
			{ id: 2, note: '' },
			{ id: 3, note: 'null' },
			{ id: 4 }
		]);
		const cells = [
			...html.matchAll(/<td>([^<]*(?:<i>.*?<\/i>)?)<\/td><\/tr>/g)
		];
		expect(cells.map(([, note]) => note)).toEqual([
			'<i>null</i>',
			'<i>&quot;&quot;</i>',
			'null',
			'<i>·</i>'
		]);
	});

	it('sums up what a cell holds, and names pictures', () => {
		const html = plain([
			{ id: 1, lines: [{ sku: 'a' }, { sku: 'b' }], photo: 'img/a.png' },
			{ id: 2, lines: [{ sku: 'a' }], photo: 'img/b.png' }
		]);
		expect(rowsOf(html)[0].slice(1)).toEqual([
			'2 items',
			expect.stringContaining('a.png')
		]);
		expect(html).toContain(t('plain.inside'));
		expect(html).toContain(t('plain.pictures'));
		expect(html).not.toContain('<img');
	});

	it('stays under its limit whatever the size, and says that more follows', () => {
		const long = Object.fromEntries(
			Array.from({ length: 20 }, (_, i) => [`t${i}`, 'x'.repeat(19_000)])
		);
		const html = plain({ a: long, b: 'the end' });
		expect(html.length).toBeLessThan(205_000);
		expect(html).toContain(t('plain.rest'));
		expect(html).not.toContain('the end');
	});
});

describe('the plain copy of an object', () => {
	it('says how many of its fields are hidden, as the page does', () => {
		const value = { id: 1, secret: 2 };
		expect(
			plain(value, { auiOptions: { secret: { hidden: true } } })
		).toContain(t('value.hiddenFields', { count: 1, n: '1' }));
		expect(
			plain(value, {
				auiOptions: { id: { hidden: true }, secret: { hidden: true } }
			})
		).toContain(t('value.allFieldsHidden', { count: 2, n: '2' }));
		expect(plain(value)).not.toContain('hidden');
	});

	it('holds its fields, and those of what they hold', () => {
		const html = plain({
			orderNumber: 7,
			tags: ['new', 'gift'],
			customer: { name: 'Ann', web: 'https://example.com/a' },
			lines: orders(2),
			empty: null
		});
		expect(html).toContain('<dt>Order Number</dt><dd>7</dd>');
		expect(html).toContain('<dd>new, gift</dd>');
		expect(html).toContain('<dt>Name</dt><dd>Ann</dd>');
		expect(html).toContain('href="https://example.com/a"');
		expect(rowsOf(html)).toHaveLength(2);
	});

	it('holds a text whole, its lines kept', () => {
		expect(plain({ note: 'one\ntwo' })).toContain(
			'<div class="v">one\ntwo</div>'
		);
	});
});

describe('what the plain copy says', () => {
	it('is that it is a copy, what is wrong with the files, and that only a part is there', () => {
		const warning: FileWarning = {
			kind: 'long-rows',
			file: 'a<b.csv',
			intro: 'A row is long:',
			places: [{ path: [], text: 'line 3' }],
			more: 'and 2 more'
		};
		const html = plain(orders(2), {
			warnings: [warning],
			part: { shown: 2, total: 9000 }
		});
		expect(html).toContain(t('document.exportPlainCopy'));
		expect(html).toContain('a&lt;b.csv: A row is long: line 3 and 2 more');
		expect(html).toContain('Showing the first 2 of 9,000 items.');
	});

	it('of a token is the dates it counts between, true whenever the page is read', () => {
		const html = plain(
			{ header: {}, payload: {} },
			{
				token: {
					kind: 'signed',
					starts: 1_700_000_000_000,
					expires: 1_700_003_600_000
				}
			}
		);
		expect(html).toContain('Valid from Nov 14, 2023');
		expect(html).toContain('Its expiry: Nov 14, 2023');
		expect(html).not.toContain('Not valid');
		expect(html).toContain('its signature isn');
		expect(html).not.toContain('ago');
	});

	it('names the zone of a time, and writes dates in full', () => {
		const at = '2026-01-01T10:00:00Z';
		const html = plain(
			[
				{ id: 1, at },
				{ id: 2, at }
			],
			{
				format: { locale: 'en', timeZone: 'Europe/Prague', dates: 'relative' }
			}
		);
		expect(rowsOf(html)[0][1]).toMatch(/Jan 1, 2026.*11:00/);
		expect(html).toContain('Times are in the time zone Europe/Prague.');
		expect(plain(orders(2))).not.toContain('time zone');
	});
});

describe('the plain copy in a page', () => {
	const page = (value: unknown, more: object = {}) =>
		exportHtml(
			{ js: '', css: '' },
			{
				read: {},
				title: 't',
				value,
				auiOptions: {},
				format: {},
				theme: '',
				css: '',
				language: 'en',
				...more
			}
		);
	const copyIn = plainCopyIn;

	it('is in the page’s language, whatever the app’s', async () => {
		const html = copyIn(
			await page(orders(250), {
				language: 'cs',
				catalogs: { cs: { 'app.partShown': 'Prvních {n} z {total}' } }
			})
		);
		expect(html).toContain('Prvních 100 z 250');
		expect(t('common.copy')).toBe('Copy');
	});

	it('says it marks nothing a schema finds, only where the page checks one', () => {
		const schema = '{"items":{"properties":{"total":{"maximum":1}}}}';
		expect(plain(orders(2), { schema })).toContain('JSON Schema');
		expect(plain(orders(2))).not.toContain('JSON Schema');
		// The page checks no markdown file against a schema of its own.
		expect(plain(orders(2), { schema, markdown: true })).not.toContain(
			'JSON Schema'
		);
	});

	it('counts what breaks the schema where the export was told', () => {
		const schema = '{}';
		const said = (more: Partial<PlainDoc>) => plain(orders(2), more);
		expect(said({ schema, schemaChecked: { broken: 2 } })).toContain(
			t('structure.breaks', { count: 2, n: '2' })
		);
		expect(said({ schema, schemaChecked: { broken: 2 } })).not.toContain(
			'JSON Schema'
		);
		// Checked, and nothing breaks it: there is nothing the copy leaves out.
		expect(said({ schema, schemaChecked: { broken: 0 } })).not.toMatch(
			/schema\./i
		);
	});

	it('gives no count where a mask may have changed what breaks', async () => {
		const html = copyIn(
			await page(orders(2), {
				schema: '{}',
				schemaChecked: { broken: 2 },
				auiOptions: { id: { mask: 'redact' } }
			})
		);
		expect(html).toContain('JSON Schema');
		expect(html).not.toContain(t('structure.breaks', { count: 2, n: '2' }));
	});

	it('names the keys the page marks as written twice', async () => {
		const html = copyIn(
			await page(
				{ sku: 'b' },
				{ read: { duplicates: [{ path: [], key: 'sku', count: 2 }] } }
			)
		);
		expect(html).toContain('only the last value shows: sku.');
	});

	it('lets no text of the data out of its place', async () => {
		const out = '</div></body></style><img src=x onerror=alert(1)>';
		const html = copyIn(
			await page([
				{ [out]: out, url: 'javascript:alert(1)' },
				{ [out]: `https://example.com/${out}`, url: `"${out}` }
			])
		);
		expect(html).toContain('</table>');
		expect(html).not.toMatch(/<img|href="javascript/);
	});

	it('holds only the mask of a masked value', async () => {
		const html = copyIn(
			await page([{ name: 'Ann', mail: 'ann@example.com' }, { name: 'Bob' }], {
				auiOptions: { mail: { mask: 'redact' } }
			})
		);
		expect(html).toContain('Ann');
		expect(html).toContain('••');
		expect(html).not.toContain('ann@');
	});

	it('gives way to a sentence where it can’t be written', async () => {
		const error = vi.spyOn(console, 'error').mockImplementation(() => {});
		onTestFinished(() => error.mockRestore());
		const html = copyIn(
			await page([], {
				format: { timeZone: 'Nowhere/Here', clock: { today: '', now: '' } },
				token: { kind: 'signed', expires: 1 }
			})
		);
		expect(html).toContain(t('document.exportNeedsScript'));
		expect(error).toHaveBeenCalled();
	});
});
