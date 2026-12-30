import { amountIn } from './values/money';
import { differingCells } from './compare';
import { describe, expect, it } from 'vitest';
import {
	humanizeKey,
	inSentence,
	keyLabel,
	keyWords,
	prefixNeeded
} from './keys';
import {
	formatDerived,
	formatValue,
	keyTooltip,
	languageLabel,
	toneOf,
	type FormatOptions
} from './values';
import { parseJsonString } from './json';
import { isoMoment } from './values/dates';
import { asTable, cols, EN_UTC, keysOf, labels, rowsOf } from './infer-testing';
import {
	columnKey,
	detectShape,
	flattenLeaves,
	KEY_COLUMN,
	shapeFor,
	summarize,
	titleOf,
	VALUE_COLUMN
} from './shape';
import {
	aggregate,
	leftOutOf,
	commonFields,
	GROUP_COUNT,
	GROUP_ROWS,
	groupAggKey,
	groupRows,
	histogram,
	numericRange,
	percentScaleOf,
	settledOptions,
	rangePosition,
	valueText,
	sortRows,
	toCsv
} from './table';
import { filterRows } from './search';
import type { DurationUnit, FieldOptions } from './aui';

const fmt = (key: string | undefined, v: unknown, parent?: unknown) =>
	formatValue(key, v, parent, EN_UTC);

const squash = (s: string) => s.replace(/\s+/g, ' ');

describe('keys', () => {
	it.each([
		['createdAt', ['created', 'at']],
		['customer_id', ['customer', 'id']],
		['HTTPStatus', ['http', 'status']],
		['order-no', ['order', 'no']]
	])('splits %s into words', (key, words) => {
		expect(keyWords(key)).toEqual(words);
	});
	it.each([
		['createdAt', 'Created At'],
		['price_per_unit', 'Price per Unit'],
		['ofTheMonth', 'Of the Month'],
		['customer_id', 'Customer ID'],
		['avatarUrl', 'Avatar URL'],
		['@name', 'Name'],
		['#text', 'Text'],
		['dc:creator', 'Creator'],
		['d:CustomerID', 'Customer ID'],
		['@m:type', 'Type'],
		['schema:name', 'Name'],
		['@xmlns:atom', 'Xmlns Atom'],
		['gtin13', 'GTIN-13'],
		['gtin', 'GTIN'],
		['mpn', 'MPN']
	])('humanizes %s as %s', (key, label) => {
		expect(humanizeKey(key)).toBe(label);
	});
	it('keeps a namespace prefix where a sibling has the same name without one', () => {
		const keys = ['title', 'link', 'atom:link', 'dc:creator'];
		const keep = prefixNeeded(keys);
		expect([...keep]).toEqual(['link', 'atom:link']);
		expect(humanizeKey('atom:link', keep.has('atom:link'))).toBe('Atom Link');
		expect(humanizeKey('dc:creator', keep.has('dc:creator'))).toBe('Creator');
	});
	it.each([
		['priceCZK', 'Price CZK'],
		['SKU_code', 'SKU Code'],
		['isRLSEnabled', 'Is RLS Enabled'],
		['getVSCodeAPI', 'Get VS Code API'],
		['processingTimeMS', 'Processing Time MS'],
		['SKUs', 'SKUs'],
		['imageURLs', 'Image URLs'],
		['HTTPSettings', 'HTTP Settings']
	])('keeps the capitals of a word in %s: %s', (key, label) => {
		expect(humanizeKey(key)).toBe(label);
	});
	it.each([
		['číslo', 'Číslo'],
		['číslo_objednávky', 'Číslo Objednávky'],
		['početŽidlí', 'Počet Židlí'],
		['cena_KČ', 'Cena KČ'],
		['ČÍSLO_ÚČTU', 'Číslo Účtu'],
		['сумма_заказа', 'Сумма Заказа'],
		['金额', '金额'],
		// Georgian has capitals, for whole words only.
		['ფასი', 'ფასი']
	])('reads %s, not in English letters alone, as %s', (key, label) => {
		expect(humanizeKey(key)).toBe(label);
	});
	it('lowers such a label mid-sentence whole', () => {
		expect(inSentence('Číslo Objednávky')).toBe('číslo objednávky');
		expect(inSentence('Cena KČ')).toBe('cena KČ');
	});
	it.each([
		['MAX_RETRIES', 'Max Retries'],
		['NAME', 'Name'],
		['ORDER_ID', 'Order ID']
	])('reads a key all in capitals, %s, as %s', (key, label) => {
		expect(humanizeKey(key)).toBe(label);
	});
	it.each([
		['opus 5.5', 'Opus 5.5'],
		['gpt 4.1', 'Gpt 4.1'],
		['v1.2.3', 'V1.2.3'],
		['python3.12_path', 'Python3.12 Path'],
		['order.total', 'Order Total'],
		['items.0', 'Items 0'],
		['v2.', 'V2'],
		['.5x', '5x'],
		['5.5', '5.5'],
		['app.v1.2', 'App V1.2']
	])('keeps a dot between digits, only there: %s as %s', (key, label) => {
		expect(humanizeKey(key)).toBe(label);
	});
	it.each([
		['rows.0.1', 'Rows 0 1'],
		['geometry.coordinates.10.2', 'Geometry Coordinates 10 2'],
		['matrix.0.1.value', 'Matrix 0 1 Value']
	])(
		'splits list positions in a dotted path, which aren’t a number: %s as %s',
		(key, label) => {
			expect(humanizeKey(key)).toBe(label);
		}
	);
	it('keeps a number whole among a key’s words', () => {
		expect(keyWords('gpt 4.1')).toEqual(['gpt', '4.1']);
		expect(keyWords('rows.0.1')).toEqual(['rows', '0', '1']);
	});
	it('lowercases a label mid-sentence, acronyms kept', () => {
		expect(inSentence('Order Total (EUR)')).toBe('order total (EUR)');
	});
	it('labels, option labels, or property names as written', () => {
		expect(keyLabel('orderNumber', {})).toBe('Order Number');
		expect(keyLabel('orderNumber', {}, 'Order #')).toBe('Order #');
		expect(keyLabel('orderNumber', { keys: 'names' }, 'Order #')).toBe(
			'orderNumber'
		);
	});
});

describe('empty values', () => {
	it('null and "" read as written; a missing value as a dash', () => {
		expect(formatValue('note', null).text).toBe('null');
		expect(formatValue('note', '').text).toBe('""');
		expect(formatValue('note', undefined).text).toBe('—');
	});
});

describe('media fields', () => {
	const en = { locale: 'en-US' };
	it('bitrates read in the unit the key or an option states', () => {
		// A bare bps is bits per second or basis points: not a unit on its own.
		expect(formatValue('bps', 32368, undefined, en).text).toBe('32,368');
		expect(formatValue('feeBps', 30, undefined, en)).toMatchObject({
			kind: 'number',
			text: '30'
		});
		expect(formatValue('changeBps', -12, undefined, en)).toMatchObject({
			text: '-12',
			tone: 'bad'
		});
		expect(formatValue('bitsPerSecond', 1_234_567, undefined, en).text).toBe(
			'1.2 Mb/s'
		);
		expect(formatValue('bitrateKbps', 320, undefined, en).text).toBe(
			'320 kb/s'
		);
		expect(formatValue('downlinkMbps', 2.5, undefined, en).text).toBe(
			'2.5 Mb/s'
		);
		// Subsonic's bitRate 320 is kbps, ffprobe's bit_rate bits per second: as written.
		for (const key of ['bitRate', 'bit_rate', 'averageBitrate']) {
			const f = formatValue(key, 320, undefined, en);
			expect(f.text, key).toBe('320');
			expect(f.unclear, key).toMatch(/sourceUnit/);
		}
		expect(
			formatValue('bitRate', 320, undefined, en, { sourceUnit: 'kbps' }).text
		).toBe('320 kb/s');
	});
	it('basis points read as bp, and say the percent when the key or option does', () => {
		const bp = (key: string, value: unknown, fieldOptions?: FieldOptions) =>
			formatValue(key, value, undefined, en, fieldOptions);
		// A bare bp may be base pairs: the unit as written, no percent.
		expect(bp('lengthBp', 1200)).toMatchObject({
			text: '1,200 bp',
			title: '1200'
		});
		// basisPoints says which it is.
		expect(bp('basisPoints', 30)).toMatchObject({
			text: '30 bp',
			title: '0.30%'
		});
		expect(bp('basis_points', 12.5).title).toBe('0.125%');
		// An option resolves feeBps, whose bare bps is ambiguous.
		expect(bp('feeBps', 30, { sourceUnit: 'bp' })).toMatchObject({
			text: '30 bp',
			title: '0.30%'
		});
		expect(bp('feeBps', '30', { sourceUnit: 'bp' }).text).toBe('30 bp');
		expect(bp('changeBps', -12, { sourceUnit: 'bp' })).toMatchObject({
			text: '-12 bp',
			title: '-0.12%',
			tone: 'bad'
		});
	});
	it('MIME types are one kind however long: not a chip when short and text when long', () => {
		const short = formatValue('mimeType', 'video/mp4; codecs="avc1.640028"');
		const long = formatValue(
			'mimeType',
			'video/mp4; codecs="avc1.42001E, mp4a.40.2"'
		);
		expect([short.kind, long.kind]).toEqual(['plain', 'plain']);
		expect(formatValue('type', 'premium').kind).toBe('chip');
	});
	it('country and language codes are named in the tooltip, in the UI locale', () => {
		const en = { locale: 'en-US' };
		expect(formatValue('country', 'CZ', undefined, en)).toMatchObject({
			kind: 'chip',
			text: 'CZ',
			title: 'Czechia'
		});
		expect(formatValue('countryCode', 'us', undefined, en)).toMatchObject({
			kind: 'plain',
			title: 'United States'
		});
		expect(
			formatValue('country', 'CZ', undefined, { locale: 'cs-CZ' }).title
		).toBe('Česko');
		// YouTube's and Google's regionCode is a country.
		expect(formatValue('regionCode', 'US', undefined, en).title).toBe(
			'United States'
		);
		// A bare region is a market, a server or a state: NA isn't Namibia, CA isn't Canada.
		for (const [key, code] of [
			['region', 'NA'],
			['salesRegion', 'LA'],
			['addressRegion', 'CA']
		])
			expect(formatValue(key, code, undefined, en).title, key).toBeUndefined();
		expect(formatValue('lang', 'pt-BR', undefined, en).title).toBe(
			'Brazilian Portuguese'
		);
		expect(
			formatValue('country', 'Czechia', undefined, en).title
		).toBeUndefined();
		expect(
			formatValue('language', 'English', undefined, en).title
		).toBeUndefined();
	});
});

describe('formatValue numbers', () => {
	it.each([
		// Ids, years and coordinates stay raw.
		['id', 1234567, '1234567'],
		['customerId', 1234567, '1234567'],
		['year', 2024, '2024'],
		['lat', 50.0755381, '50.0755381'],
		['amount', 1234.5, '1,234.5'],
		['priceUsd', 10, '$10.00'],
		['priceRon', 10, 'RON 10.00'],
		// A currency code that is also a word isn't one.
		['totalAll', 10, '10'],
		// Counts are integers, not money.
		['totalCount', 12000, '12,000'],
		['discountPercent', 15, '15%'],
		['conversionRate', 0.034, '3.4%'],
		['exchangeRate', 0.04, '0.04'],
		['interestRate', 0.25, '0.25'],
		['progress', 0.85, '0.85'],
		['marketShare', 0.3, '0.3'],
		['probability', 0.7, '70%'],
		['compressionRatio', 0.8, '0.8'],
		['sharpeRatio', -0.3, '-0.3'],
		['sizeBytes', 1536, '1.5 KB'],
		// Decimal, as the unit names say: 1 GB, not 953.7 MB.
		['sizeBytes', 1e9, '1 GB'],
		['sizeBytes', 1.5e18, '1.5 EB'],
		['sizeBytes', 3e24, '3 YB'],
		// Past the largest unit: scientific, not ~290 digits.
		['sizeBytes', 1e308, '1E308 B'],
		// A duration that doesn't say its unit: as written (see the spec below).
		['duration', 0.273, '0.273'],
		['population', 1234567.891, '1,234,567.891'],
		// Extreme magnitudes: scientific notation instead of 0 or 300 digits.
		['tiny', 1e-12, '1E-12'],
		['huge', 1.7976931348623157e308, '1.7977E308'],
		['zero', 0, '0']
	])('%s: %s reads as %s', (key, value, text) => {
		expect(fmt(key, value).text).toBe(text);
	});
	it('a duration that doesn\'t say its unit shows as written and says why; the "sourceUnit" option names it', () => {
		// 180 is 3 minutes in one API, 0.18 s in another; 1.5 may be hours. Nor do the API
		// timeouts, TTLs and intervals, whose unit is a convention each API picks.
		for (const key of [
			'duration',
			'elapsed',
			'latency',
			'ttl',
			'timeout',
			'interval',
			'uptime',
			'delay'
		]) {
			const f = fmt(key, 180);
			expect(f).toMatchObject({ kind: 'number', text: '180' });
			expect(f.unclear).toMatch(/sourceUnit/);
			expect(f.title).toBe(f.unclear);
		}
		const as = (sourceUnit: DurationUnit, n: number) =>
			formatValue('duration', n, undefined, EN_UTC, { sourceUnit }).text;
		expect(as('s', 90)).toBe('1.5 min');
		expect(as('min', 90)).toBe('1.5 h');
		expect(as('h', 1.5)).toBe('1.5 h');
		expect(as('ms', 250)).toBe('250 ms');
		// "format": "duration" says what, not in what: as written; with sourceUnit, that unit.
		const formatted = (fieldOptions: FieldOptions, n: unknown) =>
			formatValue('took', n, undefined, EN_UTC, fieldOptions);
		expect(formatted({ format: 'duration' }, 1500)).toMatchObject({
			text: '1,500',
			unclear: expect.stringMatching(/sourceUnit/)
		});
		expect(formatted({ format: 'duration', sourceUnit: 's' }, 1500).text).toBe(
			'25 min'
		);
		expect(formatted({ format: 'duration' }, 'PT25M').text).toBe('25 min');
		// A key that says its unit needs no option.
		expect(fmt('durationMs', 1500).unclear).toBeUndefined();
	});
	it('a duration takes the unit its key ends in: days, hours, minutes, micros, nanos', () => {
		for (const [key, value, text] of [
			['retentionInDays', 30, '30 d'],
			['ExpirationInDays', 7, '7 d'],
			['ttlHours', 4, '4 h'],
			['durationMinutes', 90, '1.5 h'],
			['timeoutMins', 30, '30 min'],
			['durationNanos', 1_500_000_000, '1.5 s'],
			['elapsedMicros', 1_500_000, '1.5 s'],
			['durationMs', 1500, '1.5 s'],
			['timeoutSeconds', 90, '1.5 min'],
			// A nanosecond span below a millisecond keeps its precision instead of "0 ms".
			['durationNanos', 400_000, '400 µs'],
			// A digit string, as protobuf JSON writes an int64.
			['durationNanos', '1500000000', '1.5 s'],
			// Zero in the unit the key states, not the smallest one.
			['ttlHours', 0, '0 h'],
			['durationMs', 0, '0 ms'],
			['durationNanos', 0, '0 µs']
		] as const)
			expect(fmt(key, value).text, key).toBe(text);
		// A bare `micros` states money's scale too (Google Ads' cost_micros, below): time only with a span.
		expect(fmt('duration_micros', 5000).text).toBe('5 ms');
		// A word that is also a field name of its own states too little: a range's `min`.
		expect(fmt('min', 5).kind).toBe('number');
	});
	it('a percent of 1 or less shows as written and says why; above 1, an option or a range sets its scale', () => {
		// 0.85 is 85% in one API, 0.85% in another.
		const f = fmt('completionPercent', 0.85);
		expect(f).toMatchObject({ kind: 'number', text: '0.85' });
		expect(f.unclear).toMatch(/sourceUnit/);
		expect(fmt('completionPercent', 85).text).toBe('85%');
		expect(fmt('completionPercent', 0).text).toBe('0%');
		const as = (fieldOptions: FieldOptions, n: number) =>
			formatValue('cpu_percent', n, undefined, EN_UTC, fieldOptions).text;
		expect(as({ sourceUnit: 'fraction' }, 0.85)).toBe('85%');
		expect(as({ sourceUnit: 'percent' }, 0.4)).toBe('0.4%');
		expect(as({ range: [0, 1] }, 0.4)).toBe('40%');
		expect(as({ range: [0, 100] }, 0.4)).toBe('0.4%');
		expect(as({ format: 'percent', sourceUnit: 'fraction' }, 0.25)).toBe('25%');
		expect(fmt('x', 0.25, undefined).unclear).toBeUndefined();
		// A percent scale isn't a duration's unit.
		expect(
			formatValue('duration', 90, undefined, EN_UTC, { sourceUnit: 'percent' })
				.unclear
		).toMatch(/sourceUnit/);
	});
	it('a date-time without a zone shows its wall clock, never "in 5 hours"; a sourceZone option names its zone', () => {
		// Python's utcnow().isoformat(), read in New York just after it was written.
		const ny: FormatOptions = {
			locale: 'en-US',
			timeZone: 'America/New_York',
			dates: 'relative',
			now: Date.UTC(2024, 2, 5, 14, 31)
		};
		const naive = formatValue(
			'createdAt',
			'2024-03-05T14:30:00.123456',
			undefined,
			ny
		);
		expect(naive.text).toBe('Mar 5, 2024, 2:30 PM');
		expect(naive.live).toBeUndefined();
		expect(naive.unclear).toMatch(/sourceZone/);
		// MySQL's DATETIME, the same.
		expect(
			formatValue('created', '2024-03-05 14:30:00', undefined, ny).text
		).toBe('Mar 5, 2024, 2:30 PM');
		// With an offset the moment is known: relative, in the reader's zone.
		const stated = formatValue(
			'createdAt',
			'2024-03-05T14:30:00Z',
			undefined,
			ny
		);
		expect(stated.text).toBe('1 minute ago');
		expect(stated.unclear).toBeUndefined();
		// Named, the zone makes it a moment: Prague is UTC+1 in March, UTC+2 in July.
		const prague = (s: string) =>
			formatValue('createdAt', s, undefined, EN_UTC, {
				sourceZone: 'Europe/Prague',
				dateFormat: 'iso'
			});
		expect(prague('2024-03-05T14:30:00').text).toBe('2024-03-05T13:30:00.000Z');
		expect(prague('2024-07-01T14:30:00').text).toBe('2024-07-01T12:30:00.000Z');
		expect(prague('2024-07-01T14:30:00').unclear).toBeUndefined();
		// As iso without a zone: no "Z" that it never stated.
		expect(
			formatValue('at', '2024-03-05T14:30:00', undefined, EN_UTC, {
				dateFormat: 'iso'
			}).text
		).toBe('2024-03-05T14:30:00.000');
		// Sorting and filters read the same wall clock, whatever the reader's zone.
		expect(isoMoment('2024-03-05T14:30:00')).toBe(Date.UTC(2024, 2, 5, 14, 30));
	});
	it("a date option reads epochs in the unit stated, and leaves what it can't read as written", () => {
		const date = (key: string, v: unknown, fieldOptions: FieldOptions = {}) =>
			formatValue(key, v, undefined, EN_UTC, {
				format: 'date',
				dateFormat: 'iso',
				...fieldOptions
			});
		expect(date('at', 1709719200).text).toBe('2024-03-06T10:00:00.000Z');
		expect(date('startMicros', 1709719200123456).text).toBe(
			'2024-03-06T10:00:00.123Z'
		);
		expect(date('time_ns', 1709719200123 * 1e6).text).toBe(
			'2024-03-06T10:00:00.123Z'
		);
		expect(date('ts_us', 1709719200123456).text).toBe(
			'2024-03-06T10:00:00.123Z'
		);
		for (const key of ['ts_µs', 'start_μs'])
			expect(date(key, 1709719200123456).text, key).toBe(
				'2024-03-06T10:00:00.123Z'
			);
		// The US market's release date, in seconds; not microseconds.
		expect(date('releaseUS', 1709719200).text).toBe('2024-03-06T10:00:00.000Z');
		expect(date('day', 19788, { sourceUnit: 'h' }).text).not.toMatch(/^1970/);
		// A yyyymmdd number is that day, not one in 1970.
		expect(date('at', 20231114).text).toBe('2023-11-14');
		// A microsecond epoch without the word isn't the year 55,800.
		const f = date('at', 1709719200123456);
		expect(f.kind).toBe('number');
		expect(f.unclear).toBeTruthy();
		// "05/03/2024" is May 3 to the browser, March 5 in the UK: the option doesn't apply.
		expect(date('at', '05/03/2024').kind).not.toBe('date');
	});
	it('one value above 1 settles a percent column on 0-100', () => {
		const cpu = columnKey('cpu_percent');
		const rows = rowsOf([{ cpu_percent: 0.4 }, { cpu_percent: 3 }]);
		const fieldOptions = percentScaleOf(rows, cpu, EN_UTC);
		expect(fieldOptions).toEqual({
			sourceUnit: 'percent',
			settledBy: { sourceUnit: 'values' }
		});
		expect(
			formatValue('cpu_percent', 0.4, undefined, EN_UTC, fieldOptions).text
		).toBe('0.4%');
		// All within 0-1: not settled, each value shows as written.
		expect(percentScaleOf(rows.slice(0, 1), cpu, EN_UTC)).toBeUndefined();
		// Not a percent column.
		expect(
			percentScaleOf(rowsOf([{ size: 3 }]), columnKey('size'), EN_UTC)
		).toBeUndefined();
		// A stated scale stands.
		expect(
			percentScaleOf(rows, cpu, EN_UTC, { sourceUnit: 'fraction' })
		).toEqual({ sourceUnit: 'fraction' });
	});
	it('shows a column of fractions by name as written when one value is past 1', () => {
		const odds = columnKey('winProbability');
		const rows = rowsOf([{ winProbability: 0.8 }, { winProbability: 3.5 }]);
		const fieldOptions = percentScaleOf(rows, odds, EN_UTC);
		expect(fieldOptions).toEqual({
			format: 'number',
			settledBy: { format: 'values' }
		});
		expect(
			formatValue('winProbability', 0.8, undefined, EN_UTC, fieldOptions).text
		).toBe('0.8');
		// All within 0-1: each reads as a share.
		expect(percentScaleOf(rows.slice(0, 1), odds, EN_UTC)).toBeUndefined();
		// A stated format stands, and says nothing of the scale: 0.8 may be 80%.
		expect(percentScaleOf(rows, odds, EN_UTC, { format: 'percent' })).toEqual({
			format: 'percent'
		});
	});
	it('money: the key names its own currency, and a stated scale (cents, micros, Stripe) is applied', () => {
		// Shopify's converted total beside the order's own currency.
		expect(fmt('total_price_usd', 26.8, { currency: 'EUR' }).text).toBe(
			'$26.80'
		);
		// Stripe documents every amount on its objects in the smallest unit.
		const charge = {
			id: 'ch_3PaXkL',
			object: 'charge',
			amount: 2000,
			currency: 'usd'
		};
		expect(fmt('amount', 2000, charge)).toMatchObject({
			text: '$20.00',
			title: '2000 (minor units, as Stripe sends them)'
		});
		expect(fmt('amount', 500, { ...charge, currency: 'jpy' }).text).toBe(
			'¥500'
		);
		// Without Stripe's object, nothing states it: as before.
		expect(fmt('amount', 2000, { currency: 'usd' }).text).toBe('$2,000.00');
		expect(fmt('price_cents', 1999, { currency: 'USD' }).text).toBe('$19.99');
	});
	it.each([
		// Two decimals by ISO 4217, though prices are written without: the browser alone would say none.
		['huf', 150000, 'HUF 1,500'],
		['idr', 150000, 'IDR 1,500'],
		// None by ISO 4217, but Stripe counts in hundredths.
		['isk', 500, 'ISK 5'],
		['ugx', 500, 'UGX 5'],
		// Hundredths by ISO 4217, but none for Stripe.
		['mga', 500, 'MGA 500'],
		['kwd', 1500, 'KWD 1.500'],
		['twd', 80000, 'NT$800.00']
	])('money: Stripe counts %s its own way', (currency, amount, text) => {
		const refund = { id: 're_1Pgc7', object: 'refund', amount, currency };
		expect(squash(fmt('amount', amount, refund).text)).toBe(text);
	});
	it.each([
		['HUF', 150000, 'HUF 1,500'],
		['ISK', 1500, 'ISK 1,500'],
		['IQD', 1500000, 'IQD 1,500'],
		['CLF', 15000, '1.5 CLF']
	])('money: a minor unit of %s is as ISO 4217 has it', (currency, n, text) => {
		expect(squash(fmt('amount_minor', n, { currency }).text)).toBe(text);
	});
	it("money: an item is Stripe's by its ID or its livemode, not by a common word", () => {
		const price = { object: 'price', currency: 'eur' };
		const text = (more: object) =>
			fmt('unit_amount', 2000, { ...price, ...more }).text;
		expect(text({ id: 'price_1Pgc7' })).toBe('€20.00');
		// A coupon's ID may be the seller's word.
		expect(text({ id: 'SUMMER', livemode: false })).toBe('€20.00');
		expect(text({})).toBe('€2,000.00');
		expect(text({ id: 'desk-12' })).toBe('€2,000.00');
	});
	it.each([
		['amount', { object: 'dispute', livemode: true }],
		['amount_total', { object: 'quote', livemode: false }],
		['balance', { object: 'customer', livemode: true }],
		// A kind not listed here is Stripe's by its livemode.
		['amount', { object: 'treasury.some_new_kind', livemode: true }],
		// These come without livemode, so by their ID.
		['amount_total', { object: 'item', id: 'li_1Pgc73B7' }],
		['amount', { object: 'transfer_reversal', id: 'trr_1Pgc7BB7' }],
		['amount', { object: 'fee_refund', id: 'fr_1Pgc70B7' }],
		['amount', { object: 'dispute', id: 'dp_1Pgc71B7' }]
	])("money: Stripe's %s of %j is in cents", (key, item) => {
		expect(fmt(key, 2000, { ...item, currency: 'usd' }).text).toBe('$20.00');
	});
	it.each([
		{ object: 'item', id: 'li-7' },
		{ object: 'item', id: 'ch_1Pgc73B7' },
		{ object: 'desk', id: 'li_1Pgc73B7' },
		{ livemode: true },
		{ object: 'toString', id: 'li_1Pgc73B7' }
	])("money: %j isn't Stripe's", (item) => {
		expect(fmt('amount', 2000, { ...item, currency: 'usd' }).text).toBe(
			'$2,000.00'
		);
	});
	it("money: an amount keeps the digits it has, and a code the browser can't format stays a code", () => {
		// An LLM call's cost.
		expect(fmt('response_cost', 0.000135).text).toBe('0.000135');
		expect(fmt('cost', 0.000135, { currency: 'USD' }).text).toBe('$0.000135');
		expect(fmt('amount', 20, { currency: 'USD' }).text).toBe('$20.00');
		// Coinbase: bitcoin isn't a currency Intl knows; rounding it to cents erased it.
		expect(fmt('amount', 0.00012345, { currency: 'BTC' }).text).toBe(
			'0.00012345 BTC'
		);
	});
	it('an amount is money only when its currency is named; a stated scale still applies', () => {
		// A paginator's total, a recipe's amount, a battery's charge: numbers, not $194.00.
		for (const [key, value, text] of [
			['total', 194, '194'],
			['totalElements', 1234, '1,234'],
			['amount', 2, '2'],
			['batteryCharge', 87, '87'],
			['total', '340', '340']
		] as const) {
			expect(fmt(key, value).kind, key).toBe('number');
			expect(fmt(key, value).text, key).toBe(text);
		}
		// A rate's currency field is the row's, not the rate's: Fakturoid's 21% VAT.
		expect(fmt('vat_rate', 21, { currency: 'EUR' })).toMatchObject({
			kind: 'number',
			text: '21'
		});
		// Cents are hundredths by the word, so 1999 is 19.99; only a currency makes it money.
		expect(fmt('price_cents', 1999)).toMatchObject({
			kind: 'number',
			text: '19.99',
			title: '1999 (cents)'
		});
		expect(fmt('cost_micros', 12_340_000)).toMatchObject({
			kind: 'number',
			text: '12.34'
		});
		// "Minor" takes the currency's own digits (2 for USD, 0 for JPY), so it needs one.
		expect(fmt('amount_minor', 1999)).toMatchObject({
			kind: 'number',
			text: '1,999'
		});
		expect(fmt('amount_minor', 1999, { currency: 'USD' }).text).toBe('$19.99');
		// Stated by a sibling field, a key suffix or an option: money.
		expect(fmt('total', 194, { currency: 'USD' })).toMatchObject({
			kind: 'money',
			text: '$194.00'
		});
		expect(fmt('total', '340', { currency: 'USD' }).text).toBe('$340.00');
		expect(
			formatValue('x', 1234.5, undefined, EN_UTC, { format: 'money' })
		).toMatchObject({ kind: 'money', text: '1,234.50' });
	});
	it('a currency beside an amount may name it, in its own field', () => {
		// schema.org's Offer, in the JSON-LD of nearly every product page.
		expect(fmt('price', '19.99', { priceCurrency: 'USD' })).toMatchObject({
			kind: 'money',
			text: '$19.99'
		});
		// money-rails: the currency names the cents' amount, which takes its digits.
		expect(fmt('price_cents', 1999, { price_currency: 'USD' })).toMatchObject({
			kind: 'money',
			text: '$19.99'
		});
		// A paired field names that amount's, over the row's own currency.
		expect(
			fmt('price', 10, { priceCurrency: 'USD', currency: 'EUR' }).text
		).toBe('$10.00');
		// The key's own suffix still wins over both.
		expect(
			fmt('price_eur', 10, { priceCurrency: 'USD', currency: 'CZK' }).text
		).toBe('€10.00');
		// A field naming no code, or another amount, names nothing.
		expect(fmt('price', 10, { priceCurrency: 'euro' }).kind).toBe('number');
		expect(fmt('price', 10, { shipping_price_currency: 'USD' }).kind).toBe(
			'number'
		);
	});
	it('a size is bytes only when the key says what is stored: a bare size is as written', () => {
		// GitHub's repository size is in KB; Elasticsearch's `size` a page of hits.
		expect(fmt('size', 108345).text).toBe('108,345');
		expect(fmt('pageSize', 2000).text).toBe('2,000');
		expect(fmt('fileSize', 2048).text).toBe('2 KB');
		expect(fmt('download_size', 2048).text).toBe('2 KB');
		expect(fmt('contentLength', 2048).text).toBe('2 KB');
		expect(fmt('sizeBytes', 2048).text).toBe('2 KB');
	});
	it('a number is a date only when its key says it is a moment, not by a weak word and its size', () => {
		// Ensembl's gene positions, a count of rows: numbers in the epoch window, not dates.
		for (const [key, n] of [
			['start', 140719327],
			['end', 140924929],
			['rowsUpdated', 150000000],
			['itemsCreated', 150000000]
		] as const)
			expect(fmt(key, n).kind, key).toBe('number');
		// A time word beside them, or created/updated alone (OpenAI's `created`), makes a moment.
		for (const [key, n] of [
			['startTime', 1700000000],
			['end_ts', 1700000000],
			['updatedAt', 1700000000],
			['created', 1700000000],
			['lastModified', 1700000000000],
			['createdUtc', 1700000000]
		] as const)
			expect(fmt(key, n).kind, key).toBe('date');
		// A scale word that only times have states a moment: OpenTelemetry's nanosecond fields,
		// as numbers and as the digit strings protobuf JSON writes.
		expect(fmt('startTimeUnixNano', '1700000000123456789')).toMatchObject({
			kind: 'date'
		});
		expect(fmt('timeUnixNano', 1_700_000_000_123_456_000).kind).toBe('date');
		expect(fmt('startMicros', 1_700_000_000_123_456).kind).toBe('date');
		// A money scale, or no time word beside it, is no moment.
		expect(fmt('cost_micros', 1_700_000_000).kind).toBe('number');
		expect(fmt('value_micros', 1_700_000_000_000).kind).toBe('number');
	});
	it("a column's total or tick keeps the kind and scale its values settled on", () => {
		const derived = (key: string, sample: number, n: number) =>
			formatDerived(
				key,
				n,
				{ value: sample, parent: { [key]: sample } },
				{},
				EN_UTC
			).text;
		// Sizes of 500 and 700 are numbers; their total isn't "1.2 KB".
		expect(derived('size', 500, 1200)).toBe('1,200');
		// Ratios (0.5 is 50%) total as ratios: 1.2 is 120%, not 1.2%.
		expect(derived('conversionRate', 0.5, 1.2)).toBe('120%');
		// A percent of 0.5 may be half or half a percent; its total is as unclear.
		expect(derived('discountPercent', 0.5, 1.2)).toBe('1.2');
		// On a 0-100 scale, as 0-100.
		expect(derived('discountPercent', 40, 70)).toBe('70%');
		// Bytes stay bytes, and a stated unit is still the key's.
		expect(derived('sizeBytes', 2000, 3000)).toBe('3 KB');
		expect(derived('durationMs', 1500, 4500)).toBe('4.5 s');
	});
	it.each<[string, number, string, FieldOptions?]>([
		['upKbps', 1500, '1.5 Mb/s'],
		['up', 1500, '1.5 Mb/s', { sourceUnit: 'kbps' }],
		['bitsPerSecond', 5_000_000, '5 Mb/s'],
		['basisPoints', 45, '45 bp'],
		['spread', 45, '45 bp', { sourceUnit: 'bp' }],
		['weightKg', 45.5, '45.5 kg'],
		['distanceKm', 12, '12 km'],
		['speedKmh', 80, '80 km/h'],
		['tempC', 21.5, '21.5°C'],
		['volumeGal', 3, '3 gal'],
		['leverage', 10, '10×'],
		['total_cents', 1999, '19.99'],
		['cost_micros', 1_230_000, '1.23'],
		['fundingRate', 0.0001, '0.0001'],
		['durationMs', 90_000, '1.5 min'],
		['fileSize', 1_500_000, '1.5 MB'],
		['errorRate', 0.45, '45%'],
		['priceUsd', 19.99, '$19.99'],
		['score', 4.5, '4.5'],
		['tiny', 1.5e-7, '1.5E-7']
	])('a total of one item reads as its cell: %s', (key, n, text, options) => {
		const parent = { [key]: n };
		expect(formatValue(key, n, parent, EN_UTC, options).text).toBe(text);
		expect(
			formatDerived(key, n, { value: n, parent }, parent, EN_UTC, options).text
		).toBe(text);
	});
	it.each<[string, number | string, FieldOptions, string]>([
		['share', 0.15, { sourceUnit: 'fraction' }, '15%'],
		['share', 15, { sourceUnit: 'percent' }, '15%'],
		['share', 1.5, { sourceUnit: 'fraction' }, '150%'],
		['share', '0.15', { sourceUnit: 'fraction' }, '15%'],
		['share', 0.15, { sourceUnit: 'fraction', format: 'number' }, '0.15']
	])('a unit of percentages alone shows one: %s %s %j', (key, n, o, text) => {
		expect(formatValue(key, n, { [key]: n }, EN_UTC, o).text).toBe(text);
	});
	it('a figure reads as a cell does, and an average has one decimal more than the values', () => {
		const derived = (n: number, sample: number) =>
			formatDerived(
				'x',
				n,
				{
					value: sample,
					parent: {},
					finest: () => ({ value: sample, parent: {} })
				},
				{},
				EN_UTC
			).text;
		expect(derived(0.0003, 0.0001)).toBe('0.0003');
		// The lowest of a column of long decimals, and their sum.
		expect(derived(0.000412345, 0.000412345)).toBe('0.000412');
		expect(derived(0.241646912, 0.000412345)).toBe('0.241647');
		expect(derived(38.666666666666664, 9)).toBe('38.7');
		expect(derived(38.666666666666664, 9.25)).toBe('38.667');
		expect(derived(0.080546304, 0.000412345)).toBe('0.080546');
		// Thirds of a small number: one decimal finer than the numbers it is an average of.
		expect(derived(0.00016666666666666666, 0.0001)).toBe('0.00017');
		// One item of 3,000: never 0.
		expect(derived(1 / 3000, 1)).toBe('0.0003');
	});
	it("a file's stated media type wins over its name, for a file name only", () => {
		const doc = {
			picture: 'holiday.mp3',
			mimeType: 'image/jpeg',
			caption: 'Kettle'
		};
		expect(fmt('picture', 'holiday.mp3', doc)).toMatchObject({
			kind: 'image',
			local: 'holiday.mp3'
		});
		// A caption, or the type itself, isn't the file the type speaks for.
		expect(fmt('caption', 'Kettle', doc).kind).not.toBe('image');
		expect(fmt('mimeType', 'image/jpeg', doc).kind).not.toBe('image');
		// `type: "admin"` states no media type: the name decides, as before.
		expect(
			fmt('avatar', 'me.png', { avatar: 'me.png', type: 'admin' }).kind
		).toBe('image');
		expect(
			fmt('logo', 'logo.png', { logo: 'logo.png', mimeType: 'audio/mpeg' }).kind
		).not.toBe('image');
	});
	it.each([
		// Words ending in "id" aren't ids.
		// Money words need a stated currency to read as money; see the spec below.
		['paid', 1234.5, 'number'],
		['valid', true, 'boolean'],
		['total', '99.9', 'number'],
		// The abbreviation exports write: QuickBooks' TotalAmt, a gateway's txn_amt.
		['TotalAmt', 1234.5, 'number'],
		['txn_amt', 12.5, 'number'],
		['finanzamt', 3, 'number'],
		['exchangeRate', 25.3, 'number'],
		['fxRate', 0.9, 'number'],
		['size', 10, 'number'],
		['createdAt', 1700000000, 'date']
	])('%s: %s is %s', (key, value, kind) => {
		expect(fmt(key, value).kind).toBe(kind);
	});
	it('epochs in s and ms agree', () => {
		expect(fmt('createdAt', 1700000000000).text).toBe(
			fmt('createdAt', 1700000000).text
		);
	});
});

describe('formatValue strings', () => {
	it('a format leaves a list or object as detected, never "[object Object]"', () => {
		const person = { name: 'Dan Berg', id: 7 };
		const detected = formatValue('customer', person, undefined, EN_UTC).text;
		for (const format of ['text', 'plain', 'chip', 'color', 'code'] as const)
			expect(
				formatValue('customer', person, undefined, EN_UTC, { format }).text
			).toBe(detected);
	});
	it('format "boolean" takes a yes or no as written, in any case, and leaves anything else as detected', () => {
		const as = (v: unknown) =>
			formatValue('x', v, undefined, EN_UTC, { format: 'boolean' });
		for (const yes of [true, 1, 'Yes', 'y', 'ON', 'true'])
			expect(as(yes)).toMatchObject({ kind: 'boolean', yes: true });
		for (const no of [false, 0, 'No', 'n', 'off', 'FALSE'])
			expect(as(no)).toMatchObject({ kind: 'boolean', yes: false });
		expect(as('delivered').kind).not.toBe('boolean');
		expect(as(42).kind).not.toBe('boolean');
	});
	it('format "color" takes a CSS color and leaves anything else as detected', () => {
		const as = (v: string) =>
			formatValue('x', v, undefined, EN_UTC, { format: 'color' }).kind;
		for (const c of ['#f80', 'rgb(255 136 0)', 'RebeccaPurple', 'transparent'])
			expect(as(c)).toBe('color');
		expect(as('delivered')).not.toBe('color');
	});
	it('format "email" takes an address and leaves anything else as detected', () => {
		const as = (v: string) =>
			formatValue('x', v, undefined, EN_UTC, { format: 'email' });
		expect(as(' ann@example.com ')).toMatchObject({
			kind: 'email',
			text: 'ann@example.com'
		});
		expect(as('4242 4242 4242 4242').kind).not.toBe('email');
	});
	it.each([
		['x', '2024-03-05', 'Mar 5, 2024'],
		['x', '2024-03-05T14:30:00Z', 'Mar 5, 2024, 2:30 PM']
	])('%s: %s reads as %s', (key, value, text) => {
		expect(fmt(key, value).text).toBe(text);
	});
	it.each([
		['x', '2024-13-45', 'text'],
		['homepage', 'https://example.com/a', 'link'],
		['x', 'https://example.com/a.png', 'image'],
		['avatar', 'https://example.com/u/1', 'image'],
		['x', 'ann@example.com', 'email'],
		['x', '#ff8800', 'color'],
		['x', 'rgb(255, 136, 0)', 'color'],
		['x', 'rgba(255,136,0,.5)', 'color'],
		['x', 'hsl(32deg 100% 50% / 50%)', 'color'],
		['x', 'oklch(0.75 0.18 60)', 'color'],
		// A hash and digits is an order or ticket number, unless the key says color.
		['order', '#1201', 'text'],
		['x', '#123', 'text'],
		['background', '#111', 'color'],
		['x', 'rgb(1, 2)', 'text'],
		['x', 'lab(see notes)', 'text'],
		['orderNumber', 'ORD-202600001', 'plain'],
		['code', 'has spaces in it', 'text'],
		['description', 'shipped', 'text']
	])('%s: %s is %s', (key, value, kind) => {
		expect(fmt(key, value).kind).toBe(kind);
	});
	it('a path or a repository with an @ is no address', () => {
		for (const s of [
			'../../node_modules/@types/trusted-types/index.d.ts',
			'git@github.com:nodejs/postject.git',
			'pkg:npm/@vscode/ripgrep.js',
			'C:\\me@work\\notes.txt'
		])
			expect(fmt('repository', s).kind, s).not.toBe('email');
		expect(fmt('x', 'ann.b+shop@mail.example.com').kind).toBe('email');
	});
	it('text that ends in a file name is a picture only where all of it is one path', () => {
		for (const [key, s] of [
			['note', 'taken again, with og.png'],
			['sprite', 'node ./scripts/sprite.js --out dist/sprite.svg'],
			['snippet', '<img src="a.jpg?1">'],
			['ext', '.png'],
			['Files', '.jpg, .jpeg, .png']
		])
			expect(fmt(key, s).kind, s).not.toBe('image');
		expect(fmt('x', 'shots/out.png').kind).toBe('image');
		expect(fmt('file', 'Flag of Andorra.svg').kind).toBe('image');
		expect(
			fmt('x', 'My cat.png', { x: 'My cat.png', type: 'image/png' }).kind
		).toBe('image');
	});
	it('a name with "markdown" in it makes markdown only of text with marks, or lines', () => {
		for (const [key, s] of [
			['markdown-it', '^14.3.3'],
			['markdown-it', '~2.0.0'],
			['lint:markdown', 'markdownlint "*.md" "docs/**/*.md" "#node_modules"'],
			['markdownDescription', 'Allow empty classes.']
		])
			expect(fmt(key, s).kind, s).not.toBe('markdown');
		for (const s of [
			'Ships **today**',
			'Set `a` to *b*',
			'See [the docs](https://a.b)',
			'See [the docs][1]',
			'_Deprecated_',
			'Use __"Change model"__',
			'~~Gone~~',
			'# Title',
			'- one',
			'One.\n\nTwo.',
			'a<br>b',
			'https://a.b is up'
		])
			expect(fmt('markdownDescription', s).kind, s).toBe('markdown');
	});
	it('a mailto link reads as its address', () => {
		expect(fmt('contact', 'mailto:ann@example.com')).toMatchObject({
			kind: 'email',
			text: 'ann@example.com',
			href: 'mailto:ann@example.com'
		});
	});
	it('a masked email or a link that reads a masked value links nowhere', () => {
		expect(fmt('email', 'j•••@example.com')).toMatchObject({
			text: 'j•••@example.com',
			href: undefined
		});
		const user = { name: 'Ann', id: '••••1234' };
		const link = { link: "'https://example.com/users/' + id" };
		expect(formatValue('id', user.id, user, {}, link).href).toBeUndefined();
		expect(formatValue('name', user.name, user, {}, link).href).toBeUndefined();
	});
	it('chips for status-like keys with semantic tone', () => {
		const f = fmt('status', 'shipped');
		expect(f.kind).toBe('chip');
		expect(f.tone).toBe('good');
		expect(toneOf('cancelled')).toBe('bad');
		expect(toneOf('in-progress')).toBe('warn');
		expect(toneOf('on hold')).toBe('warn');
		expect(toneOf('On-Hold')).toBe('warn');
		expect(typeof toneOf('on')).toBe('number');
		expect(typeof toneOf('gold')).toBe('number');
	});
	it('json inside a string', () => {
		const f = fmt('payload', '{"customer":{"id":7,"tier":"gold"}}');
		expect(f.kind).toBe('json');
		expect(f.parsed).toEqual({ customer: { id: 7, tier: 'gold' } });
		// However short, JSON with something in it opens; written out is for JSON that would show nothing.
		expect(fmt('note', '{"by":"support"}')).toMatchObject({
			kind: 'json',
			parsed: { by: 'support' }
		});
		expect(fmt('tags', '["a"]').kind).toBe('json');
		for (const empty of ['[""]', '[]', '{}', '[null, ""]', '[[], {}]'])
			expect(fmt('defaultValue', empty), empty).toMatchObject({
				kind: 'plain',
				text: empty
			});
		expect(parseJsonString('[1, 2')).toBeUndefined();
		expect(parseJsonString('"x"')).toBeUndefined();
	});
	it('tooltips only when they add something', () => {
		expect(fmt('items', 42).title).toBeUndefined();
		expect(fmt('city', 'Brno').title).toBeUndefined();
		expect(fmt('amount', 1234.5).title).toBe('1234.5');
		expect(fmt('homepage', 'https://example.com/a?b=1').title).toBe(
			'https://example.com/a?b=1'
		);
		expect(fmt('link', 'https://example.com/').text).toBe('example.com');
		expect(fmt('link', 'https://example.com/#org').text).toBe(
			'example.com/#org'
		);
		expect(fmt('link', 'https://example.com/a?b=1#c').text).toBe(
			'example.com/a?…#c'
		);
		expect(keyTooltip('orderNumber', 'Order number')).toBeUndefined();
		expect(keyTooltip('customer_id', 'Customer ID')).toBeUndefined();
		expect(keyTooltip('items', 'Qty')).toBe('items');
	});
	it('null and booleans', () => {
		expect(fmt('x', null).kind).toBe('null');
		expect(fmt('x', false).text).toBe('No');
	});
	it('an object or list as text reads as shown in a table cell, never [object Object]', () => {
		expect(fmt('customer', { name: 'Cleo Müller', city: 'Brno' }).text).toBe(
			'Cleo Müller'
		);
		expect(fmt('tags', ['a', 'b']).text).toBe('2 items');
	});
});

describe('detectShape', () => {
	it('array of objects is a table with union columns', () => {
		const s = asTable(detectShape([{ a: 1 }, { a: 2, b: 3 }]));
		expect(s.columns).toEqual(['a', 'b']);
	});
	it('one row, or a few rows of one field, are a list', () => {
		expect(detectShape([{ a: 1, b: 2 }]).kind).toBe('list');
		expect(detectShape([{ a: 1 }, { a: 2 }]).kind).toBe('list');
		expect(
			detectShape(Array.from({ length: 6 }, (_, i) => ({ a: i }))).kind
		).toBe('table');
		expect(
			detectShape([
				{ a: 1, b: 1 },
				{ a: 2, b: 2 }
			]).kind
		).toBe('table');
	});
	it('disjoint objects are a list, not a sparse table', () => {
		const s = detectShape([{ a: 1 }, { b: 1 }, { c: 1 }, { d: 1 }, { e: 1 }]);
		expect(s.kind).toBe('list');
	});
	it('short strings are chips, long primitive arrays a table', () => {
		expect(detectShape(['a', 'b']).kind).toBe('chips');
		const many = Array.from({ length: 50 }, (_, i) => `item ${i}`);
		expect(asTable(detectShape(many)).columns).toEqual([VALUE_COLUMN]);
		expect(detectShape([1, 'x', null]).kind).toBe('list');
	});
	it('many objects sharing a core of fields are a table, rare extras or not; a shared key path moves to the heading', () => {
		const lock = Object.fromEntries(
			Array.from({ length: 12 }, (_, i) => [
				`node_modules/pkg-${i}`,
				{
					version: '1.0.0',
					license: 'MIT',
					...(i === 0 && {
						cpu: ['x64'],
						os: ['linux'],
						bin: {},
						funding: {}
					})
				}
			])
		);
		const t = asTable(detectShape({ '': { name: 'root' }, ...lock }));
		expect(t.rows[1].cells[KEY_COLUMN]).toBe('pkg-0');
		expect(t.rows[1].key).toBe('node_modules/pkg-0');
		expect(t.labels).toEqual({ [KEY_COLUMN]: 'Key: node_modules/…' });
	});
	it('names pinned to versions are a table of name and version; a few stay fields', () => {
		const deps = asTable(
			detectShape({
				svelte: '^5.0.0',
				vite: '8.3.4',
				'd3-force': '~3.0'
			})
		);
		expect(deps.columns).toEqual(['name', 'version']);
		expect(deps.rows[2].cells).toEqual({ name: 'd3-force', version: '~3.0' });
		expect(detectShape({ node: '>=18', npm: '>=9' }).kind).toBe('object');
		expect(
			detectShape({
				dev: 'vite dev',
				build: 'vite build',
				test: 'vitest'
			}).kind
		).toBe('object');
	});
	it('header-row matrix', () => {
		const s = asTable(
			detectShape([
				['name', 'age'],
				['Ann', 3],
				['Bob', 4]
			])
		);
		expect(s.rows[1].cells).toEqual({ name: 'Bob', age: 4 });
	});
	it('dictionary of similar objects is a keyed table', () => {
		const s = asTable(
			detectShape({
				u1: { n: 1 },
				u2: { n: 2 },
				u3: { n: 3, m: 1 }
			})
		);
		expect(s.columns).toEqual([KEY_COLUMN, 'n', 'm']);
		expect(s.rows[0].cells[KEY_COLUMN]).toBe('u1');
	});
	it('ordinary object and empties', () => {
		expect(detectShape({ a: 1, b: { c: 2 } }).kind).toBe('object');
		expect(detectShape([])).toEqual({ kind: 'empty', of: 'array' });
		expect(detectShape({})).toEqual({ kind: 'empty', of: 'object' });
	});
});

describe('pivot', () => {
	const bundle = {
		en: { common: { save: 'Save', cancel: 'Cancel' }, nav: { home: 'Home' } },
		fr: { common: { save: 'Enregistrer' }, nav: { home: 'Accueil' } },
		de: { common: { save: 'Speichern' }, extra: 'Nur deutsch' }
	};
	it('locale-keyed objects pivot to one row per key path, one column per language', () => {
		const s = asTable(detectShape(bundle));
		expect(s.pivot).toBe('missing');
		expect(s.columns).toEqual([KEY_COLUMN, 'en', 'fr', 'de']);
		expect(keysOf(s.rows)).toEqual([
			'common.save',
			'common.cancel',
			'nav.home',
			'extra'
		]);
		expect(s.rows[1].cells).toEqual({
			[KEY_COLUMN]: 'common.cancel',
			en: 'Cancel'
		});
		expect(s.rows[3].cells.de).toBe('Nur deutsch');
	});
	it('only locale-like keys pivot automatically; view: pivot forces it', () => {
		const users = {
			u1: { name: 'A', age: 1 },
			u2: { name: 'B', age: 2 },
			u3: { name: 'C', age: 3 }
		};
		expect(detectShape(users)).not.toHaveProperty('pivot');
		expect(shapeFor(users, undefined, 'pivot')).toMatchObject({
			pivot: 'differs'
		});
		expect(
			detectShape({
				'pt-BR': { a: 'x' },
				zh_Hant: { a: 'y' },
				en_EN: { a: 'z' }
			})
		).toMatchObject({
			pivot: 'missing'
		});
		expect(detectShape({ en: { a: 'x' } })).not.toHaveProperty('pivot');
		const perLocaleRecords = {
			'cs-CZ': {
				language: 'Czech',
				speakers: 10700000,
				rtl: false
			},
			'de-DE': {
				language: 'German',
				speakers: 95000000,
				rtl: false
			},
			'pl-PL': {
				language: 'Polish',
				speakers: 40000000,
				rtl: false
			}
		};
		expect(detectShape(perLocaleRecords)).not.toHaveProperty('pivot');
	});
	it('translation keys are any language tag, and only language tags', () => {
		const longTags = {
			'zh-Hant-TW': { hello: '你好' },
			'es-419': { hello: 'Hola' },
			'sr-Latn-RS': { hello: 'Zdravo' }
		};
		expect(detectShape(longTags)).toHaveProperty('pivot', 'missing');
		const services = {
			api: { url: 'https://api.example.com' },
			web: { url: 'https://example.com' }
		};
		expect(detectShape(services)).not.toHaveProperty('pivot', 'missing');
	});
	it('language columns are named in the UI locale', () => {
		expect(languageLabel('fr', 'en-US')).toBe('French (fr)');
		expect(languageLabel('pt-BR', 'en-US')).toBe(
			'Brazilian Portuguese (pt-BR)'
		);
		expect(languageLabel('fr', 'cs-CZ')).toBe('francouzština (fr)');
		expect(languageLabel('xx', 'en-US')).toBe('xx');
	});
	it('environment names pivot automatically', () => {
		const s = detectShape({
			dev: { pool: 5 },
			staging: { pool: 20 },
			prod: { pool: 20 }
		});
		expect(s).toMatchObject({ pivot: 'differs' });
		expect(detectShape({ dev: { a: 1 }, alice: { a: 2 } })).not.toHaveProperty(
			'pivot'
		);
	});
	it('differingCells flags the cells that disagree with the majority', () => {
		const cols = ['dev', 'staging', 'prod'];
		const row = (cells: Record<string, unknown>) => ({ key: 'k', cells });
		expect(
			differingCells(
				row({
					dev: 5,
					staging: 20,
					prod: 20
				}),
				cols
			)
		).toEqual(new Set(['dev']));
		expect(
			differingCells(
				row({
					dev: 1,
					staging: 1,
					prod: 1
				}),
				cols
			)
		).toEqual(new Set());
		expect(
			differingCells(
				row({
					dev: 1,
					staging: 2,
					prod: 3
				}),
				cols
			)
		).toEqual(new Set(cols));
		expect(differingCells(row({ dev: true, staging: true }), cols)).toEqual(
			new Set(['prod'])
		);
		expect(
			differingCells(
				row({
					dev: [1, 2],
					staging: [1, 2],
					prod: [1, 2]
				}),
				cols
			).size
		).toBe(0);
		expect(differingCells(row({ a: 1, b: 2 }), ['a', 'b'])).toEqual(
			new Set(['a', 'b'])
		);
	});
	it('flattenLeaves keeps arrays and empty objects as values', () => {
		expect([...flattenLeaves({ a: { b: 1, c: [1] }, d: {} })]).toEqual([
			['a.b', 1],
			['a.c', [1]],
			['d', {}]
		]);
	});
});

describe('summarize', () => {
	// By the title field, else the first short values: three at most, about 40 characters.
	it.each([
		[
			{
				id: 7,
				name: 'Cleo',
				tier: 'gold'
			},
			'Cleo'
		],
		// One or two plain values keep their keys, unless a key names the object.
		[{ method: 'card', amount: 5 }, 'method: card, amount: 5'],
		[{ type: 'string', format: 'uri' }, 'type: string, format: uri'],
		[
			{
				brand: 'visa',
				last4: '8735',
				note: 'x'
			},
			'visa · 8735 · x'
		],
		[
			{
				street: '14 Main St',
				city: 'Prague',
				country: 'CZ'
			},
			'14 Main St · Prague · CZ'
		],
		[
			{
				a: 'one',
				b: 'two',
				c: 'three',
				d: 'four'
			},
			'one · two · three +1'
		],
		// A dependency list: who, not which version, even when there is one.
		[{ tinyexec: '^1.0.1' }, 'tinyexec'],
		[
			{
				tinyexec: '^1.0.1',
				keyv: '^5.6.0',
				semver: '7.8.5',
				ms: '2.1.3'
			},
			'tinyexec, keyv, semver +1'
		],
		[
			{
				street: 'Wenceslas Square 1',
				city: 'Prague 1 Old Town',
				country: 'CZ'
			},
			'Wenceslas Square 1 · Prague 1 Old Town +1'
		],
		[{ name: 'x'.repeat(80), b: 1 }, '1 +1'],
		// A one-field level reads as what it holds, as sections fold such levels.
		[{ nested: { a: 1 } }, 'a: 1'],
		[{ type: 'string' }, 'type: string'],
		[{ a: { b: 1 }, c: { d: 2 } }, '…'],
		[[1, 2], '2 items'],
		['{"title":"In a string"}', 'In a string']
	])('summarizes %j as %s', (value, expected) => {
		expect(summarize(value)).toBe(expected);
	});
	// Ranked by what the field's name means, not a fixed list.
	it.each([
		[
			{
				id: 100000,
				orderNumber: 'ORD-1',
				status: 'paid'
			},
			'ORD-1'
		],
		[{ customerId: 7, productName: 'Lamp' }, 'Lamp'],
		[
			{
				id: 7,
				displayName: 'Cleo',
				email: 'c@x.io'
			},
			'Cleo'
		],
		[{ id: 'evt_1', type: 'login' }, 'evt_1'],
		[{ method: 'card', amount: 5 }, 'card'],
		[{ amount: 5, currency: 'EUR' }, undefined]
	])('titles %j with %s', (value, expected) => {
		expect(titleOf(value)).toBe(expected);
	});
	it('a title option field wins when it holds a value', () => {
		expect(titleOf({ name: 'Cleo', tier: 'gold' }, 'tier')).toBe('gold');
		expect(titleOf({ name: 'Cleo', tier: null }, 'tier')).toBe('Cleo');
	});
});

describe('a number written as text', () => {
	it.each([
		['sizeBytes', 1048576],
		['content_length', 2048],
		['bitrate', 128000],
		['weightKg', 5],
		['speed_kmh', 12.5],
		['conversionRate', 0.25],
		['probability', 0.8],
		['durationMs', 1500],
		['cpuPercent', 40],
		['retry_count', 12000],
		['price', 12.5]
	])('reads for what its key names, as the number does: %s', (key, n) => {
		const text = (v: unknown) => formatValue(key, v, {}, EN_UTC).text;
		expect(text(String(n))).toBe(text(n));
		expect(text(n)).not.toBe(String(n));
	});

	it.each([
		['id', '1048576'],
		['zip', '02139'],
		['code', '12345'],
		['reference', '1048576'],
		['value', '12.50']
	])('stays as written where its key names no kind: %s', (key, s) => {
		expect(formatValue(key, s, {}, EN_UTC).text).toBe(s);
	});

	it('settles a column of fractions by one above 1, as numbers do', () => {
		const odds = columnKey('probability');
		const rows = rowsOf([{ probability: '0.8' }, { probability: '3.5' }]);
		expect(settledOptions(rows, odds, EN_UTC)).toEqual({
			format: 'number',
			settledBy: { format: 'values' }
		});
	});
});

describe('table ops', () => {
	const rows = rowsOf([
		{
			name: 'beta',
			n: 10,
			s: 'paid'
		},
		{
			name: 'Alpha',
			n: 2,
			s: null
		},
		{
			name: 'alpha 10',
			n: null,
			s: 'open'
		},
		{
			name: 'alpha 9',
			n: 1000,
			s: 'paid'
		}
	]);
	it.each([
		['n', 'asc', [1, 0, 3, 2]],
		['n', 'desc', [3, 0, 1, 2]],
		['name', 'asc', [1, 3, 2, 0]]
	] as const)(
		'sorts by %s %s: numerically, naturally, empties last',
		(col, dir, expected) => {
			expect(keysOf(sortRows(rows, col, dir, {}))).toEqual(expected);
		}
	);
	it('sorts NaN after every number, wherever it starts', () => {
		const nan = rowsOf([{ n: 3 }, { n: NaN }, { n: 1 }, { n: 2 }]);
		expect(keysOf(sortRows(nan, 'n', 'asc', {}))).toEqual([2, 3, 0, 1]);
		const first = rowsOf([{ n: NaN }, { n: 3 }, { n: 1 }, { n: 2 }]);
		expect(keysOf(sortRows(first, 'n', 'asc', {}))).toEqual([2, 3, 1, 0]);
	});
	it('keeps equal values in their order both ways; a column of numbers and text sorts as before', () => {
		const ties = rowsOf([{ n: 2 }, { n: 1 }, { n: 2 }, { n: null }, { n: 1 }]);
		expect(keysOf(sortRows(ties, 'n', 'asc', {}))).toEqual([1, 4, 0, 2, 3]);
		expect(keysOf(sortRows(ties, 'n', 'desc', {}))).toEqual([0, 2, 1, 4, 3]);
		const mixed = rowsOf([{ v: 'b' }, { v: 10 }, { v: 'a' }, { v: 9 }]);
		expect(keysOf(sortRows(mixed, 'v', 'asc', {}))).toEqual([3, 1, 2, 0]);
	});
	it('sorts objects and lists by what their cells show', () => {
		// An object by its name, whichever field the data lists first.
		const people = rowsOf([
			{ who: { id: 1, name: 'Cyril' } },
			{ who: { name: 'Ann', id: 2 } },
			{ who: { id: 3, name: 'Bea' } }
		]);
		expect(keysOf(sortRows(people, 'who', 'asc', {}))).toEqual([1, 2, 0]);
		// The title option picks the field the cell shows.
		const titled = rowsOf([
			{ who: { name: 'Ann', city: 'Praha' } },
			{ who: { name: 'Bea', city: 'Brno' } }
		]);
		expect(
			keysOf(sortRows(titled, 'who', 'asc', {}, undefined, undefined, 'city'))
		).toEqual([1, 0]);
		// Chips by their values; a list of objects by how many.
		const tags = rowsOf([
			{ t: ['urgent'] },
			{ t: ['gift', 'express'] },
			{ t: ['gift'] }
		]);
		expect(keysOf(sortRows(tags, 't', 'asc', {}))).toEqual([2, 1, 0]);
		const lines = rowsOf([{ l: [{ a: 1 }, { a: 2 }] }, { l: [{ a: 3 }] }]);
		expect(keysOf(sortRows(lines, 'l', 'asc', {}))).toEqual([1, 0]);
	});
	it('filters by raw and formatted text, tokens ANDed', () => {
		expect(keysOf(filterRows(rows, ['name', 'n', 's'], 'alpha paid'))).toEqual([
			3
		]);
		expect(keysOf(filterRows(rows, ['n'], '1,000'))).toEqual([3]);
		expect(filterRows(rows, ['name'], '').length).toBe(4);
	});
	it('finds text whatever its accents and case, both ways', () => {
		const people = [
			{ key: 0, cells: { name: 'Žofie Dvořáková' } },
			{ key: 1, cells: { name: 'Zofie Dvorakova' } },
			{ key: 2, cells: { name: 'Jürgen Straße' } }
		];
		expect(keysOf(filterRows(people, ['name'], 'zofie dvorak'))).toEqual([
			0, 1
		]);
		expect(keysOf(filterRows(people, ['name'], 'ŽOFIE'))).toEqual([0, 1]);
		expect(keysOf(filterRows(people, ['name'], 'jurgen strasse'))).toEqual([2]);
	});
	it('numeric range and position for color scales', () => {
		const range = numericRange(rows, 'n', amountIn);
		expect(range).toEqual({ min: 2, max: 1000 });
		expect(rangePosition(2, range, amountIn)).toBe(0);
		expect(rangePosition(1000, range, amountIn)).toBe(1);
		expect(rangePosition(null, range, amountIn)).toBeUndefined();
		expect(numericRange(rows, 'name', amountIn)).toBeUndefined();
		expect(rangePosition(7, { min: 7, max: 7 }, amountIn)).toBe(0.5);
	});
	it.each([
		['n', 'count', 3],
		['n', 'sum', 1012],
		['n', 'min', 2],
		['n', 'max', 1000],
		['s', 'distinct', 2],
		['name', 'min', undefined],
		['name', 'sum', undefined]
	] as const)(
		'aggregates %s by %s, ignoring empties; text has no min or max',
		(col, op, expected) => {
			expect(aggregate(rows, col, op, {})).toBe(expected);
		}
	);
	it('sums and averages count prices written as digits in a string, and say what they leave out', () => {
		const prices = rowsOf([
			{ price: '19.99' },
			{ price: 5 },
			{ price: 'about 20' },
			{ price: 'n/a' },
			{ price: null }
		]);
		expect(aggregate(prices, 'price', 'sum', {})).toBe(24.99);
		expect(aggregate(prices, 'price', 'avg', {})).toBeCloseTo(12.495, 3);
		// "n/a" is a word for no value, as an empty cell is.
		for (const fn of ['sum', 'avg', 'min', 'max', 'median', 'p95'] as const)
			expect(leftOutOf(prices, 'price', fn, {}), fn).toEqual({
				count: 1,
				of: 3,
				values: ['about 20'],
				more: 0
			});
		expect(leftOutOf(prices, 'price', 'count', {})).toBeUndefined();
		expect(aggregate(prices, 'price', 'max', {})).toBe('19.99');
		expect(aggregate(prices, 'price', 'min', {})).toBe(5);
	});
	it('names the first few distinct values a total leaves out, in row order, and counts the rest', () => {
		const prices = rowsOf(
			['~4', 3, 'TBD', '~4', '-', true, '?', 'TBD', 'N/A'].map((price) => ({
				price
			}))
		);
		expect(leftOutOf(prices, 'price', 'avg', {})).toEqual({
			count: 7,
			of: 8,
			values: ['~4', 'TBD', '-'],
			more: 2
		});
	});
	it('names a long left-out value on one line, cut short', () => {
		const notes = rowsOf([
			{ p: 'pending review by the regional offices\nand the board' },
			{ p: 4 }
		]);
		expect(leftOutOf(notes, 'p', 'sum', {})).toEqual({
			count: 1,
			of: 2,
			values: ['pending review by the regional offices…'],
			more: 0
		});
	});
	it('the earliest, the latest and a count leave nothing out: dates and text are what they compare', () => {
		const files = rowsOf([
			{ modified: '2026-11-21T08:00:00Z' },
			{ modified: '2026-11-22T09:30:00Z' },
			{ modified: null }
		]);
		expect(aggregate(files, 'modified', 'max', {})).toBe(
			'2026-11-22T09:30:00Z'
		);
		for (const fn of ['min', 'max', 'count', 'distinct'] as const)
			expect(leftOutOf(files, 'modified', fn, {})).toBeUndefined();
		const some = rowsOf([{ d: '2026-11-21' }, { d: 'soon' }, { d: '' }]);
		for (const fn of ['min', 'max', 'median'] as const)
			expect(leftOutOf(some, 'd', fn, {}), fn).toMatchObject({
				count: 1,
				of: 2
			});
	});
	it('sums drop float noise, as a summed list does', () => {
		const prices = rowsOf([{ p: 0.1 }, { p: 0.2 }]);
		expect(aggregate(prices, 'p', 'sum', {})).toBe(0.3);
	});
	it('aggregates: averages, no rows, dates', () => {
		expect(aggregate(rows, 'n', 'avg', {})).toBeCloseTo(337.33, 2);
		expect(aggregate([], 'n', 'max', {})).toBeUndefined();
		const dates = rowsOf([{ d: '2026-03-01' }, { d: '2025-12-24' }]);
		expect(aggregate(dates, 'd', 'min', {})).toBe('2025-12-24');
	});
	it('groups rows by value, largest first, with aggregates', () => {
		const g = groupRows(
			rows,
			's',
			[
				['n', 'sum'],
				['name', 'count']
			],
			() => ({})
		);
		expect(g.columns).toEqual([
			's',
			'n',
			groupAggKey('count', 'name'),
			GROUP_ROWS
		]);
		expect(
			g.rows.map((r) => [r.cells.s, r.cells[GROUP_COUNT], r.cells.n])
		).toEqual([
			['paid', 2, 1010],
			[null, 1, 2],
			['open', 1, null]
		]);
		expect((g.rows[0].cells[GROUP_ROWS] as unknown[]).length).toBe(2);
		expect(new Set(keysOf(g.rows)).size).toBe(3);
	});
	it('histogram uses round edges and counts every value once', () => {
		const values = Array.from({ length: 100 }, (_, i) => i * 1.37);
		const h = histogram(values)!;
		expect(h.counts.reduce((a, b) => a + b, 0)).toBe(100);
		expect(h.edges[0]).toBeLessThanOrEqual(0);
		expect(h.edges.at(-1)!).toBeGreaterThanOrEqual(99 * 1.37);
		const step = h.edges[1] - h.edges[0];
		expect([1, 2, 5, 10, 20, 50].includes(step)).toBe(true);
		expect(h.counts.length).toBeGreaterThanOrEqual(5);
	});
	it('histogram edge cases', () => {
		expect(histogram([])).toBeUndefined();
		expect(histogram([NaN, Infinity])).toBeUndefined();
		expect(histogram([7, 7, 7])).toEqual({
			edges: [7, 8],
			counts: [3],
			discrete: true
		});
		const ints = histogram([1, 2, 3, 4, 5, 6])!;
		expect(ints.edges[1] - ints.edges[0]).toBeGreaterThanOrEqual(1);
		expect(ints.discrete).toBe(true);
		expect(histogram([0.5, 1.5, 2.5, 3.5, 9.9])!.discrete).toBe(false);
		expect(ints.counts.reduce((a, b) => a + b, 0)).toBe(6);
		const neg = histogram([-5, -1, 0, 3])!;
		expect(neg.edges[0]).toBeLessThanOrEqual(-5);
		expect(neg.counts.reduce((a, b) => a + b, 0)).toBe(4);
	});
	it('commonFields keeps only values shared by every row', () => {
		const r = [
			{
				key: 0,
				cells: {
					currency: 'EUR',
					a: 1,
					o: {}
				}
			},
			{
				key: 1,
				cells: {
					currency: 'EUR',
					a: 2,
					o: {}
				}
			}
		];
		expect(commonFields(r)).toEqual({ currency: 'EUR' });
		expect(
			commonFields([...r, { key: 2, cells: { currency: 'USD', a: 1 } }])
		).toEqual({});
	});
	it('exports CSV with quoting and JSON for nested values', () => {
		const csv = toCsv(cols('a', 'b'), labels('A', 'B'), [
			{ key: 0, cells: { a: 'x,"y"', b: { c: 1 } } }
		]);
		expect(csv).toBe('A,B\r\n"x,""y""","{""c"":1}"\r\n');
	});
	it('exports -0 as written, while grouping takes it as 0', () => {
		const rows = [
			{ key: 0, cells: { a: -0 } },
			{ key: 1, cells: { a: 0 } }
		];
		expect(toCsv(cols('a'), labels('A'), rows)).toBe('A\r\n-0\r\n0\r\n');
		expect(valueText(-0)).toBe(valueText(0));
	});
});

describe('values written the way a Chinese document writes them', () => {
	const show = (
		key: string,
		value: unknown,
		o = EN_UTC,
		fieldOptions?: FieldOptions
	) => formatValue(key, value, undefined, o, fieldOptions);

	it('a percentage written into the text', () => {
		expect(show('x', '12.5%')).toMatchObject({
			kind: 'percent',
			text: '12.5%'
		});
		expect(show('x', '-3 %')).toMatchObject({ kind: 'percent', text: '-3%' });
		expect(show('x', '12.5％').kind).toBe('percent');
	});

	it('a date as Chinese documents write it, with or without its time', () => {
		expect(show('日期', '2024年3月5日')).toMatchObject({
			kind: 'date',
			text: 'Mar 5, 2024'
		});
		expect(show('日期', '2024年3月5日 14:30').text).toContain('2:30');
		expect(
			show('日期', '2024年3月5日', { ...EN_UTC, locale: 'zh-CN' }).text
		).toBe('2024年3月5日');
		// Not a real day: not a date.
		expect(show('日期', '2024年2月31日').kind).not.toBe('date');
		// Nor a real time.
		expect(show('日期', '2024年3月5日 14:99').kind).not.toBe('date');
		expect(show('trade_date', '20240105149900').kind).not.toBe('date');
	});

	it('a calendar date as digits, when the key names a moment', () => {
		expect(show('trade_date', '20240105')).toMatchObject({
			kind: 'date',
			text: 'Jan 5, 2024'
		});
		expect(show('trade_date', 20240105)).toMatchObject({ kind: 'date' });
		expect(show('value', '20240105').kind).not.toBe('date');
	});

	it('a number with thousand groups, but not the ambiguous ones', () => {
		expect(show('x', '1,234.56')).toMatchObject({
			kind: 'number',
			text: '1,234.56'
		});
		expect(show('x', '1.234,56', { ...EN_UTC, locale: 'de-DE' }).text).toBe(
			'1.234,56'
		);
		expect(show('x', '1,234,567').text).toBe('1,234,567');
		// One group alone could be a decimal: it stays text, as in a CSV.
		expect(show('x', '1,234').kind).not.toBe('number');
		expect(show('id', '1,234.56').kind).not.toBe('number');
	});

	it('a multiplier scales the value, and the hover keeps the data', () => {
		const f = show('amount', 1234, EN_UTC, {
			multiplier: 10000,
			currency: 'CNY'
		});
		expect(f.text).toBe('CN¥12,340,000.00');
		expect(f.title).toBe('1234 × 10000');
		const zh = show(
			'amount',
			1234,
			{ ...EN_UTC, locale: 'zh-CN' },
			{ multiplier: 10000, currency: 'CNY' }
		);
		expect(zh.text).toBe('¥12,340,000.00');
		expect(show('amount', 1234, EN_UTC, { multiplier: 10000 }).text).toBe(
			'12,340,000'
		);
	});
});

describe('a trading dashboard', () => {
	const show = (
		key: string,
		value: unknown,
		parent?: unknown,
		fieldOptions?: FieldOptions
	) => formatValue(key, value, parent, EN_UTC, fieldOptions);

	it('keeps a price’s own digits, floored at two', () => {
		expect(show('lastPrice', '0.00001234').text).toBe('0.00001234');
		expect(show('lastPrice', '0.0000009876').text).toBe('0.0000009876');
		expect(show('lastPrice', '65414.00000000').text).toBe('65,414.00');
		expect(show('lastPrice', 65414).text).toBe('65,414.00');
		expect(show('lastPrice', '0.12340000').text).toBe('0.1234');
		// A venue's tick size settles the row's digits.
		expect(
			show('lastPrice', '65414.12345678', { tickSize: '0.01000000' }).text
		).toBe('65,414.12');
	});

	it('signs and tones a change, never a price', () => {
		expect(show('lastPrice', 65414).tone).toBeUndefined();
		expect(show('priceChange', '2.64')).toMatchObject({
			text: '+2.64',
			tone: 'good'
		});
		expect(show('priceChange', '-1833.22000000')).toMatchObject({
			text: '-1,833.22',
			tone: 'bad'
		});
		expect(show('unRealizedProfit', '45.00000000')).toMatchObject({
			text: '+45',
			tone: 'good'
		});
		expect(show('unRealizedProfit', '-18.90000000').tone).toBe('bad');
	});

	it('reads a percentage written as a string, by its key', () => {
		expect(show('priceChangePercent', '-2.726')).toMatchObject({
			kind: 'percent',
			text: '-2.73%',
			tone: 'bad'
		});
		expect(show('priceChangePercent', '1.892')).toMatchObject({
			text: '+1.89%',
			tone: 'good'
		});
	});

	it('scans volumes and market caps, and says a leverage', () => {
		expect(show('volume', '41700.90202000').text).toBe('41.7K');
		expect(show('quoteVolume', '2700528512.60117200').text).toBe('2.7B');
		expect(show('market_cap', 1314717964301).text).toBe('1.31T');
		expect(show('fully_diluted_valuation', 1373693083020).text).toBe('1.37T');
		expect(show('leverage', '4').text).toBe('4×');
		expect(show('notional', '65.41400000').text).toBe('65.414');
	});

	it('a token amount is scaled by its own decimals', () => {
		expect(
			show('balance', { amount: '906569258119962241', decimals: 18 })
		).toMatchObject({
			kind: 'number',
			text: '0.906569258119962241'
		});
		expect(
			show('balance', {
				amount: '5000000000',
				decimals: 6,
				symbol: 'USDC'
			}).text
		).toBe('5,000 USDC');
		expect(show('dust', { amount: '1', decimals: 18 }).text).toBe(
			'0.000000000000000001'
		);
		expect(show('delta', { amount: '-1500000', decimals: 6 }).text).toBe(
			'-1.5'
		);
		expect(
			show('amount', {
				amount: '9065641612739170',
				decimals: 6,
				uiAmountString: '9065641612.73917'
			}).text
		).toBe('9065641612.73917');
		// Collecting the pieces doesn't make a token amount.
		expect(show('x', { amount: 5 }).kind).toBe('text');
		expect(show('x', { decimals: 6 }).kind).toBe('text');
	});

	it('a total and a tick keep the column’s digits', () => {
		const price = { value: 65414.12, parent: {} };
		expect(
			formatDerived('lastPrice', 130828.24, price, undefined, EN_UTC).text
		).toBe('130,828.24');
		expect(
			formatDerived('count', 300, { value: 1, parent: {} }, undefined, EN_UTC)
				.text
		).toBe('300');
		expect(
			formatDerived(
				'price',
				1000,
				{ value: 1.5, parent: {} },
				undefined,
				EN_UTC,
				{
					decimals: 2
				}
			).text
		).toBe('1,000.00');
	});

	it('shows a negative zero as zero', () => {
		expect(show('x', -0).text).toBe('0');
	});
});

describe('decimals as written', () => {
	const show = (
		key: string,
		value: unknown,
		fieldOptions?: FieldOptions,
		parent?: unknown
	) => formatValue(key, value, parent, EN_UTC, fieldOptions).text;
	const two = { sourceDecimals: 2 };

	it('a number keeps the decimals it was written with', () => {
		expect(show('Value (CZK)', 1004.4, two)).toBe('1,004.40');
		expect(show('Quantity', 148, two)).toBe('148.00');
		expect(show('weightKg', 12.5, two)).toBe('12.50 kg');
		// Without it, as precise as the number.
		expect(show('Value (CZK)', 1004.4)).toBe('1,004.4');
	});

	it('a decimals option wins, a count’s too', () => {
		expect(show('value', 1004.4, { ...two, decimals: 0 })).toBe('1,004');
		expect(show('quantity', 12.5, { decimals: 2 })).toBe('12.50');
		expect(show('quantity', 12.5)).toBe('12.5');
	});

	it('money and prices keep at least their own digits', () => {
		// A price floors at 2.
		expect(show('price', 12.5, { sourceDecimals: 1 })).toBe('12.50');
		expect(show('price', 0.1234, { sourceDecimals: 4 })).toBe('0.1234');
		// A currency's minor units, or more where it is written with more.
		expect(show('amount', 12.5, { sourceDecimals: 1, currency: 'USD' })).toBe(
			'$12.50'
		);
		expect(show('amount', 100, { ...two, currency: 'JPY' })).toBe('¥100.00');
		expect(show('amount', 1.5, { sourceDecimals: 3, currency: 'EUR' })).toBe(
			'€1.500'
		);
		// An amount in no currency is as written.
		expect(show('total', 7, two)).toBe('7.00');
	});

	it('not a percentage’s, nor a stated scale’s, nor under a multiplier', () => {
		expect(show('discountPct', 12.5, two)).toBe('12.5%');
		expect(
			show('conversion', 0.125, {
				sourceDecimals: 3,
				format: 'percent',
				sourceUnit: 'fraction'
			})
		).toBe('12.5%');
		expect(show('cost_micros', 1_500_000, two)).toBe(
			show('cost_micros', 1_500_000)
		);
		expect(show('revenue', 12.5, { ...two, multiplier: 1000 })).toBe(
			show('revenue', 12.5, { multiplier: 1000 })
		);
	});

	it('a total and a tick keep them too', () => {
		const sample = { value: 1004.4, parent: {} };
		expect(
			formatDerived('Value (CZK)', 1152.4, sample, undefined, EN_UTC, two).text
		).toBe('1,152.40');
		expect(
			formatDerived('Value (CZK)', 576.2, sample, undefined, EN_UTC, two).text
		).toBe('576.20');
	});
});

describe('a list’s shape', () => {
	it('is worked out once: every view asking of the same list gets the same answer', () => {
		const rows = [{ city: 'Brno' }, { city: 'Wien' }];
		const first = detectShape(rows);
		expect(detectShape(rows)).toBe(first);
		// Another list of the same rows is another document: its shape is its own, alike.
		const copy = [...rows];
		expect(detectShape(copy)).not.toBe(first);
		expect(detectShape(copy)).toEqual(first);
	});
});
