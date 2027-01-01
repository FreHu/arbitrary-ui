import { describe, expect, it } from 'vitest';
import { t } from '../i18n/language.svelte';
import { runQuery } from './jsonpath';
import { schemaInAui } from '../input/schema-in-aui';
import { FILE_SETTING_NAMES } from './file-settings';
import { REST } from './shape';
import {
	EACH,
	OPTIONS,
	patternPath,
	headingLevel,
	fieldNamesOf,
	measureParts,
	parseAui,
	writtenMeasure,
	parsePattern,
	pathPattern,
	pageSizeOf,
	optionsAt,
	resolveOptions,
	sameAui,
	readAui,
	auiFor,
	intoComparison,
	mergeAui,
	inLanguage,
	writeAui,
	rangeFromText,
	unitsLike,
	versionColumns,
	cellReading,
	listColumns
} from './aui';
import { KEY_COLUMN, shapeFor, VALUE_COLUMN } from './shape';
import { EN_UTC } from './infer-testing';
import { formatValue } from './values';

describe('pathPattern', () => {
	it.each([
		'name',
		'dist-tags',
		'$ref',
		'@type',
		'dc:title',
		'x/y',
		'1st',
		'2026',
		'a.b',
		'unit price',
		'*',
		'#top',
		"it's",
		'say "hi"',
		'back\\slash',
		'line\nbreak',
		'cena_Kč',
		'名前',
		'😀',
		''
	])(
		'writes a path through the key %j that a query finds, and reads back',
		(key) => {
			const value = { list: [{ [key]: { x: 1 } }] };
			const path = ['list', 0, key, 'x'];
			const pattern = pathPattern(path);
			expect(runQuery(value, pattern)).toEqual({
				matches: [{ path, value: 1 }]
			});
			expect(patternPath(pattern)).toEqual(path);
			expect(parsePattern(pattern)).toEqual(['list', '0', key, 'x']);
		}
	);

	it('leaves a key bare where a query takes it so', () => {
		expect(pathPattern(['orders', 'cena_Kč', 'dist-tags'])).toBe(
			'$.orders.cena_Kč["dist-tags"]'
		);
	});
});

describe('versionColumns', () => {
	it('names the columns formatted as versions: by name, or a path by its last field, once each', () => {
		expect(
			versionColumns({
				release: { format: 'version' },
				'$[].sdk': { format: 'version' },
				'$.builds[].sdk': { format: 'version' },
				amount: { format: 'money' },
				$: { format: 'version' },
				title: { hidden: true }
			})
		).toEqual(['release', 'sdk']);
	});
});

describe('listColumns', () => {
	it('gives each column its separator: by name, or a path by its last field; an empty one none', () => {
		expect(
			listColumns({
				tags: { separator: ';' },
				'$.orders[].sizes': { separator: '|' },
				note: { separator: '' },
				amount: { format: 'money' }
			})
		).toEqual({ sizes: '|', tags: ';' });
	});
});

describe('cellReading', () => {
	it('keys the same reading alike, whatever order the options come in', () => {
		const a = cellReading({
			tags: { separator: ';' },
			sdk: { format: 'version' }
		});
		const b = cellReading({
			sdk: { format: 'version', label: 'SDK' },
			tags: { separator: ';' }
		});
		expect(a.key).toBe(b.key);
		expect(cellReading({ tags: { separator: '|' } }).key).not.toBe(a.key);
	});
});

describe('sameAui', () => {
	it('reads the texts: nothing and an empty object, keys in another order, spacing', () => {
		expect(sameAui('', '{\n}\n')).toBe(true);
		expect(
			sameAui(
				'{ "$.orders": { "pageSize": 50, "sort": [{ "by": "amount" }] } }',
				'{"$.orders":{"sort":[{"by":"amount"}],"pageSize":50}}'
			)
		).toBe(true);
		expect(sameAui('', '{ "$.orders": { "pageSize": 50 } }')).toBe(false);
	});

	it('takes text that doesn’t read as the same only as itself', () => {
		expect(sameAui('{', '{')).toBe(true);
		expect(sameAui('{', '')).toBe(false);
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
	it('a double-quoted key JSON refuses makes no path, and the other options still apply', () => {
		expect(parsePattern('$["a\\q"].b')).toBeUndefined();
		expect(parsePattern('$["a\tb"]')).toBeUndefined();
		expect(patternPath('$["a\\q"]')).toBeUndefined();
		const options = { '$["a\\q"]': { label: 'Q' }, total: { label: 'T' } };
		expect(resolveOptions(options, ['total'])).toEqual({ label: 'T' });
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
			// Numbers stay numbers, a key of digits a key.
			expect(patternPath(pattern)).toEqual(path);
			expect(resolveOptions({ [pattern]: { label: 'L' } }, path)).toEqual({
				label: 'L'
			});
		}
		expect(pathPattern(['diff', 'count.added'])).toBe('$.diff["count.added"]');
		expect(patternPath('$.orders[]')).toBeUndefined();
		expect(patternPath('amount')).toBeUndefined();
	});
});

describe('optionsAt', () => {
	const layers = {
		auiOptions: { $: { title: 'ref' }, qty: { label: 'Pieces' } },
		schemaOptions: { $: { title: 'name', view: 'table' as const } }
	};

	it('answers for the root as for any place, the file’s over the schema’s', () => {
		expect(optionsAt(layers, [])).toEqual({ title: 'ref', view: 'table' });
		expect(optionsAt(layers, ['orders', 0, 'qty'])?.label).toBe('Pieces');
		expect(optionsAt(layers, ['orders'])).toBeUndefined();
	});
});

describe('resolveOptions', () => {
	const auiOptions = {
		amount: { format: 'money' as const, decimals: 2 },
		'orders[].amount': { currency: 'EUR' },
		'orders[0].amount': { label: 'First' },
		'$.amount': { hidden: true }
	};
	it('name rule applies at any depth', () => {
		expect(resolveOptions(auiOptions, ['x', 'y', 'amount'])).toEqual({
			format: 'money',
			decimals: 2
		});
	});
	it('path rules merge over name rules, most specific last', () => {
		expect(resolveOptions(auiOptions, ['orders', 3, 'amount'])).toEqual({
			format: 'money',
			decimals: 2,
			currency: 'EUR'
		});
		expect(resolveOptions(auiOptions, ['orders', 0, 'amount'])?.label).toBe(
			'First'
		);
	});
	it('root-anchored path does not leak into nested fields', () => {
		expect(resolveOptions(auiOptions, ['amount'])?.hidden).toBe(true);
		expect(
			resolveOptions(auiOptions, ['orders', 1, 'amount'])?.hidden
		).toBeUndefined();
	});
	it('column lookups match wildcards only, never a specific index', () => {
		const h = resolveOptions(auiOptions, ['orders', EACH, 'amount']);
		expect(h?.currency).toBe('EUR');
		expect(h?.label).toBeUndefined();
	});
	it('no match', () => {
		expect(resolveOptions(auiOptions, ['other'])).toBeUndefined();
		expect(resolveOptions(undefined, ['amount'])).toBeUndefined();
	});
});

describe('formatValue with options', () => {
	it('a wording two values share shows each with its value; one of its own shows alone, the value on hover', () => {
		const status = { values: { P: 'Paid', PD: 'Paid', O: 'Open' } };
		const shown = (v: string) =>
			formatValue('status', v, undefined, EN_UTC, status);
		expect(shown('P').text).toBe('Paid · P');
		expect(shown('PD').text).toBe('Paid · PD');
		expect(shown('P').title).toBeUndefined();
		expect(shown('O').text).toBe('Open');
		expect(shown('O').title).toBe('O');
		// A host's own ids, which no reader knows, stay out of it.
		const alone = formatValue(
			'status',
			'PD',
			undefined,
			{ ...EN_UTC, namesAlone: true },
			status
		);
		expect(alone.text).toBe('Paid');
		expect(alone.title).toBe('PD');
	});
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
			formatValue('x', 'not a url', undefined, EN_UTC, { format: 'link' }).kind
		).toBe('text');
	});
	it('pageSizeOf holds options a host hands over unparsed to the range', () => {
		expect([0, 5000, 2.5].map((n) => pageSizeOf({ pageSize: n }))).toEqual([
			1, 100, 2
		]);
	});
	it('decimals stop at the 100 a number format takes', () => {
		const { auiOptions, errors } = parseAui(
			'{"a": {"decimals": 100}, "b": {"decimals": 101}}'
		);
		expect(auiOptions.a?.decimals).toBe(100);
		expect(auiOptions.b?.decimals).toBeUndefined();
		expect(errors).toHaveLength(1);
		// Options a host hands over unparsed: held to the range, not thrown on.
		for (const fieldOptions of [
			{ decimals: 150 },
			{ decimals: 150, format: 'number' as const },
			{ decimals: 150, format: 'percent' as const },
			{ decimals: 150, format: 'money' as const },
			{ decimals: -3 }
		])
			expect(
				formatValue('price', 1.25, undefined, EN_UTC, fieldOptions).text,
				JSON.stringify(fieldOptions)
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
	it('tones recolor chips', () => {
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

describe('parseAui', () => {
	it('keeps valid options and reports bad ones', () => {
		const { auiOptions, errors } = parseAui(
			'{"a": {"format": "money", "decimals": 1, "color": "red"}, "b": {"view": "grid"}, "c": 5}'
		);
		expect(auiOptions.a).toEqual({ format: 'money', decimals: 1 });
		expect(auiOptions.b).toEqual({});
		expect(errors).toHaveLength(3);
	});
	it('tones and fixed rates are objects; lists of them are rejected', () => {
		const { auiOptions, errors } = parseAui(
			'{"s": {"tones": ["good"]}, "a": {"convert": {"to": "EUR", "rates": [1, 2]}}}'
		);
		expect(auiOptions.s).toEqual({});
		expect(auiOptions.a?.convert).toBeUndefined();
		expect(errors).toHaveLength(2);
	});
	it('a heading names the whole document, so it goes on "$" only', () => {
		const { auiOptions, errors } = parseAui(
			'{"$": {"heading": "Q3 returns", "title": "name"}, "title": {"label": "Name"}, "orders": {"heading": "Orders"}}'
		);
		// Beside the title option, and a field called "title", without touching either.
		expect(auiOptions.$).toEqual({ heading: 'Q3 returns', title: 'name' });
		expect(auiOptions.title).toEqual({ label: 'Name' });
		expect(auiOptions.orders).toEqual({});
		expect(errors).toEqual([
			t('aui.errorRootOnly', { pattern: 'orders', option: 'heading' })
		]);
	});
	it('select takes a JSONPath query on "$" only, and says where one that isn’t goes wrong', () => {
		const { auiOptions, errors } = parseAui(
			'{"$": {"select": " $.data.products "}, "orders": {"select": "$.orders"}}'
		);
		expect(auiOptions.$).toEqual({ select: '$.data.products' });
		expect(errors).toEqual([
			t('aui.errorRootOnly', { pattern: 'orders', option: 'select' })
		]);
		expect(parseAui('{"$": {"select": "$.data["}}').errors).toEqual([
			t('aui.errorSelect', { message: 'unexpected end of query', at: 8 })
		]);
	});
	it('a link formula with a mistake is refused, saying what is wrong and where', () => {
		const { auiOptions, errors } = parseAui(
			String.raw`{"file": {"link": "'/src/' + file + '#L' + line"}, "id": {"link": "'https://x/' + nope(id)"}, "sku": {"link": "'https://x/' +"}}`
		);
		expect(auiOptions.file).toEqual({ link: "'/src/' + file + '#L' + line" });
		expect(auiOptions.id).toEqual({});
		expect(errors).toHaveLength(2);
		expect(errors[0]).toContain('"id".link');
		expect(errors[0]).toContain('nope');
		expect(errors[0]).toContain('(character 16)');
		expect(errors[1]).toContain('"sku".link');
	});
	it('text styles as markdown names them, one or several, one heading level at most', () => {
		const { auiOptions, errors } = parseAui(
			'{"a": {"text": "h2"}, "b": {"text": ["h3", "bold", "italic"]}, "c": {"text": ["h1", "h2"]}, "d": {"text": "strike"}, "e": {"text": []}}'
		);
		expect(auiOptions.a?.text).toEqual(['h2']);
		expect(auiOptions.b?.text).toEqual(['h3', 'bold', 'italic']);
		expect(headingLevel(auiOptions.b)).toBe(3);
		expect(headingLevel({ text: ['bold'] })).toBe(undefined);
		expect([
			auiOptions.c?.text,
			auiOptions.d?.text,
			auiOptions.e?.text
		]).toEqual([undefined, undefined, undefined]);
		expect(errors).toHaveLength(3);
	});
	it('reports syntax errors and empty text is fine', () => {
		expect(parseAui('{').errors).toHaveLength(1);
		expect(parseAui('  ')).toEqual({ auiOptions: {}, errors: [] });
		expect(parseAui('[]').errors).toHaveLength(1);
	});
	it('chart options', () => {
		const { auiOptions, errors } = parseAui(
			'{"$": {"groupBy": "region", "period": "week", "chart": "bar", "measure": "revenue", "split": "channel"}, "x": {"chart": "donut", "period": "fortnight"}}'
		);
		expect(auiOptions.$).toEqual({
			groupBy: 'region',
			period: 'week',
			chart: 'bar',
			measure: 'revenue',
			split: 'channel'
		});
		expect(errors).toHaveLength(2);
	});
});

describe('columns and width options', () => {
	it('columns names columns, worked-out ones and "..." for the rest; width is whole pixels', () => {
		const { auiOptions, errors } = parseAui(
			'{ "$": { "columns": ["id", "...", "customer.name"] }, "status": { "width": 120 } }'
		);
		expect(errors).toEqual([]);
		expect(auiOptions).toEqual({
			$: { columns: ['id', REST, 'customer.name'] },
			status: { width: 120 }
		});
		// "…" is "..." as an editor that turns three dots into one character writes it.
		expect(
			parseAui('{ "$": { "columns": ["city", "…"] } }').auiOptions
		).toEqual({ $: { columns: ['city', REST] } });
		for (const bad of [
			'{ "a": { "width": 0 } }',
			'{ "a": { "width": 12.5 } }',
			'{ "a": { "columns": "x" } }'
		])
			expect(parseAui(bad).errors, bad).toHaveLength(1);
	});

	it('says what "columns" now does for "order" and "add", which it replaced', () => {
		const { auiOptions, errors } = parseAui(
			'{ "$": { "order": ["id"], "add": ["customer.name"] } }'
		);
		expect(errors).toEqual([
			t('aui.errorOrderGone', { pattern: '$' }),
			t('aui.errorAddGone', { pattern: '$' })
		]);
		expect(auiOptions).toEqual({ $: {} });
	});
});

describe('sort and filter options', () => {
	const one = (fieldOptions: string, value: unknown) =>
		parseAui(JSON.stringify({ x: { [fieldOptions]: value } }));

	it('a sort lists columns in turn, each ascending unless "desc", written one way only', () => {
		expect(
			one('sort', [{ by: 'city' }, { by: 'amount', dir: 'desc' }]).auiOptions.x
				.sort
		).toEqual([
			{ by: 'city', dir: 'asc' },
			{ by: 'amount', dir: 'desc' }
		]);
		for (const bad of [
			'amount',
			['amount'],
			[],
			{ by: 'amount', dir: 'desc' },
			[{ by: 'amount', dir: 'down' }],
			[{ dir: 'asc' }],
			[{ by: 'city' }, 3],
			3
		])
			expect(one('sort', bad).errors, JSON.stringify(bad)).toHaveLength(1);
	});

	it('a measure names a column, or a column and the currency whose amounts alone it takes', () => {
		expect(one('measure', 'amount').auiOptions.x.measure).toBe('amount');
		const inEur = one('measure', { column: 'amount', currency: 'EUR' })
			.auiOptions.x.measure!;
		expect(measureParts(inEur)).toEqual({ column: 'amount', currency: 'EUR' });
		expect(writtenMeasure(inEur)).toEqual({
			column: 'amount',
			currency: 'EUR'
		});
		expect(writtenMeasure('amount')).toBe('amount');
		const inKg = one('measure', { column: 'weight', unit: 'kg' }).auiOptions.x
			.measure!;
		expect(measureParts(inKg)).toEqual({ column: 'weight', unit: 'kg' });
		expect(writtenMeasure(inKg)).toEqual({ column: 'weight', unit: 'kg' });
		for (const bad of [
			{ column: 'amount' },
			{ column: 'amount', currency: 'EUR', unit: 'kg' },
			{ column: '', currency: 'EUR' },
			{ column: 'amount', currency: 'EUR', dir: 'asc' },
			3
		])
			expect(one('measure', bad).errors, JSON.stringify(bad)).toHaveLength(1);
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
				auiOptions: { x: { filter: good } },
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

describe('labels and values in an aui file', () => {
	it('a value reads as its name, the raw value on hover; tones still key on the raw value', () => {
		const { auiOptions, errors } = parseAui(
			'{ "status": { "values": { "P": "Paid" }, "tones": { "P": "good" }, "format": "chip" } }'
		);
		expect(errors).toEqual([]);
		const f = formatValue('status', 'P', undefined, EN_UTC, auiOptions.status);
		expect([f.text, f.title, f.tone]).toEqual(['Paid', 'P', 'good']);
		expect(
			formatValue('status', 'X', undefined, EN_UTC, auiOptions.status).text
		).toBe('X');
	});
	it('a named chip takes good, bad or warn from its name, its hue from its value as written', () => {
		const level = {
			format: 'chip' as const,
			values: { 30: 'info', 50: 'error', paid: 'Zaplaceno' }
		};
		const tone = (v: unknown) =>
			formatValue('level', v, undefined, EN_UTC, level).tone;
		expect(tone(50)).toBe('bad');
		expect(tone('paid')).toBe('good');
		// `info` says no good, bad or warn: the hue is the written value's, the same in every language.
		expect(tone(30)).toBe(
			formatValue('level', 30, undefined, EN_UTC, { format: 'chip' }).tone
		);
	});
	it('a label is a text for every language, or one per culture; values likewise', () => {
		const text = `{
			"amount": { "currency": "EUR", "label": { "en": "Amount", "cs": "Částka" } },
			"status": {
				"format": "chip",
				"label": { "en": "Status", "cs": "Stav" },
				"values": { "paid": { "en": "Paid", "cs": "zaplaceno" }, "open": "Open" }
			},
			"orderNumber": { "label": "Order no." }
		}`;
		expect(parseAui(text, 'cs').auiOptions).toEqual({
			amount: { currency: 'EUR', label: 'Částka' },
			status: {
				format: 'chip',
				label: 'Stav',
				values: { paid: 'zaplaceno', open: 'Open' }
			},
			orderNumber: { label: 'Order no.' }
		});
		expect(parseAui(text, 'en').auiOptions.status).toEqual({
			format: 'chip',
			label: 'Status',
			values: { paid: 'Paid', open: 'Open' }
		});
		expect(parseAui(text).errors).toEqual([]);
	});
	it('a wording that isn’t text by language is reported, the rest applies', () => {
		const { auiOptions, errors } = parseAui(
			`{
				"a": { "label": { "english": "A" }, "format": "chip" },
				"b": { "label": { "en": 1 } },
				"c": { "values": { "x": { "en": "X" }, "y": ["Y"] } }
			}`,
			'en'
		);
		expect(auiOptions).toEqual({ a: { format: 'chip' }, b: {}, c: {} });
		expect(errors).toHaveLength(3);
	});
	it('picks the region, then the language, then English; with none of them, no label', () => {
		const text = JSON.stringify({
			a: { label: { 'cs-CZ': 'A (CZ)', cs: 'A (cs)', en: 'A' } },
			b: { label: { cs: 'B (cs)', en: 'B' } },
			c: { label: { en: 'C' } },
			d: { label: { de: 'D' }, values: { x: { de: 'X' } } }
		});
		const labels = (language: string) =>
			Object.fromEntries(
				Object.entries(parseAui(text, language).auiOptions).map(([k, o]) => [
					k,
					o.label
				])
			);
		expect(labels('cs-CZ')).toEqual({
			a: 'A (CZ)',
			b: 'B (cs)',
			c: 'C',
			d: undefined
		});
		expect(labels('cs')).toEqual({
			a: 'A (cs)',
			b: 'B (cs)',
			c: 'C',
			d: undefined
		});
		expect(labels('sk')).toEqual({ a: 'A', b: 'B', c: 'C', d: undefined });
		expect(parseAui(text, 'sk').auiOptions.d).toEqual({});
		// Cultures match whatever their case.
		expect(
			parseAui('{ "a": { "label": { "PT-br": "Valor" } } }', 'pt-BR')
		).toMatchObject({ auiOptions: { a: { label: 'Valor' } } });
	});
});

describe('readAui: files entries', () => {
	const statement = {
		$: { match: 'statement-*.csv', sort: [{ by: 'date' }] },
		category: { label: 'Category' }
	};

	it('reads "files" as entries, each an aui file of its own, without the settings that say what for', () => {
		const read = readAui(
			JSON.stringify({
				amount: { format: 'money' },
				$: {
					heading: 'All',
					files: [
						statement,
						{ $: { match: ['a.json', 'b.json'] }, 'x[].y': { hidden: true } }
					]
				}
			})
		);
		expect(read.errors).toEqual([]);
		expect(read.file).toEqual({
			amount: { format: 'money' },
			$: { heading: 'All' }
		});
		expect(read.entries).toEqual([
			{
				at: 0,
				match: ['statement-*.csv'],
				file: {
					$: { sort: [{ by: 'date', dir: 'asc' }] },
					category: { label: 'Category' }
				}
			},
			{
				at: 1,
				match: ['a.json', 'b.json'],
				file: { 'x[].y': { hidden: true } }
			}
		]);
	});

	it('lists each "$" that names a schema, and says of one that is no text', () => {
		const files = (schema: unknown) =>
			readAui(
				JSON.stringify({
					$: { schema, files: [{ $: { match: 'b.csv', schema } }] }
				})
			);
		expect(files('a.json')).toEqual({
			file: {},
			entries: [{ at: 0, match: ['b.csv'], file: {} }],
			schemas: ['$', 'files[0] $'],
			errors: []
		});
		expect(files(3).errors).toEqual(
			['$', 'files[0] $'].map((pattern) =>
				t('aui.errorUnsupportedValue', {
					pattern,
					option: 'schema',
					value: '3'
				})
			)
		);
	});

	it('leaves out an entry without a usable match, and a "files" list nested in one', () => {
		const read = readAui(
			JSON.stringify({
				$: {
					files: [
						{ amount: { hidden: true } },
						{ $: { match: 'x/*.csv' } },
						{ $: { match: [] } },
						{ ...statement, $: { ...statement.$, files: [] } },
						'nope'
					]
				}
			})
		);
		expect(read.entries?.map((e) => e.match)).toEqual([['statement-*.csv']]);
		expect(read.errors).toEqual([
			t('aui.errorEntryMatch', { entry: 'files[0] $' }),
			t('aui.errorEntryMatch', { entry: 'files[1] $' }),
			t('aui.errorEntryMatch', { entry: 'files[2] $' }),
			t('aui.errorEntryNested', { entry: 'files[3]' }),
			t('aui.errorEntryNotObject', { pattern: 'files[4]' })
		]);
	});

	it('names an entry’s mistakes by the entry', () => {
		const read = readAui(
			'{ "$": { "files": [{ "$": { "match": "a.json" }, "amount": { "nope": 1 } }] } }'
		);
		expect(read.errors).toEqual([
			t('aui.errorUnknownOption', {
				pattern: 'files[0] amount',
				option: 'nope'
			})
		]);
	});
});

describe('a key outside "$"', () => {
	// Every setting there is, so one added later is held to it too.
	const names = [...Object.keys(OPTIONS), ...FILE_SETTING_NAMES];

	it.each(names)('names a field, when it is called %s too', (name) => {
		const field = { [name]: { label: 'A field' } };
		for (const value of [
			field,
			{ $: { files: [{ $: { match: 'a' }, ...field }] } }
		]) {
			const read = readAui(JSON.stringify(value));
			expect(read.errors).toEqual([]);
			expect(read.entries?.[0].file ?? read.file).toEqual(field);
		}
	});

	it.each(names)('sets nothing, whatever %s holds', (name) => {
		for (const value of ['a.json', true, 5, [{ $: { match: 'a.json' } }]]) {
			const text = JSON.stringify({ [name]: value });
			expect(readAui(text)).toEqual({
				file: {},
				errors: [t('aui.errorEntryNotObject', { pattern: name })]
			});
			expect(schemaInAui(text, 'a.json')).toBeUndefined();
		}
	});
});

describe('intoComparison', () => {
	it('keeps a field name, and lays "$" and paths under each compared file’s key', () => {
		expect(
			intoComparison(
				{
					amount: { label: 'Amount' },
					$: { pageSize: 10 },
					'$.orders[].id': { hidden: true }
				},
				[{ key: 'a' }, { key: 'b' }]
			)
		).toEqual({
			amount: { label: 'Amount' },
			'$.a': { pageSize: 10 },
			'$.b': { pageSize: 10 },
			'$.a.orders[].id': { hidden: true },
			'$.b.orders[].id': { hidden: true }
		});
	});

	it('lays a `compare` on "$" or a path under every side at once, its other options under each key', () => {
		expect(
			intoComparison(
				{
					$: { compare: { trim: true } },
					'$.requestId': { compare: false, label: 'Request' }
				},
				[{ key: 'a' }, { key: 'b' }]
			)
		).toEqual({
			'$[]': { compare: { trim: true } },
			'$[].requestId': { compare: false },
			'$.a.requestId': { label: 'Request' },
			'$.b.requestId': { label: 'Request' }
		});
	});

	it('lays a name and a path to one field together, the path over the name in either order', () => {
		const name = { amount: { label: 'Any', format: 'money' } } as const;
		const path = { '$.amount': { label: 'Paid' } };
		for (const file of [
			{ ...name, ...path },
			{ ...path, ...name }
		])
			expect(
				intoComparison(file, [{ key: 'a' }], () => ({ amount: 1 }))
			).toEqual({ '$.a.amount': { label: 'Paid', format: 'money' } });
	});

	it('keeps the mask of a name written with spaces around it beside its rule', () => {
		expect(
			intoComparison(
				{ ' email ': { mask: 'redact', compare: { trim: true } } },
				[{ key: 'a' }, { key: 'b' }]
			)
		).toEqual({ email: { mask: 'redact', compare: { trim: true } } });
	});
});

describe('auiFor', () => {
	const read = readAui(
		JSON.stringify({
			amount: { label: 'Amount', format: 'money' },
			$: {
				files: [
					{ $: { match: 'statement-*.csv' }, amount: { label: 'Paid' } },
					{
						$: { match: '*.csv' },
						amount: { label: 'Any CSV' },
						id: { hidden: true }
					}
				]
			}
		})
	);

	it('lays the entries that match a name over the top level, the later ones winning', () => {
		expect(auiFor(read, ['statement-1.csv'])).toEqual({
			amount: { label: 'Any CSV', format: 'money' },
			id: { hidden: true }
		});
		expect(auiFor(read, ['orders.json'])).toEqual({
			amount: { label: 'Amount', format: 'money' }
		});
	});

	it('applies an entry that matches any of several files compared', () => {
		expect(auiFor(read, ['orders.json', 'statement-2.csv']).id).toEqual({
			hidden: true
		});
	});
});

describe('mergeAui', () => {
	const read = (o: object) => readAui(JSON.stringify(o)).file;
	it('a nearer file wins option by option', () => {
		const merged = mergeAui([
			read({
				amount: { currency: 'EUR', decimals: 2 },
				city: { hidden: true }
			}),
			read({ amount: { currency: 'CZK' } })
		]);
		expect(inLanguage(merged, 'en')).toEqual({
			amount: { currency: 'CZK', decimals: 2 },
			city: { hidden: true }
		});
	});
	it('labels and values merge culture by culture; a text for every language wins whole', () => {
		const merged = mergeAui([
			read({
				amount: { label: { en: 'Amount', cs: 'Částka' } },
				status: {
					values: { paid: { en: 'Paid', cs: 'zaplaceno' }, open: 'Open' }
				},
				note: { label: { cs: 'Poznámka' } }
			}),
			read({
				amount: { label: { en: 'Total' } },
				status: {
					values: { paid: { en: 'Settled' }, open: { cs: 'otevřeno' } }
				},
				note: { label: 'Note' }
			})
		]);
		expect(inLanguage(merged, 'cs')).toEqual({
			amount: { label: 'Částka' },
			status: { values: { paid: 'zaplaceno', open: 'otevřeno' } },
			note: { label: 'Note' }
		});
		expect(inLanguage(merged, 'en')).toEqual({
			amount: { label: 'Total' },
			status: { values: { paid: 'Settled', open: 'Open' } },
			note: { label: 'Note' }
		});
		// A farther text for every language stays for the languages the nearer file doesn't give.
		expect(inLanguage(merged, 'de').status.values).toEqual({
			paid: 'Settled',
			open: 'Open'
		});
	});
	it('writes a merge as an aui file that reads the same', () => {
		const merged = mergeAui([
			read({ a: { label: 'A', hidden: true } }),
			read({ a: { label: { cs: 'Á' } } })
		]);
		const again = readAui(writeAui(merged)).file;
		for (const language of ['cs', 'en', 'de'])
			expect(inLanguage(again, language)).toEqual(inLanguage(merged, language));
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

describe('rangeFromText', () => {
	it('reads two numbers low to high, a dash between them or a sign before them', () => {
		expect(rangeFromText('1 – 5')).toEqual([1, 5]);
		expect(rangeFromText('1-5')).toEqual([1, 5]);
		expect(rangeFromText('-3 - 4')).toEqual([-3, 4]);
		expect(rangeFromText('10 to 0,5')).toEqual([0.5, 10]);
	});
	it('clears on empty text, and takes nothing that isn’t two different numbers', () => {
		expect(rangeFromText('  ')).toBeUndefined();
		expect(rangeFromText('5')).toBeNull();
		expect(rangeFromText('2 – 2')).toBeNull();
		expect(rangeFromText('1, 2, 3')).toBeNull();
	});
});

describe('unitsLike', () => {
	it('gives the units of the same kind', () => {
		expect(unitsLike('min')).toEqual(['us', 'ms', 's', 'min', 'h']);
		expect(unitsLike('fraction')).toEqual(['fraction', 'percent']);
	});
});
