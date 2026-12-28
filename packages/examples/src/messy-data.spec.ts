import { describe, expect, it } from 'vitest';
import { formatValue } from '@arbitrary-ui/core/infer/values';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { TooComplexError } from '@arbitrary-ui/core/infer/formats/too-complex';
import { examples, loadExample } from './index';

/** Parses an example of the Messy data category as the app opens it. */
async function open(id: string) {
	const e = examples().find((x) => x.id === id)!;
	const text = (await loadExample(e)).text;
	return parseResponse(text, e.file);
}
const rows = (value: unknown) => value as Record<string, unknown>[];

describe('the Messy data examples show what they are about', () => {
	it('cut-short query results: JSON closed up, the cut value named; base64 too', async () => {
		const results = rows((await open('cut-short-query-results')).value);
		const encoded = results.map((r) => formatValue('sample', r.sample).encoded);
		expect(encoded).toEqual([
			{ as: 'cut', at: [0, 'quote'] },
			{ as: 'cut', at: [1, 'amount'] },
			{ as: 'cut' }
		]);
		for (const r of results)
			expect(formatValue('sampleBase64', r.sampleBase64).encoded).toMatchObject(
				{
					as: 'cut',
					base64: true
				}
			);
	});

	it('base64 from a database: wrapped lines decode, a clipped stub is marked', async () => {
		const users = rows((await open('base64-from-a-database')).value);
		const shown = users.map((u) => formatValue('settings', u.settings));
		expect(shown[0]).toMatchObject({ kind: 'json', parsed: { theme: 'dark' } });
		expect(shown[1]).toMatchObject({
			kind: 'json',
			parsed: { theme: 'light' }
		});
		expect(shown[2]).toMatchObject({
			kind: 'plain',
			warning: expect.any(String)
		});
	});

	it('images damaged in export: two still show, the lost one says so', async () => {
		const images = rows((await open('images-damaged-in-export')).value);
		const kinds = images.map((i) => formatValue('thumbnail', i.thumbnail));
		expect(kinds[0]).toMatchObject({ kind: 'image' });
		expect(kinds[1]).toMatchObject({ kind: 'image' });
		expect(kinds[2]).toMatchObject({ kind: 'plain', tone: 'bad' });
	});

	it('a guarded response and a chunked body read as the JSON inside them', async () => {
		const guarded = await open('guarded-api-response');
		expect(guarded.framing).toBeDefined();
		expect(guarded.value).toMatchObject({
			orders: [{ id: 40213 }, { id: 40214 }]
		});
		const chunked = await open('chunked-response-body');
		expect(chunked.framing).toBeDefined();
		expect(chunked.value).toMatchObject({
			shipments: [{ id: 'SHP-7781' }, { id: 'SHP-7782' }]
		});
	});

	it('the chunked body keeps the CRLF around each chunk, as sent', async () => {
		const e = examples().find((x) => x.id === 'chunked-response-body')!;
		const { text } = await loadExample(e);
		expect(text).toMatch(/^3c\r\n/);
		expect(text).toMatch(/\r\n0\r\n\r\n$/);
	});

	it('comments and trailing commas read; repeated keys show their last value, named', async () => {
		expect((await open('config-with-comments')).value).toMatchObject({
			retry: { attempts: 3 },
			features: { giftCards: false }
		});
		const repeated = await open('repeated-keys');
		expect(repeated.value).toMatchObject({
			timeoutSeconds: 120,
			database: { port: 6432 }
		});
		expect(repeated.duplicates?.length).toBe(2);
	});

	it('a CSV with gaps: headers named and numbered, the blank line dropped', async () => {
		const csv = rows((await open('csv-with-gaps')).value);
		expect(Object.keys(csv[0])).toEqual([
			'Order',
			'Customer',
			'column 3',
			'Total',
			'Total (2)',
			'Status'
		]);
		expect(csv).toHaveLength(4);
		expect(csv[2].Status).toBe('refunded');
	});

	it('ten lines of YAML aliases that expand to billions: too complex to read, said as such', async () => {
		const bomb = await open('aliases-that-expand-to-billions').then(
			() => undefined,
			(e: unknown) => e
		);
		expect(bomb).toBeInstanceOf(TooComplexError);
		expect((bomb as TooComplexError).complexity).toBe('repeats');
	});

	it('a log with stray lines keeps every line', async () => {
		const log = await open('log-with-stray-lines');
		expect(log.log).toBeDefined();
		expect(JSON.stringify(log.value)).toContain('ETIMEDOUT');
		expect(JSON.stringify(log.value)).toContain('order-sync 4.2.1 starting');
	});
});
