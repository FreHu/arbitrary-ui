// A CSV that writes details before its table, as bank statements do: `name;value` lines (the account,
// its balances, the period), a blank line, then the table. Read as a record of the details with the
// rows under one field. Statements made up in the shapes Fio and DKB write.
import { describe, expect, it } from 'vitest';
import { parseDelimited, preambleOf } from './csv';
import { locate, pathAt } from '../locate';
import { parseResponse } from '../wire';

const FIO = [
	'accountId;2900123456',
	'currency;CZK',
	'openingBalance;12894,79',
	'dateStart;01.07.2024',
	'',
	'ID pohybu;Datum;Objem;Měna;Zpráva pro příjemce',
	'26001000101;01.07.2024;-1500,00;CZK;Nájem',
	'26001000102;03.07.2024;20000,00;CZK;Faktura 2024015',
	'26001000103;05.07.2024;-49,00;CZK;Nákup: Kavárna',
	''
].join('\n');

// Quoted, a blank line after each detail, a byte-order mark, and `;` ending the header.
const DKB = [
	'﻿"Girokonto";"DE89370400440532013000"',
	'""',
	'"Kontostand vom 30.06.2023:";"5.000,01 EUR"',
	'""',
	'"Buchungsdatum";"Status";"Verwendungszweck";"Betrag (€)";',
	'"30.06.23";"Gebucht";"Abschlag Strom";"-85,00";',
	'"29.06.23";"Gebucht";"Gehalt";"2.850,00";',
	''
].join('\n');

// A plate reader's export, in the shape BioTek's Gen5 writes it: lines padded with commas, a heading
// with no value, a flag, values that continue the line above with no name, a name written three
// times, then the plate: wells A to H down the side, columns 1 to 12, a wavelength at the end.
const PLATE = [
	'Software Version,3.05.11,,,,',
	',,,,,',
	'Plate Number,Plate 1,,,,',
	'Procedure Details,,,,,',
	'Eject plate on completion,,,,,',
	'Read,Absorbance Endpoint,,,,',
	',Full Plate,,,,',
	'Actual Temperature:,22.7,,,,',
	'Actual Temperature:,22.8,,,,',
	',,,,,',
	',,1,2,3,',
	',A,0.03,0.032,0.047,630',
	',,0.028,0.031,0.093,663',
	',B,0.039,0.032,0.051,630',
	''
].join('\n');

describe('a CSV with details before its table', () => {
	it('reads a plate reader’s details as they come, every line kept, and its plate as the table', () => {
		const doc = parseResponse(PLATE, 'plate.csv').value as Record<
			string,
			unknown
		>;
		expect(doc).toMatchObject({
			'Software Version': '3.05.11',
			'Procedure Details': '',
			'Eject plate on completion': '',
			Read: 'Absorbance Endpoint',
			'Read (2)': 'Full Plate',
			'Actual Temperature:': 22.7,
			'Actual Temperature: (2)': 22.8
		});
		const rows = doc.rows as Record<string, unknown>[];
		expect(rows).toHaveLength(3);
		expect(rows[0]).toMatchObject({
			'column 2': 'A',
			'1': 0.03,
			'column 6': 630
		});
	});

	it('keeps a header several rows deep as text, rather than read one of its rows as the header', () => {
		// A statistics office's table: title lines, then a header whose first row names two of seven columns.
		const text = [
			'"Weekly death counts"',
			'"Frequency: Weekly"',
			'',
			',"Sex","Both sexes",,,,',
			',"Characteristics","Number of deaths",,,,',
			'"Geography","Age","May 7","May 14","May 21","May 28","June 4"',
			'"Newfoundland","0 to 44","0","5","0","0",".."',
			''
		].join('\n');
		expect(preambleOf(text)).toBeUndefined();
	});

	it('reads as a record of the details, typed as a column would be, the rows under one field', () => {
		const { value } = parseResponse(FIO, 'statement.csv');
		const doc = value as Record<string, unknown>;
		expect(doc.accountId).toBe(2900123456);
		expect(doc.currency).toBe('CZK');
		expect(doc.openingBalance).toBe(12894.79);
		const rows = doc.rows as Record<string, unknown>[];
		expect(rows).toHaveLength(3);
		expect(rows[0]).toMatchObject({ Objem: -1500, Měna: 'CZK' });
	});

	it('reads DKB’s quoted lines, blank lines between them, the same way', () => {
		const doc = parseResponse(DKB, 'umsatz.csv').value as Record<
			string,
			unknown
		>;
		expect(doc.Girokonto).toBe('DE89370400440532013000');
		expect(doc.rows as unknown[]).toHaveLength(2);
	});

	it('finds each detail’s line and each row in the text, and the way back', () => {
		const at = (s: string) => FIO.indexOf(s);
		const detail = locate(FIO, ['openingBalance'], 'csv')!;
		expect(FIO.slice(detail.start, detail.end)).toBe('openingBalance;12894,79');
		const row = locate(FIO, ['rows', 1], 'csv')!;
		expect(FIO.slice(row.start, row.end)).toBe(
			'26001000102;03.07.2024;20000,00;CZK;Faktura 2024015'
		);
		expect(pathAt(FIO, at('12894'), 'csv')).toEqual(['openingBalance']);
		// The row's cell, by its column's name, under the table's field.
		expect(pathAt(FIO, at('Faktura'), 'csv')).toEqual([
			'rows',
			1,
			'Zpráva pro příjemce'
		]);
	});

	it('names a problem’s row under the table’s field, by its line in the whole file', () => {
		const text = FIO.replace('Faktura 2024015', 'Faktura;extra');
		expect(parseDelimited(text).problems).toEqual({
			longRows: [
				{
					row: 1,
					line: 8,
					fields: 6
				}
			],
			table: 'rows'
		});
	});

	it('puts the rows under another field when a detail is named rows', () => {
		const doc = parseResponse(
			FIO.replace('currency;CZK', 'rows;12'),
			'statement.csv'
		).value as Record<string, unknown>;
		expect(doc.rows).toBe(12);
		expect(doc['rows 2'] as unknown[]).toHaveLength(3);
	});

	it.each([
		['a CSV of two columns', 'name;value\na;1\nb;2\n'],
		['a plain table', 'id;name;amount\n1;a;2\n'],
		[
			'details with no blank line before the table',
			'a;1\nb;2\nid;name;amount\n1;x;2\n'
		],
		['one detail only', 'a;1\n\nid;name;amount\n1;x;2\n'],
		[
			'a line of three fields among the details',
			'a;1\nb;2;3\n\nid;name;amount\n1;x;2\n'
		]
	])('%s has no details', (_, text) => {
		expect(preambleOf(text)).toBeUndefined();
	});
});
