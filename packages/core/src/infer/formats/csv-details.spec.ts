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

// A broker's positions in the shape Fidelity writes them: the table, then its disclaimers and the
// date it was downloaded, each a quoted sentence alone on its line, blank lines between.
const POSITIONS = [
	'Account Number,Symbol,Quantity,Current Value',
	'Z1234567,ABC,41.28,$1428.42',
	'Z1234567,DEF,48.208,$1091.11',
	'',
	'"The data and information in this spreadsheet is provided to you solely for your use."',
	'',
	'"Date downloaded 04/12/2024 9:10 PM ET"',
	''
].join('\n');

describe('a CSV with notes after its table', () => {
	it('reads the notes apart from the rows, each as written', () => {
		const doc = parseResponse(POSITIONS, 'positions.csv').value as {
			rows: unknown[];
			notes: string[];
		};
		expect(doc.rows).toHaveLength(2);
		expect(doc.notes).toEqual([
			'The data and information in this spreadsheet is provided to you solely for your use.',
			'Date downloaded 04/12/2024 9:10 PM ET'
		]);
	});

	it('finds a note’s line and a row’s, and the way back', () => {
		const at = (s: string) => POSITIONS.indexOf(s);
		const note = locate(POSITIONS, ['notes', 1], 'csv')!;
		expect(POSITIONS.slice(note.start, note.end)).toBe(
			'"Date downloaded 04/12/2024 9:10 PM ET"'
		);
		expect(pathAt(POSITIONS, at('downloaded'), 'csv')).toEqual(['notes', 1]);
		expect(pathAt(POSITIONS, at('DEF'), 'csv')).toEqual(['rows', 1, 'Symbol']);
	});

	it.each([
		[
			'a last row of one cell with no space, an id',
			'id,name\n1,Ann\n2,Bob\n3,Cara\n4,Dan\n\nZ1234\n'
		],
		[
			'a sentence with no blank line before it',
			'id,name\n1,Ann\n2,Bob\n3,Cara\n4,Dan\n"A sentence here"\n'
		]
	])('keeps rows as rows: %s', (_, text) => {
		expect(parseResponse(text, 'a.csv').value).toHaveLength(5);
	});
});

// Google Analytics' traffic export: a total under the sources, its key left empty.
const TRAFFIC = [
	'Source / Medium,Visits,% New Visits,New Visits,Bounce Rate,Pages / Visit',
	'google / organic,702,81.77%,574,84.19%,1.25',
	'(direct) / (none),213,72.30%,154,82.63%,1.32',
	'news.example.org / referral,96,97.92%,94,1.04%,2.06',
	'bing / organic,71,54.93%,39,81.69%,1.32',
	',"1,082",79.83%,861,80.40%,1.31',
	''
].join('\n');

// A marketplace's settlement report: the settlement and its total first, then what makes it up.
const SETTLEMENT = [
	'settlement-id\ttotal-amount\tcurrency\ttype\tsku\tamount',
	'S-1\t2422.00\tUSD\t\t\t',
	'S-1\t\t\tOrder\tSKU-1\t2000.00',
	'S-1\t\t\tOrder\tSKU-2\t500.00',
	'S-1\t\t\tFee\tSKU-1\t-78.00',
	''
].join('\n');

describe('a CSV whose first row sums up the rest', () => {
	it('reads it as the summary, apart from the rows', () => {
		const doc = parseResponse(SETTLEMENT, 'settlement.tsv').value as Record<
			string,
			unknown
		>;
		expect(doc.summary).toEqual({
			'settlement-id': 'S-1',
			'total-amount': 2422,
			currency: 'USD'
		});
		expect(doc.rows).toHaveLength(3);
	});

	it('finds the summary’s cell and a row’s, and the way back', () => {
		const r = locate(SETTLEMENT, ['summary', 'total-amount'], 'csv')!;
		expect(SETTLEMENT.slice(r.start, r.end)).toBe('2422.00');
		expect(pathAt(SETTLEMENT, SETTLEMENT.indexOf('USD'), 'csv')).toEqual([
			'summary',
			'currency'
		]);
		expect(pathAt(SETTLEMENT, SETTLEMENT.indexOf('SKU-2'), 'csv')).toEqual([
			'rows',
			1,
			'sku'
		]);
	});

	it('keeps a first row of another shape an item when it sums up nothing', () => {
		const text = SETTLEMENT.replace('2422.00', '2400.00');
		expect(parseResponse(text, 'settlement.tsv').value).toHaveLength(4);
	});
});

// A census profile's footer: lines of empty cells part it, headings, codes and what they mean.
const PROFILE = [
	'"Fact","Adams County","Allegheny County"',
	'"Population","103852","1250578"',
	'"Median age","43.2","41.0"',
	'"Households","40195","535191"',
	'"","",""',
	'"Fact Notes","",""',
	'"(a)","Includes persons reporting only one race",""',
	'"","",""',
	'"Value Flags","",""',
	'"D","Suppressed to avoid disclosure",""',
	'"NA","Not available",""',
	''
].join('\n');

describe('a CSV with a legend and footnotes after its table', () => {
	it('reads them as notes, each code beside what it means', () => {
		const doc = parseResponse(PROFILE, 'profile.csv').value as Record<
			string,
			unknown[]
		>;
		expect(doc.rows).toHaveLength(3);
		expect(doc.notes).toEqual([
			{ A: 'Fact Notes' },
			{ A: '(a)', B: 'Includes persons reporting only one race' },
			{ A: 'Value Flags' },
			{ A: 'D', B: 'Suppressed to avoid disclosure' },
			{ A: 'NA', B: 'Not available' }
		]);
	});

	it('keeps a table of codes and names a table: no blank line parts it from its header', () => {
		const text =
			'code,name\nNY,New York State\nCA,California State\nTX,Texas State\n';
		expect(parseResponse(text, 'a.csv').value).toHaveLength(3);
	});
});

describe('a CSV with totals after its table', () => {
	it('reads a row that adds up the items above as totals, not an item', () => {
		const doc = parseResponse(TRAFFIC, 'traffic.csv').value as Record<
			string,
			Record<string, unknown>[]
		>;
		expect(doc.rows).toHaveLength(4);
		// Visits and New Visits add up; the rates are averages, and needn't.
		expect(doc.totals).toEqual([
			expect.objectContaining({ Visits: 1082, 'New Visits': 861 })
		]);
	});

	it('finds a total’s cell and the way back', () => {
		const at = TRAFFIC.indexOf('861');
		expect(pathAt(TRAFFIC, at, 'csv')).toEqual(['totals', 0, 'New Visits']);
		const r = locate(TRAFFIC, ['totals', 0, 'New Visits'], 'csv')!;
		expect(TRAFFIC.slice(r.start, r.end)).toBe('861');
		expect(pathAt(TRAFFIC, TRAFFIC.indexOf('bing'), 'csv')).toEqual([
			'rows',
			3,
			'Source / Medium'
		]);
	});

	it('reads a subtotal and a total that both add up the items', () => {
		const text =
			'item,amount,qty\na,10,1\nb,20,2\nc,5,3\nSubtotal,35,\nTotal,35,\n';
		const doc = parseResponse(text, 'a.csv').value as Record<string, unknown[]>;
		expect(doc.rows).toHaveLength(3);
		expect(doc.totals).toHaveLength(2);
	});

	it.each([
		[
			'Product,Units,Revenue\nLamp,120,2400\nMug,300,1500\nChair,40,3600\nTotal,460,7500\n',
			1
		],
		['item,n\na,5\nb,6\nc,7\nTotal,18\n', 1],
		['item,n,rate\na,5,10%\nb,6,20%\nc,7,60%\nGrand total:,18,32%\n', 1],
		['item,n\na,5\nb,6\nc,7\nSubtotal,18\nTotal,18\n', 2],
		['položka,ks\na,5\nb,6\nc,7\nSpolu,18\n', 1]
	])(
		'reads a row named as a total that fills every cell as one: %j',
		(text, count) => {
			const doc = parseResponse(text, 'a.csv').value as Record<
				string,
				unknown[]
			>;
			expect(doc.rows).toHaveLength(3);
			expect(doc.totals).toHaveLength(count);
		}
	);

	it.each([
		['adds up fewer than three', 'item,n\na,5\nb,6\nTotal,11\n', 3],
		[
			'repeats the one row above that isn’t 0',
			'item,n\na,0\nb,0\nc,7\nTotal,7\n',
			4
		],
		[
			'adds up in one column and is out of place in another',
			'team,won,points\nAjax,1,30\nBrno,2,40\nCork,3,50\nTotal,6,90\n',
			4
		],
		['doesn’t add up', 'brand,n\nShell,5\nBP,6\nEni,7\nTotal,9\n', 4],
		['isn’t named as one', 'item,n\na,5\nb,6\nc,7\nd,18\n', 4],
		['has the word further on', 'item,n\na,5\nb,6\nc,7\nColgate Total,18\n', 4]
	])('keeps a last row as an item that %s', (_, text, rows) => {
		expect(parseResponse(text, 'a.csv').value).toHaveLength(rows);
	});

	it('adds up amounts written with their currency’s sign, as a broker writes its total', () => {
		const text =
			'"Date","Action","Amount"\n"03/10/2025","Sell","$2000.00"\n'
			+ '"02/09/2025","Buy","-$4960.00"\n"02/02/2025","Wire","$5000.00"\n'
			+ '"Transactions Total","","$2040.00",\n';
		const doc = parseResponse(text, 'a.csv').value as Record<string, unknown[]>;
		expect(doc.rows).toHaveLength(3);
		// Every field quoted: `""` is an empty cell, the trailing comma's field past the header aside.
		expect(doc.totals).toEqual([
			{ Date: 'Transactions Total', Amount: '$2040.00' }
		]);
	});

	it.each([
		[
			'a last row that doesn’t add up',
			'item,amount,qty\na,10,1\nb,20,2\nc,5,3\nd,7,\n'
		],
		[
			'a last row as full as the items, which happens to add up',
			'item,amount\na,1\nb,2\nc,3\nd,6\n'
		],
		[
			'two items over it, as an id column of 1 and 2 over a 3',
			'id,name\n1,Ann\n2,Bob\n3,\n'
		]
	])('keeps the last row an item: %s', (_, text) => {
		expect(Array.isArray(parseResponse(text, 'a.csv').value)).toBe(true);
	});
});

// ING's account export: a name with no value, a balance with its currency, a sentence, blank lines.
const ACCOUNT = [
	'Umsatzanzeige;Datei erstellt am: 28.03.2020 10:14',
	';Letztes Update: aktuell',
	'',
	'IBAN;DE91 1000 0000 0123 4567 89',
	'Kontoname;Cash',
	'Saldo;616,69;EUR',
	'',
	'Sortierung;Datum absteigend',
	'',
	'In der CSV-Datei finden Sie alle bereits gebuchten Umsätze.',
	'',
	'Buchung;Valuta;Verwendungszweck;Betrag;Währung',
	'26.04.2019;26.04.2019;LOHN / GEHALT 04/19;3.784,22;EUR',
	'25.04.2019;25.04.2019;Miete;-1.000,00;EUR',
	''
].join('\n');

// mBank's statement: `#` names over their values, a name with its value two cells on, `#` before
// every heading, the closing balance in the last line.
const LABELLED = [
	'#Za okres:;',
	'01.10.2024;31.10.2024;',
	'#Waluta;',
	'PLN;',
	'#Saldo początkowe;1 200,00 PLN;',
	'Uznania;;3 500,00 PLN;',
	'',
	'#Data operacji;#Opis operacji;#Kwota;#Saldo po operacji;',
	'2024-10-29;ZAKUP PRZY UŻYCIU KARTY;-24,50 PLN;3 562,60 PLN;',
	'2024-10-25;PRZELEW PRZYCHODZĄCY;3 500,00 PLN;3 587,10 PLN;',
	';;#Saldo końcowe;3 562,60 PLN;',
	''
].join('\n');

describe('a CSV whose details and headings start with #', () => {
	const doc = parseResponse(LABELLED, 'mbank.csv').value as Record<
		string,
		unknown
	>;

	it('reads the details by name, each value as written', () => {
		expect(doc).toMatchObject({
			'Za okres:': '01.10.2024;31.10.2024',
			Waluta: 'PLN',
			'Saldo początkowe': '1 200,00 PLN',
			Uznania: '3 500,00 PLN'
		});
	});

	it('reads the headings without their #, and the closing balance as a note', () => {
		expect(doc.rows).toEqual([
			expect.objectContaining({ 'Data operacji': '2024-10-29' }),
			expect.objectContaining({ Kwota: '3 500,00 PLN' })
		]);
		expect(doc.notes).toEqual(['Saldo końcowe 3 562,60 PLN']);
	});

	it('finds a value under its name’s line, a cell and a note', () => {
		const at = (s: string) => LABELLED.indexOf(s);
		expect(pathAt(LABELLED, at('PLN;\n'), 'csv')).toEqual(['Waluta']);
		expect(pathAt(LABELLED, at('PRZELEW'), 'csv')).toEqual([
			'rows',
			1,
			'Opis operacji'
		]);
		expect(pathAt(LABELLED, at('#Saldo końcowe'), 'csv')).toEqual(['notes', 0]);
	});
});

// A qPCR instrument's results: `* Name = value` details, then the table under `[Results]`, tab-separated.
const RUN = [
	'* Block Type = 96-Well 0.2-mL Block',
	'* Passive Reference = ROX',
	'* Stage/ Cycle where Ct Calculated = Stage 2, Step 2',
	'',
	'[Results]',
	'Well\tWell Position\tSample Name\tCT',
	'1\tA1\tSTD-7\t15.234',
	'2\tA2\tSTD-7\t15.344',
	''
].join('\n');

describe('a CSV of `* Name = value` details and a `[Section]` over its table', () => {
	const doc = parseResponse(RUN, 'run.txt.csv').value as Record<
		string,
		unknown
	>;

	it('reads the details whole and the rows under the section’s name', () => {
		expect(doc['Stage/ Cycle where Ct Calculated']).toBe('Stage 2, Step 2');
		expect(doc['Passive Reference']).toBe('ROX');
		expect(doc.Results).toEqual([
			{ Well: 1, 'Well Position': 'A1', 'Sample Name': 'STD-7', CT: 15.234 },
			{ Well: 2, 'Well Position': 'A2', 'Sample Name': 'STD-7', CT: 15.344 }
		]);
	});

	it('finds a detail and a cell', () => {
		expect(pathAt(RUN, RUN.indexOf('ROX'), 'csv')).toEqual([
			'Passive Reference'
		]);
		const r = locate(RUN, ['Results', 1, 'CT'], 'csv')!;
		expect(RUN.slice(r.start, r.end)).toBe('15.344');
	});
});

describe('a CSV with details before its table', () => {
	it('reads a balance with its currency as a detail', () => {
		const doc = parseResponse(ACCOUNT, 'ing.csv').value as Record<
			string,
			unknown
		>;
		expect(doc.Saldo).toBe('616,69 EUR');
		expect(doc.Kontoname).toBe('Cash');
		expect(doc.rows).toHaveLength(2);
		const r = locate(ACCOUNT, ['rows', 1, 'Betrag'], 'csv')!;
		expect(ACCOUNT.slice(r.start, r.end)).toBe('-1.000,00');
	});

	it('keeps a table of three columns a table, its first rows no details', () => {
		const text =
			'name,amount,unit\nrice,2,kg\nmilk,1,l\n\nsalt,1,kg\noil,2,l\n';
		expect(parseResponse(text, 'a.csv').value).toHaveLength(4);
	});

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
					fields: 6,
					path: ['rows', 1]
				}
			]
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
