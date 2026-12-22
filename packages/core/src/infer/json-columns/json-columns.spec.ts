import { describe, expect, it } from 'vitest';
import { parseJson, stringify } from '../json';
import { MAX_DEPTH } from './format';
import { packColumns } from './pack';
import { unpackColumns } from './unpack';

const packed = (text: string) =>
	packColumns(text, new TextEncoder().encode(text).length);
const back = (text: string) => {
	const columns = packed(text);
	expect(columns).toBeDefined();
	return new TextDecoder().decode(unpackColumns(columns!));
};
const bytes = (value: unknown) => packed(stringify(value))!.length;

/** Makes numbers from 0 to 1 that repeat from run to run (mulberry32). */
function random(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

describe('packColumns', () => {
	it.each([
		['a number', '12'],
		['a word', 'null'],
		['an empty list', '[]'],
		['an empty object', '{}'],
		['empty strings and keys', '{"":"","a":[""]}'],
		[
			'kinds mixed in one column',
			'[{"a":1},{"a":"1"},{"a":null},{"a":[1]},{"a":{"b":true}},{"a":false}]'
		],
		[
			'a missing field beside a null',
			'[{"a":1,"b":null},{"a":2},{"b":null,"a":3}]'
		],
		[
			'integers past 2^53',
			'[9007199254740993,12345678901234567890,-9007199254740993,1]'
		],
		[
			'a decimal of more digits than a double holds',
			'[0.123456789012345678,1.5]'
		],
		['a decimal written with a zero at its end', '[1.50,1.5,1.0,1]'],
		['a negative zero', '[-0,0,-0.5,0.5,-0.0]'],
		['exponents', '[1e400,1e-7,1.5E+10,2]'],
		['decimals of several scales', '[1,1.5,-0.05,100.125,-3,0.001]'],
		[
			'numbers at the edge of what a double holds',
			'[999999999999999,-1.5,0.1]'
		],
		['a code of digits past nine', '["AB-1234567890123","AB-0000000000001"]'],
		[
			'quotes, backslashes and breaks',
			stringify(['a"b', 'c\\', '\\"', '\n', '\\\\"', '\u2028'])
		],
		[
			'letters of several bytes',
			stringify([{ č: 'ž' }, { č: '日本' }, { č: '🎉' }])
		],
		[
			'half of a surrogate pair, escaped',
			stringify(['\ud83c', 'ok', '\udf89'])
		],
		['a key named __proto__', '[{"__proto__":{"a":1},"constructor":2}]'],
		['a key written twice', '[{"a":1,"a":2},{"a":3}]'],
		['nested lists', '[[1,[2,[3]]],[],[[]],[4]]']
	])('gives back %s', (_, text) => {
		expect(back(text)).toBe(text);
	});

	it('gives back dates, codes and money, in a fifth of the size before gzip', () => {
		const rows = Array.from({ length: 500 }, (_, i) => ({
			id: 1000 + i,
			code: `ORD-${String(i).padStart(9, '0')}`,
			at: new Date(1.7e12 + i * 86_400_123).toISOString(),
			amount: Math.round(i * 137.37) / 100,
			city: ['Wien', 'Praha', 'Köln'][i % 3]
		}));
		const text = stringify(rows);
		expect(back(text)).toBe(text);
		expect(bytes(rows)).toBeLessThan(text.length / 5);
	});

	it('keeps a code that outgrows its padding as numbers', () => {
		const codes = Array.from(
			{ length: 1100 },
			(_, i) => `ORD-${String(i).padStart(3, '0')}`
		);
		expect(back(stringify(codes))).toBe(stringify(codes));
		expect(bytes(codes)).toBeLessThan(2500);
	});

	it.each([
		['zeros in front of the wider ones', ['7', '07', '007']],
		['digits past what a double holds', ['4111111111111111', '0']],
		['digits of other scripts', ['٣-1', '٤-2']],
		['one without digits', ['A-1', 'A-']],
		['one longer than the pattern', ['A-1', 'A-1b', 'A-1-1']]
	])('gives back codes with %s', (_, codes) => {
		expect(back(stringify(codes))).toBe(stringify(codes));
	});

	it('stores a value repeated all the way down once', () => {
		const rows = (n: number) =>
			Array.from({ length: n }, () => ({ a: 'the same', b: 7, c: null }));
		expect(back(stringify(rows(70_000)))).toBe(stringify(rows(70_000)));
		expect(bytes(rows(70_000))).toBeLessThan(bytes(rows(10)) + 20);
	});

	it.each([
		[
			'many keys',
			Object.fromEntries(
				Array.from({ length: 5000 }, (_, i) => [`user-${i}`, { n: i }])
			)
		],
		[
			'fields in thousands of orders',
			Array.from({ length: 3000 }, (_, i) =>
				Object.fromEntries(
					Array.from({ length: 12 }, (_, bit) => bit)
						.filter((bit) => (i >> bit) & 1)
						.map((bit) => [`f${bit}`, i])
				)
			)
		]
	])('reads objects of %s as maps', (_, o) => {
		const text = stringify({ o, list: [o, {}] });
		expect(back(text)).toBe(text);
	});

	it('gives back JSON of every shape, made at random', () => {
		const r = random(7);
		const whole = (n: number) => Math.floor(r() * n);
		const pick = <T>(...a: T[]) => a[whole(a.length)];
		const many = (n: number, make: () => string) =>
			Array.from({ length: n }, make).join(',');
		const digits = (n: number) => String(r()).slice(2, 2 + n) || '1';
		const string = () =>
			stringify(
				pick(
					'',
					'a\n"\\',
					'🎉 é\u0000\u2028',
					'\ud83c',
					'\udf89x',
					'</script>',
					'2024-05-01',
					`T-${whole(9)}`,
					`T-${String(whole(2000)).padStart(3, '0')}`,
					`${whole(30)}:${whole(60)}`,
					digits(16),
					'long '.repeat(whole(40))
				)
			);
		const key = () =>
			stringify(
				pick(
					'a',
					'b',
					'c',
					'',
					'é',
					'x"y',
					'__proto__',
					'constructor',
					'\ud83c',
					'k'.repeat(3000),
					`k${whole(90)}`
				)
			);
		const number = () =>
			pick('', '-')
			+ pick(
				'0',
				'0.0',
				'1.50',
				'1e5',
				'1E-7',
				'2.5e+300',
				String(whole(100)),
				`${whole(1000)}.${digits(2)}`,
				`0.${digits(17)}`,
				`9${digits(15)}`,
				`9${digits(16)}123456`
			);
		// A column mostly holds one kind: a maker is kept for a while.
		const value = (depth: number): string => {
			const kind = r();
			if (depth > 0 && kind < 0.2) {
				const n = whole(6);
				return `[${many(n, () => value(depth - 1))}]`;
			}
			if (depth > 0 && kind < 0.45)
				return `{${many(whole(6), () => `${key()}:${value(depth - 1)}`)}}`;
			if (depth > 0 && kind < 0.55) {
				const make = pick(string, number, () => pick('null', 'true', 'false'));
				return `[${many(whole(80), () => `{"a":${make()},"b":${number()}}`)}]`;
			}
			if (depth > 0 && kind < 0.6) {
				const same = pick(string, number)();
				return `[${many(whole(600), () => same)}]`;
			}
			return pick(string, number, () => pick('null', 'true', 'false'))();
		};
		for (let i = 0; i < 3000; i++) {
			const text = value(5);
			// Reported by the text, not by a diff of two long ones.
			if (back(text) !== text) throw new Error(`Differs: ${text}`);
		}
	});

	it('gives the values parseJson reads, BigInts and written digits with them', () => {
		const text = '[{"a":12345678901234567890,"b":0.123456789012345678}]';
		expect(stringify(parseJson(back(text)))).toBe(text);
	});

	it.each([
		'[1, 2]',
		'{"a": 1}',
		'nul',
		'[1',
		'[1,]',
		'{"a"}',
		'"a',
		'12]',
		''
	])('packs nothing of %j, which JSON.stringify never writes', (text) => {
		expect(packed(text)).toBeUndefined();
	});

	it('packs nothing of text nested deeper than a call stack may go', () => {
		const nested = (n: number) => '['.repeat(n) + ']'.repeat(n);
		expect(back(nested(MAX_DEPTH))).toBe(nested(MAX_DEPTH));
		expect(packed(nested(MAX_DEPTH + 2))).toBeUndefined();
		expect(packed(nested(200_000))).toBeUndefined();
	});
});
