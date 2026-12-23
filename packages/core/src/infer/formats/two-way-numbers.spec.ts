// Numbers such as `6,420`, thousands or a decimal: the rest of the table settles them, or they stay text.
import { describe, expect, it } from 'vitest';
import { parseResponse } from '../wire';

/** Reads a table written with each way of separating cells, and gives the values of its first column. */
const FORMATS: Record<string, (rows: string[][]) => unknown[]> = {
	'a markdown table': (rows) => {
		const line = (r: string[]) => `| ${r.join(' | ')} |`;
		const text = [
			line(rows[0]),
			line(rows[0].map(() => '---')),
			...rows.slice(1).map(line)
		].join('\n');
		const doc = parseResponse(text, 'a.md').value as {
			blocks: { rows: Record<string, unknown>[] }[];
		};
		return firstOf(doc.blocks[0].rows);
	},
	'a semicolon file': (rows) => delimited(rows, ';'),
	'a tab file': (rows) => delimited(rows, '\t')
};
const firstOf = (rows: Record<string, unknown>[]) =>
	rows.map((r) => Object.values(r)[0]);
const delimited = (rows: string[][], by: string) =>
	firstOf(
		parseResponse(rows.map((r) => r.join(by)).join('\n'), 'a.csv')
			.value as Record<string, unknown>[]
	);

const visits = ['6,420', '5,180', '4,090', '2,740'];
/** Puts a column of its own beside `visits`, under a name that says nothing. */
const beside = (other: string[], name = 'Other', own = visits) => [
	['Visits', name],
	...own.map((v, i) => [v, other[i % other.length]])
];

describe.each(Object.entries(FORMATS))('%s', (_, read) => {
	it('keeps what could be thousands or decimals as text', () => {
		expect(read(beside(['North', 'South']))).toEqual(visits);
		expect(
			read(beside(['North'], 'Zone', ['12,345', '7', '980', '1']))
		).toEqual(['12,345', '7', '980', '1']);
	});

	it('reads thousands where another column settles it', () => {
		for (const other of [['€41,850', '€5,180'], ['1,234.50'], ['4.5', '3']])
			expect(read(beside(other)), other[0]).toEqual([6420, 5180, 4090, 2740]);
	});

	it('reads decimals where another column settles it', () => {
		for (const other of [['1.234,50'], ['12,5', '3,75'], ['€12,50']])
			expect(read(beside(other)), other[0]).toEqual([6.42, 5.18, 4.09, 2.74]);
	});

	it('stays text where the others disagree, and takes nothing from a version', () => {
		expect(
			read([
				['a', 'b', 'c'],
				['6,420', '4.5', '12,5']
			])
		).toEqual(['6,420']);
		expect(read(beside(['4.5', '4.6'], 'Version'))).toEqual(visits);
	});

	it('reads decimals that read one way by themselves', () => {
		expect(read(beside(['x'], 'Zone', ['1,5', '12,75']))).toEqual([1.5, 12.75]);
		expect(read(beside(['x'], 'Zone', ['0,125', '6,420']))).toEqual([
			0.125, 6.42
		]);
	});

	it('reads 1.234 as thousands only where another column groups with a dot', () => {
		const own = ['1.234', '5.678'];
		expect(read(beside(['1.234,50'], 'Sum', own))).toEqual([1234, 5678]);
		expect(read(beside(['12,5'], 'Sum', own))).toEqual([1.234, 5.678]);
		expect(read(beside(['x'], 'Zone', own))).toEqual([1.234, 5.678]);
	});
});

it('a grid keeps a two-way number as text, and reads it where another cell settles it', () => {
	const grid = (cell: string) => {
		const text = `Report;;\n;6,420;\nx\n;;${cell};y;z\n`;
		const rows = parseResponse(text, 'a.csv').value;
		return JSON.stringify(rows);
	};
	expect(grid('note')).toContain('"6,420"');
	expect(grid('1,234.50')).toContain('6420');
	expect(grid('12,5')).toContain('6.42');
});

it('XML, YAML and JSON keep it as text', () => {
	const texts = [
		['a.xml', '<r><n>6,420</n><n>5,180</n></r>'],
		['a.yaml', 'n: [6,420]\nm: 6,420'],
		['a.json', '{"n": "6,420"}']
	];
	for (const [name, text] of texts)
		expect(JSON.stringify(parseResponse(text, name).value), name).not.toContain(
			'6.42'
		);
});
