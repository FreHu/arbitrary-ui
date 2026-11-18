import { describe, expect, it } from 'vitest';
import { t } from '../i18n/language.svelte';
import {
	EACH,
	hintsSchema,
	headingLevel,
	fieldNamesOf,
	labelsFor,
	sharedLabels,
	parseAllLanguages,
	parseHints,
	parseLabels,
	parsePattern,
	pathPattern,
	pageSizeOf,
	resolveHint,
	sameHints,
	withLabels
} from './hints';
import { KEY_COLUMN, shapeFor, VALUE_COLUMN } from './shape';
import { EN_UTC } from './testing';
import { formatValue } from './values';

describe('sameHints', () => {
	it('reads the texts: nothing and an empty object, keys in another order, spacing', () => {
		expect(sameHints('', '{\n}\n')).toBe(true);
		expect(
			sameHints(
				'{ "$.orders": { "pageSize": 50, "sort": "amount" } }',
				'{"$.orders":{"sort":"amount","pageSize":50}}'
			)
		).toBe(true);
		expect(sameHints('', '{ "$.orders": { "pageSize": 50 } }')).toBe(false);
	});

	it('takes text that doesn’t read as the same only as itself', () => {
		expect(sameHints('{', '{')).toBe(true);
		expect(sameHints('{', '')).toBe(false);
	});
});

describe('parsePattern', () => {
	it('bare names match anywhere', () => {
		expect(parsePattern('amount')).toBeUndefined();
	});
	it('paths in every notation', () => {
		expect(parsePattern('$.orders[].amount')).toEqual([
			'orders',
			'*',
			'amount'
		]);
		expect(parsePattern('orders.*.amount')).toEqual(['orders', '*', 'amount']);
		expect(parsePattern('orders[2].id')).toEqual(['orders', '2', 'id']);
		expect(parsePattern('$.status')).toEqual(['status']);
		expect(parsePattern('$')).toEqual([]);
	});
	it('a key with dots or brackets is quoted, as JSONPath writes it', () => {
		expect(parsePattern("$.diff['count.added']")).toEqual([
			'diff',
			'count.added'
		]);
		expect(parsePattern('$.labels["app.kubernetes.io/name"]')).toEqual([
			'labels',
			'app.kubernetes.io/name'
		]);
		expect(parsePattern(`$["it's"]['say "hi"']`)).toEqual(["it's", 'say "hi"']);
	});
	it('pathPattern writes a path that parses back to itself', () => {
		const paths = [
			['orders', 0, 'amount'],
			['diff', 'count.added'],
			['a[1]', '*', 'say "hi"', '0', '$x']
		];
		for (const path of paths) {
			const pattern = pathPattern(path);
			expect(parsePattern(pattern)).toEqual(path.map(String));
			expect(resolveHint({ [pattern]: { label: 'L' } }, path)).toEqual({
				label: 'L'
			});
		}
		expect(pathPattern(['diff', 'count.added'])).toBe('$.diff["count.added"]');
	});
});

describe('resolveHint', () => {
	const hints = {
		amount: { format: 'money' as const, decimals: 2 },
		'orders[].amount': { currency: 'EUR' },
		'orders[0].amount': { label: 'First' },
		'$.amount': { hidden: true }
	};
	it('name rule applies at any depth', () => {
		expect(resolveHint(hints, ['x', 'y', 'amount'])).toEqual({
			format: 'money',
			decimals: 2
		});
	});
	it('path rules merge over name rules, most specific last', () => {
		expect(resolveHint(hints, ['orders', 3, 'amount'])).toEqual({
			format: 'money',
			decimals: 2,
			currency: 'EUR'
		});
		expect(resolveHint(hints, ['orders', 0, 'amount'])?.label).toBe('First');
	});
	it('root-anchored path does not leak into nested fields', () => {
		expect(resolveHint(hints, ['amount'])?.hidden).toBe(true);
		expect(resolveHint(hints, ['orders', 1, 'amount'])?.hidden).toBeUndefined();
	});
	it('column lookups match wildcards only, never a specific index', () => {
		const h = resolveHint(hints, ['orders', EACH, 'amount']);
		expect(h?.currency).toBe('EUR');
		expect(h?.label).toBeUndefined();
	});
	it('no match', () => {
		expect(resolveHint(hints, ['other'])).toBeUndefined();
		expect(resolveHint(undefined, ['amount'])).toBeUndefined();
	});
});

describe('formatValue with hints', () => {
	it('format overrides the guess', () => {
		expect(
			formatValue('id', 1234567, undefined, EN_UTC, { format: 'number' }).text
		).toBe('1,234,567');
		expect(
			formatValue('x', 25, undefined, EN_UTC, { format: 'percent' }).text
		).toBe('25%');
		expect(
			formatValue('x', '42.5', undefined, EN_UTC, {
				format: 'money',
				currency: 'usd'
			}).text
		).toBe('$42.50');
		expect(
			formatValue('x', 1700000000, undefined, EN_UTC, { format: 'date' }).kind
		).toBe('date');
		expect(
			formatValue('status', 'paid', undefined, EN_UTC, { format: 'text' }).kind
		).toBe('text');
	});
	it('shows code as written: a shell command inline, a language it knows as a block', () => {
		const command = 'npm run build:css && remix build';
		expect(
			formatValue('build', command, undefined, EN_UTC, { format: 'code' })
		).toEqual({ kind: 'code', text: command });
		// Long enough to be laid out: shorter code reads fine inline.
		const sql =
			'SELECT id, name, email, created_at FROM users WHERE active = 1 AND deleted_at IS NULL ORDER BY name';
		const block = formatValue('q', sql, undefined, EN_UTC, { format: 'code' });
		expect(block.kind).toBe('code');
		expect(block.code?.lang).toBe('sql');
	});
	it('falls back to the guess when the value does not fit the format', () => {
		expect(
			formatValue('x', 'abc', undefined, EN_UTC, { format: 'money' }).kind
		).toBe('text');
		expect(
			formatValue('x', 'not a url', undefined, EN_UTC, { format: 'url' }).kind
		).toBe('text');
	});
	it('sourceZone takes a zone the browser knows', () => {
		const { hints, errors } = parseHints(
			'{"a": {"sourceZone": "Europe/Prague"}, "b": {"sourceZone": "Mars/Olympus"}}'
		);
		expect(hints.a?.sourceZone).toBe('Europe/Prague');
		expect(hints.b?.sourceZone).toBeUndefined();
		expect(errors).toHaveLength(1);
	});
	it('pageSize takes 1 to 1000, in the schema as in parseHints', () => {
		const { hints, errors } = parseHints(
			'{"a": {"pageSize": 1}, "b": {"pageSize": 1000}, "c": {"pageSize": 0}, "d": {"pageSize": 1001}}'
		);
		expect([hints.a?.pageSize, hints.b?.pageSize]).toEqual([1, 1000]);
		expect([hints.c?.pageSize, hints.d?.pageSize]).toEqual([
			undefined,
			undefined
		]);
		expect(errors).toHaveLength(2);
		const schema = (
			hintsSchema().additionalProperties.properties as Record<
				string,
				{ minimum?: number; maximum?: number }
			>
		).pageSize;
		expect([schema.minimum, schema.maximum]).toEqual([1, 1000]);
		// Hints a host hands over unparsed: held to the range.
		expect([0, 5000, 2.5].map((n) => pageSizeOf({ pageSize: n }))).toEqual([
			1, 1000, 2
		]);
	});
	it('takes every option the schema offers', () => {
		const unknown = (hint: string) =>
			t('hints.errorUnknownHint', { pattern: 'x', hint });
		const offered = Object.keys(hintsSchema().additionalProperties.properties);
		// A value no option takes: each may be refused as a bad value, never as unknown.
		const { errors } = parseHints(
			JSON.stringify({
				x: Object.fromEntries([...offered, 'bogus'].map((k) => [k, {}]))
			})
		);
		expect(errors).toContain(unknown('bogus'));
		for (const k of offered) expect(errors, k).not.toContain(unknown(k));
	});
	it('a range is two numbers, low to high', () => {
		const { hints, errors } = parseHints(
			'{"a": {"range": [1, 5]}, "b": {"range": [5, 1]}, "c": {"range": [1]}, "d": {"range": [0, "9"]}}'
		);
		expect(hints.a?.range).toEqual([1, 5]);
		expect([hints.b, hints.c, hints.d].map((h) => h?.range)).toEqual([
			undefined,
			undefined,
			undefined
		]);
		expect(errors).toHaveLength(3);
	});
	it('a link template names {value} in an http(s) URL', () => {
		const { hints, errors } = parseHints(
			JSON.stringify({
				a: { linkTemplate: 'https://example.com/{value}' },
				b: { linkTemplate: 'https://example.com/no-token' },
				c: { linkTemplate: 'javascript:alert({value})' },
				d: { linkTemplate: 'ftp://example.com/{value}' },
				e: { linkTemplate: 42 },
				f: { linkTemplate: '{value}://example.com' }
			})
		);
		expect(hints.a?.linkTemplate).toBe('https://example.com/{value}');
		expect(
			[hints.b, hints.c, hints.d, hints.e, hints.f].map((h) => h?.linkTemplate)
		).toEqual([undefined, undefined, undefined, undefined, undefined]);
		expect(errors).toHaveLength(5);
	});
	it('a sourceUnit is one the number formatter knows, bp included', () => {
		const { hints, errors } = parseHints(
			'{"a": {"sourceUnit": "bp"}, "b": {"sourceUnit": "Mbps"}, "c": {"sourceUnit": "bit"}}'
		);
		expect([hints.a?.sourceUnit, hints.b?.sourceUnit]).toEqual(['bp', 'Mbps']);
		expect(hints.c?.sourceUnit).toBeUndefined();
		expect(errors).toHaveLength(1);
	});
	it('a multiplier is a finite number that isn’t zero', () => {
		const { hints, errors } = parseHints(
			'{"a": {"multiplier": 10000}, "b": {"multiplier": 0}, "c": {"multiplier": "x"}, "d": {"multiplier": 0.01}}'
		);
		expect([hints.a?.multiplier, hints.d?.multiplier]).toEqual([10000, 0.01]);
		expect([hints.b, hints.c].map((h) => h?.multiplier)).toEqual([
			undefined,
			undefined
		]);
		expect(errors).toHaveLength(2);
	});
	it('decimals stop at the 100 a number format takes', () => {
		const { hints, errors } = parseHints(
			'{"a": {"decimals": 100}, "b": {"decimals": 101}}'
		);
		expect(hints.a?.decimals).toBe(100);
		expect(hints.b?.decimals).toBeUndefined();
		expect(errors).toHaveLength(1);
		// Hints a host hands over unparsed: held to the range, not thrown on.
		for (const hint of [
			{ decimals: 150 },
			{ decimals: 150, format: 'number' as const },
			{ decimals: 150, format: 'percent' as const },
			{ decimals: 150, format: 'money' as const },
			{ decimals: -3 }
		])
			expect(
				formatValue('price', 1.25, undefined, EN_UTC, hint).text,
				JSON.stringify(hint)
			).toMatch(/^\D*1/);
		expect(
			formatValue('weight', 1.5, undefined, EN_UTC, { decimals: 150 }).text
		).toBe(`1.5${'0'.repeat(99)}`);
	});
	it('decimals and currency apply to guessed numbers too', () => {
		expect(
			formatValue('lat', 1.23456, undefined, EN_UTC, { decimals: 2 }).text
		).toBe('1.23456');
		expect(
			formatValue('weight', 1.23456, undefined, EN_UTC, { decimals: 2 }).text
		).toBe('1.23');
		expect(
			formatValue('amount', 10, undefined, EN_UTC, {
				currency: 'EUR',
				decimals: 0
			}).text
		).toBe('€10');
		expect(
			formatValue('amount', 10, undefined, EN_UTC, { currency: 'NOPE!' }).text
		).toBe('10.00');
	});
	it('tones recolour chips', () => {
		expect(
			formatValue('status', 'on hold', undefined, EN_UTC, {
				tones: { 'on hold': 'bad' }
			}).tone
		).toBe('bad');
	});
});

describe('shapeFor', () => {
	it('forces views where the value allows it', () => {
		expect(shapeFor({ a: 1, b: 2 }, undefined, 'table')).toMatchObject({
			kind: 'table',
			columns: [KEY_COLUMN, VALUE_COLUMN]
		});
		expect(
			shapeFor([{ a: 1 }, { b: 2 }, { c: 3 }], undefined, 'table')
		).toMatchObject({
			kind: 'table',
			columns: ['a', 'b', 'c']
		});
		expect(shapeFor([{ a: 1 }, { a: 2 }], undefined, 'list').kind).toBe('list');
		expect(shapeFor({ a: 1 }, undefined, 'json').kind).toBe('json');
	});
	it('ignores views that do not fit', () => {
		expect(shapeFor({ a: 1 }, undefined, 'chips').kind).toBe('object');
		expect(shapeFor(5, undefined, 'table').kind).toBe('primitive');
		expect(shapeFor([], undefined, 'table').kind).toBe('empty');
	});
});

describe('parseHints', () => {
	it('keeps valid hints and reports bad ones', () => {
		const { hints, errors } = parseHints(
			'{"a": {"format": "money", "decimals": 1, "colour": "red"}, "b": {"view": "grid"}, "c": 5}'
		);
		expect(hints.a).toEqual({ format: 'money', decimals: 1 });
		expect(hints.b).toEqual({});
		expect(errors).toHaveLength(3);
	});
	it('tones and fixed rates are objects; lists of them are rejected', () => {
		const { hints, errors } = parseHints(
			'{"s": {"tones": ["good"]}, "a": {"convert": {"to": "EUR", "rates": [1, 2]}}}'
		);
		expect(hints.s).toEqual({});
		expect(hints.a?.convert).toBeUndefined();
		expect(errors).toHaveLength(2);
	});
	it('a heading names the whole document, so it goes on "$" only', () => {
		const { hints, errors } = parseHints(
			'{"$": {"heading": "Q3 returns", "title": "name"}, "title": {"label": "Name"}, "orders": {"heading": "Orders"}}'
		);
		// Beside the title option, and a field called "title", without touching either.
		expect(hints.$).toEqual({ heading: 'Q3 returns', title: 'name' });
		expect(hints.title).toEqual({ label: 'Name' });
		expect(hints.orders).toEqual({});
		expect(errors).toEqual([
			'"orders".heading: only on "$", the whole document'
		]);
	});
	it('select takes a JSONPath query on "$" only, and says where one that isn’t goes wrong', () => {
		const { hints, errors } = parseHints(
			'{"$": {"select": " $.data.products "}, "orders": {"select": "$.orders"}}'
		);
		expect(hints.$).toEqual({ select: '$.data.products' });
		expect(errors).toEqual([
			'"orders".select: only on "$", the whole document'
		]);
		expect(parseHints('{"$": {"select": "$.data["}}').errors).toEqual([
			'"$".select: not a JSONPath query: unexpected end of query (character 8)'
		]);
	});
	it('text styles as markdown names them, one or several, one heading level at most', () => {
		const { hints, errors } = parseHints(
			'{"a": {"text": "h2"}, "b": {"text": ["h3", "bold", "italic"]}, "c": {"text": ["h1", "h2"]}, "d": {"text": "strike"}, "e": {"text": []}}'
		);
		expect(hints.a?.text).toEqual(['h2']);
		expect(hints.b?.text).toEqual(['h3', 'bold', 'italic']);
		expect(headingLevel(hints.b)).toBe(3);
		expect(headingLevel({ text: ['bold'] })).toBe(undefined);
		expect([hints.c?.text, hints.d?.text, hints.e?.text]).toEqual([
			undefined,
			undefined,
			undefined
		]);
		expect(errors).toHaveLength(3);
	});
	it('reports syntax errors and empty text is fine', () => {
		expect(parseHints('{').errors).toHaveLength(1);
		expect(parseHints('  ')).toEqual({ hints: {}, errors: [] });
		expect(parseHints('[]').errors).toHaveLength(1);
	});
	it('chart hints', () => {
		const { hints, errors } = parseHints(
			'{"$": {"groupBy": "region", "period": "week", "chart": "bars", "measure": "revenue", "split": "channel"}, "x": {"chart": "donut", "period": "fortnight"}}'
		);
		expect(hints.$).toEqual({
			groupBy: 'region',
			period: 'week',
			chart: 'bars',
			measure: 'revenue',
			split: 'channel'
		});
		expect(errors).toHaveLength(2);
		const props = Object.keys(
			(hintsSchema() as { additionalProperties: { properties: object } })
				.additionalProperties.properties
		);
		expect(props).toEqual(
			expect.arrayContaining(['groupBy', 'period', 'chart', 'measure', 'split'])
		);
	});
});

describe('add and width hints', () => {
	it('add names fields to pull up; width is whole pixels', () => {
		const { hints, errors } = parseHints(
			'{ "$": { "add": ["customer.name"] }, "status": { "width": 120 } }'
		);
		expect(errors).toEqual([]);
		expect(hints).toEqual({
			$: { add: ['customer.name'] },
			status: { width: 120 }
		});
		for (const bad of [
			'{ "a": { "width": 0 } }',
			'{ "a": { "width": 12.5 } }',
			'{ "a": { "add": "x" } }'
		])
			expect(parseHints(bad).errors, bad).toHaveLength(1);
	});
});

describe('sort and filter hints', () => {
	const one = (hint: string, value: unknown) =>
		parseHints(JSON.stringify({ x: { [hint]: value } }));

	it('a sort names a column, ascending unless "desc"', () => {
		expect(one('sort', 'amount').hints.x.sort).toEqual({
			by: 'amount',
			dir: 'asc'
		});
		expect(one('sort', { by: 'amount', dir: 'desc' }).hints.x.sort).toEqual({
			by: 'amount',
			dir: 'desc'
		});
		for (const bad of ['', { by: 'amount', dir: 'down' }, { dir: 'asc' }, 3])
			expect(one('sort', bad).errors, JSON.stringify(bad)).toHaveLength(1);
	});

	it('a filter is values to keep, "duplicates", or one kind of range or match', () => {
		for (const good of [
			['paid', 'shipped', null, 3, true],
			'duplicates',
			{ min: 100 },
			{
				min: 1,
				max: 9,
				except: [5]
			},
			{
				from: '2026-03-01',
				to: '2026-03-31',
				except: ['2026-03-15']
			},
			{ except: ['Vienna', null] },
			{ contains: ['X-'] },
			{ equals: ['ORD-1'] },
			'empty',
			'notEmpty',
			{ empty: ['null', 'emptyString'] }
		])
			expect(one('filter', good), JSON.stringify(good)).toEqual({
				hints: { x: { filter: good } },
				errors: []
			});
		for (const bad of [
			'paid',
			{},
			{ min: 'a' },
			{ min: 1, from: '2026-03-01' },
			{ from: '1 March' },
			{ min: 1, except: ['a'] },
			{ from: '2026-03-01', except: [3] },
			{ contains: ['a'], min: 1 },
			{ contains: [] },
			[{ nested: 1 }],
			{ between: [1, 2] },
			{ empty: [] },
			{ empty: ['blank'] },
			{ empty: true },
			{ empty: ['null'], min: 1 }
		])
			expect(one('filter', bad).errors, JSON.stringify(bad)).toHaveLength(1);
	});
});

describe('values and labels files', () => {
	it('a value reads as its name, the raw value on hover; tones still key on the raw value', () => {
		const { hints, errors } = parseHints(
			'{ "status": { "values": { "P": "Paid" }, "tones": { "P": "good" }, "format": "chip" } }'
		);
		expect(errors).toEqual([]);
		const f = formatValue('status', 'P', undefined, EN_UTC, hints.status);
		expect([f.text, f.title, f.tone]).toEqual(['Paid', 'P', 'good']);
		expect(
			formatValue('status', 'X', undefined, EN_UTC, hints.status).text
		).toBe('X');
	});
	it('a labels file names fields and values, over the hints', () => {
		const labels = parseLabels(`{
			"amount": "Částka",
			"status": { "label": "Stav", "values": { "paid": "Zaplaceno" } },
			"bad": { "format": "money" }
		}`);
		expect(labels.errors).toHaveLength(1);
		const merged = withLabels(
			{ status: { format: 'chip', values: { open: 'Open' } } },
			labels.hints
		);
		expect(merged).toEqual({
			amount: { label: 'Částka' },
			status: {
				format: 'chip',
				label: 'Stav',
				values: { open: 'Open', paid: 'Zaplaceno' }
			}
		});
	});
});

/**
 * Every property and definition in a JSON Schema without a description, by its path: the
 * descriptions are what an editor's tooltips and an agent writing hints read.
 */
function undescribed(schema: unknown, at = '#'): string[] {
	if (!schema || typeof schema !== 'object') return [];
	if (Array.isArray(schema))
		return schema.flatMap((s, i) => undescribed(s, `${at}/${i}`));
	const s = schema as Record<string, unknown>;
	const out: string[] = [];
	for (const named of [
		'properties',
		'patternProperties',
		'$defs',
		'definitions'
	])
		for (const [k, sub] of Object.entries(s[named] ?? {})) {
			const description = (sub as { description?: unknown }).description;
			if (typeof description !== 'string' || !description.trim())
				out.push(`${at}/${named}/${k}`);
			out.push(...undescribed(sub, `${at}/${named}/${k}`));
		}
	for (const nested of [
		'additionalProperties',
		'items',
		'prefixItems',
		'anyOf',
		'oneOf',
		'allOf',
		'not',
		'if',
		'then',
		'else'
	])
		out.push(...undescribed(s[nested], `${at}/${nested}`));
	return out;
}

describe('the hints schema', () => {
	it('describes every property, at any depth', () => {
		expect(undescribed(hintsSchema())).toEqual([]);
	});
	it('explains each value of every option with fixed values on its own, in markdown too', () => {
		const unexplained: string[] = [];
		const walk = (s: unknown, at: string) => {
			if (Array.isArray(s)) s.forEach((x, i) => walk(x, `${at}/${i}`));
			if (!s || typeof s !== 'object' || Array.isArray(s)) return;
			const o = s as Record<string, unknown>;
			if (Array.isArray(o.enum))
				o.enum.forEach((v, i) => {
					const plain = (o.enumDescriptions as string[] | undefined)?.[i];
					const md = (o.markdownEnumDescriptions as string[] | undefined)?.[i];
					if (!plain || !md) unexplained.push(`${at}: ${JSON.stringify(v)}`);
				});
			for (const [k, v] of Object.entries(o))
				if (k !== 'enum' && !k.endsWith('escriptions')) walk(v, `${at}/${k}`);
		};
		walk(hintsSchema(), '');
		expect(unexplained).toEqual([]);
	});
	it('writes quoted names and JSON in a description as code, in its markdown', () => {
		const { order, tones } = hintsSchema().additionalProperties
			.properties as Record<string, { markdownDescription?: string }>;
		expect(order.markdownDescription).toContain('unlike `"columns"`');
		expect(tones.markdownDescription).toContain('`{ "on hold": "warn" }`');
	});
	it('finds a property left undescribed, however deep', () => {
		expect(
			undescribed({
				$defs: {
					a: {
						description: 'A',
						anyOf: [{ properties: { b: { type: 'string' } } }]
					}
				},
				properties: { c: { type: 'object' } }
			})
		).toEqual(['#/properties/c', '#/$defs/a/anyOf/0/properties/b']);
	});
});

describe('labels in every language', () => {
	it('word each key by language, as one language’s file would', () => {
		const { byLanguage, errors } = parseAllLanguages(`{
			"amount": { "en": "Amount", "cs": "Částka" },
			"status": { "cs": { "label": "Stav", "values": { "paid": "zaplaceno" } } },
			"bad": { "label": "Status" },
			"worse": { "cs": { "format": "money" } }
		}`);
		expect(byLanguage).toEqual({
			en: { amount: { label: 'Amount' } },
			cs: {
				amount: { label: 'Částka' },
				status: { label: 'Stav', values: { paid: 'zaplaceno' } }
			}
		});
		expect(errors).toEqual([
			t('hints.errorLabelsByLanguage', { pattern: 'bad' }),
			t('hints.errorBadLabelIn', { pattern: 'worse', lang: 'cs' })
		]);
	});
	it('a folder’s are keyed by field name: a path among them is reported', () => {
		const { byLanguage, errors } = parseAllLanguages(
			'{ "amount": { "en": "Amount" }, "$.orders[].id": { "en": "Id" } }',
			'name'
		);
		expect(byLanguage).toEqual({ en: { amount: { label: 'Amount' } } });
		expect(errors).toEqual([
			t('hints.errorLabelsFieldName', { pattern: '$.orders[].id' })
		]);
	});
	it('the closest language wins, then the narrower file', () => {
		const files = {
			folders: [
				'{ "amount": { "cs": "Částka (složka)" }, "note": { "cs": "Poznámka" } }',
				'{ "amount": { "en": "Amount" }, "id": { "en": "Id", "cs": "Číslo (nahoře)" }, "city": { "cs": "Město" } }'
			],
			own: '{ "id": { "cs": "Číslo" }, "note": { "cs": "Pozn." } }',
			byLanguage: { cs: '{ "note": "Poznámka k objednávce" }' }
		};
		expect(labelsFor(files, 'cs-CZ')).toEqual({
			amount: { label: 'Částka (složka)' },
			id: { label: 'Číslo' },
			note: { label: 'Poznámka k objednávce' },
			city: { label: 'Město' }
		});
		// A field the reader's language leaves out reads in English.
		expect(labelsFor({ folders: files.folders }, 'de').amount).toEqual({
			label: 'Amount'
		});
		expect(labelsFor({}, 'cs')).toEqual({});
	});
});

describe('sharedLabels', () => {
	const every = JSON.stringify({
		amount: { cs: 'Částka', en: 'Amount' },
		status: {
			cs: { label: 'Stav', values: { paid: 'zaplaceno' } }
		},
		sku: { cs: 'Kód' }
	});
	const tables = JSON.stringify({ amount: { cs: 'Celkem' } });
	const folders = [
		{ name: '01-tables/labels.json', text: tables },
		{ name: 'labels.json', text: every }
	];

	it('lists only the fields the document has, from the nearest file that words them', () => {
		expect(
			sharedLabels(folders, 'cs', ['amount', 'status', 'city'], {})
		).toEqual([
			{
				field: 'amount',
				label: 'Celkem',
				from: '01-tables/labels.json'
			},
			{
				field: 'status',
				label: 'Stav',
				from: 'labels.json'
			}
		]);
	});

	it('leaves out what the data’s own labels word, and falls back to English', () => {
		expect(
			sharedLabels(folders, 'de', ['amount', 'status'], {
				status: { label: 'Status' }
			})
		).toEqual([
			{
				field: 'amount',
				label: 'Amount',
				from: 'labels.json'
			}
		]);
	});
});

describe('fieldNamesOf', () => {
	it('names every field, nested ones too, a long list by its first rows', () => {
		const rows = Array.from({ length: 1000 }, (_, i) =>
			i < 999 ? { id: i, customer: { name: 'A' } } : { id: i, late: true }
		);
		expect([...fieldNamesOf({ orders: rows })]).toEqual([
			'orders',
			'id',
			'customer',
			'name'
		]);
	});
});
