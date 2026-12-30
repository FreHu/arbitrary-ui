import { describe, expect, it } from 'vitest';
import type { FieldOptions } from '../aui';
import { parseResponse } from '../wire';
import { columnReads, aggregate, settledOptions, sortRows } from '../table';
import { columnKey, type Row } from '../shape';
import { formatValue } from '../values';
import { compareAddresses, isAddress } from './ip';

const ADDRESSES = [
	'0.0.0.0',
	'10.0.0.0/8',
	'192.168.100.101',
	'255.255.255.255/32',
	'::',
	'::1',
	'2001:db8::2',
	'2001:0DB8:0:0:0:0:0:2',
	'2001:db8::/32',
	'fe80::1%eth0',
	'fe80::1%12',
	'::ffff:192.0.2.1',
	'64:ff9b::192.0.2.1',
	'1:2:3:4:5:6:7::'
];
const OTHERS = [
	'',
	'1.2.3',
	'1.2.3.4.5',
	'1.2.3.256',
	'120.0.6099.109',
	'1.2.3.4-rc1',
	'01.02.03.04',
	'10.0.0.0/33',
	'10.0.0.1:8080',
	'[::1]:443',
	'1.000.000.000',
	'10:30:00',
	'10:30',
	'00:1A:2B:3C:4D:5E',
	'00:1A:2B:FF:FE:3C:4D:5E',
	'dead::beef',
	'std::map',
	'a:b',
	':',
	':::',
	'1::2::3',
	'1:2:3:4:5:6:7:8:9',
	'1:2:3:4:5:6:7:8::',
	'12345::1',
	'::1.2.3.256',
	'::10.0.0.0/8/8',
	'2001:db8::/129',
	'2026-01-02T10:00:00Z',
	'2026-01-02'
];

it.each(ADDRESSES)('%s is an address', (s) => {
	expect(isAddress(s)).toBe(true);
	expect(formatValue('x', s)).toMatchObject({ kind: 'ip', text: s });
});

it.each(OTHERS)('%j is none', (s) => {
	expect(isAddress(s)).toBe(false);
	expect(formatValue('x', s).kind).not.toBe('ip');
});

describe('its name or a format says otherwise', () => {
	it.each(['version', 'release', 'releaseNumber', 'firmware', 'phone', 'oid'])(
		'%s',
		(name) => expect(formatValue(name, '1.2.3.4').kind).not.toBe('ip')
	);
	it('a format wins either way, and shows no other text as an address', () => {
		const as = (key: string, value: string, format: FieldOptions['format']) =>
			formatValue(key, value, {}, {}, { format }).kind;
		expect(as('firmware', '1.2.3.4', 'ip')).toBe('ip');
		expect(as('x', 'dead::beef', 'ip')).toBe('ip');
		expect(as('host', '1.2.3.4', 'text')).toBe('text');
		expect(as('host', '1.2.3.4', 'version')).toBe('plain');
		expect(as('host', 'unknown', 'ip')).toBe('text');
	});
});

const rowsOf = (values: unknown[]): Row[] =>
	values.map((c, key) => ({ key, cells: { c } }));
/** Sorts a column, and gives its lowest and highest. */
function ordered(values: unknown[], options?: FieldOptions) {
	const rows = rowsOf(values);
	const reads = columnReads(rows, 'c', options);
	return {
		sorted: sortRows(rows, 'c', 'asc', reads).map((r) => r.cells.c),
		ends: [
			aggregate(rows, 'c', 'min', reads),
			aggregate(rows, 'c', 'max', reads)
		]
	};
}

describe('a column', () => {
	const RIGHT = [
		'0.0.0.0',
		'9.0.0.1',
		'10.0.0.0/8',
		'10.0.0.0/16',
		'10.0.0.9',
		'10.0.0.10',
		'::1',
		'::ffff:9.0.0.1',
		'2001:db8::9',
		'2001:db8::a',
		'2001:db8::10',
		'fe80::1%eth0'
	];
	it('sorts by address, IPv4 first, what is no address after them', () => {
		const mixed = [...RIGHT, 'localhost', 'unknown', null];
		const { sorted, ends } = ordered([...mixed].reverse());
		expect(sorted).toEqual(mixed);
		expect(ends).toEqual([RIGHT[0], RIGHT.at(-1)]);
	});

	it('of versions stays one, though some could be addresses', () => {
		const versions = ['1.2.3', '1.2.3.4', '1.10.0.2', '120.0.6099.109'];
		expect(ordered([...versions].reverse()).sorted).toEqual(versions);
		const own = settledOptions(rowsOf(versions), columnKey('c'), {});
		expect(own).toEqual({
			format: 'version',
			settledBy: { format: 'values' }
		});
		expect(
			settledOptions(rowsOf([...RIGHT, '1.2.3']), columnKey('c'), {})
		).toBeUndefined();
	});

	it('of amounts stays one, whatever its name says', () => {
		const rev = ['1,234.50', '9,999.00', '10.0.0.1', '10.0.0.2', '10.0.0.3'];
		const rows = rev.map((v, key): Row => ({ key, cells: { rev: v } }));
		expect(settledOptions(rows, columnKey('rev'), {})).toBeUndefined();
	});

	it('of one address in two spellings counts and groups them as written', () => {
		const two = rowsOf(['2001:0DB8::2', '2001:db8::2']);
		expect(
			aggregate(two, 'c', 'distinct', columnReads(two, 'c', undefined))
		).toBe(2);
	});
});

it('compares by address, an address inside IPv6 as IPv6', () => {
	expect(compareAddresses('2001:0DB8::2', '2001:db8:0::2')).toBe(0);
	expect(compareAddresses('10.0.0.1', '10.0.0.1/32')).toBe(0);
	expect(compareAddresses('::ffff:192.0.2.1', '::ffff:c000:201')).toBe(0);
	expect(compareAddresses('::ffff:192.0.2.1', '192.0.2.1')).toBeGreaterThan(0);
	expect(compareAddresses('fe80::1%a', 'fe80::1%b')).toBeLessThan(0);
	expect(compareAddresses('a', 'b')).toBeUndefined();
});

describe('is read as a number in no format, with a locale or without', () => {
	const files: [string, string][] = [
		['a.csv', 'h;c\na;255.255.255.128\nb;1.234,50\n'],
		['a.csv', 'h,c\na,10.0.0.0/8\nb,::1\n'],
		['a.csv', 'c\n255.255.255.128\n'],
		['a.md', '| h | c |\n| - | - |\n| a | 255.255.255.128 |\n'],
		['a.json', '[{"c":"255.255.255.128"}]'],
		['a.yaml', '- c: 255.255.255.128\n'],
		['a.toml', '[[rows]]\nc = "255.255.255.128"\n'],
		['a.xml', '<r><i><c>255.255.255.128</c></i><i><c>1</c></i></r>']
	];
	it.each(files)('%s %j', (name, text) => {
		for (const sourceLocale of [undefined, 'de-DE', 'en-US']) {
			const { value } = parseResponse(text, name, { sourceLocale });
			const first = /255\.255\.255\.128|10\.0\.0\.0\/8/.exec(text)![0];
			expect(JSON.stringify(value)).toContain(`"${first}"`);
		}
	});
});
