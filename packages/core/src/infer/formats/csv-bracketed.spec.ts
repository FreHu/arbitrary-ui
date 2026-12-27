import { describe, expect, it } from 'vitest';
import { editValue } from '../edit';
import { locate, pathAt } from '../locate';
import { parseResponse } from '../wire';

// A sequencer's sample sheet: every line padded with commas to the widest section.
const SHEET = [
	'[Header],,,',
	'Investigator Name,jdoe,,',
	'Date,11/16/2017,,',
	',,,',
	'[Reads],,,',
	'151,,,',
	'151,,,',
	',,,',
	'[Settings],,,',
	'BarcodeMismatches,2,,',
	',,,',
	'[Data],,,',
	'Sample_ID,Sample_Name,index,Sample_Project',
	'1823A,1823A-tissue,GAATCTGA,exp001',
	'1823B,1823B-tissue,AGCAGGAA,exp001',
	''
].join('\n');

describe('a CSV written in [Name] sections', () => {
	const doc = parseResponse(SHEET, 'SampleSheet.csv').value as Record<
		string,
		unknown
	>;

	it('reads each section as its lines are: a record, a list, a table', () => {
		expect(doc).toEqual({
			Header: { 'Investigator Name': 'jdoe', Date: '2017-11-16' },
			Reads: [151, 151],
			Settings: { BarcodeMismatches: 2 },
			Data: [
				{
					Sample_ID: '1823A',
					Sample_Name: '1823A-tissue',
					index: 'GAATCTGA',
					Sample_Project: 'exp001'
				},
				{
					Sample_ID: '1823B',
					Sample_Name: '1823B-tissue',
					index: 'AGCAGGAA',
					Sample_Project: 'exp001'
				}
			]
		});
	});

	it('keeps each section where a name written again would take another’s', () => {
		expect(
			parseResponse('[A]\nx,1\n[A]\nx,2\n[A 2]\nx,3\n', 'a.csv').value
		).toEqual({ A: { x: 1 }, 'A 3': { x: 2 }, 'A 2': { x: 3 } });
	});

	it('finds a value, a list’s item and a table’s cell, and the way back', () => {
		const at = (s: string) => SHEET.indexOf(s);
		const name = locate(SHEET, ['Header', 'Investigator Name'], 'csv')!;
		expect(SHEET.slice(name.start, name.end)).toBe('jdoe');
		expect(pathAt(SHEET, at('jdoe'), 'csv')).toEqual([
			'Header',
			'Investigator Name'
		]);
		expect(pathAt(SHEET, SHEET.lastIndexOf('151'), 'csv')).toEqual([
			'Reads',
			1
		]);
		const cell = locate(SHEET, ['Data', 1, 'index'], 'csv')!;
		expect(SHEET.slice(cell.start, cell.end)).toBe('AGCAGGAA');
		expect(pathAt(SHEET, at('AGCAGGAA'), 'csv')).toEqual(['Data', 1, 'index']);
		expect(pathAt(SHEET, at('[Settings]'), 'csv')).toEqual(['Settings']);
	});

	it('edits a setting in place', () => {
		// Named: unnamed text that opens with `[` reads as JSON.
		const edit = editValue(
			SHEET,
			['Settings', 'BarcodeMismatches'],
			'1',
			'csv',
			'SampleSheet.csv'
		);
		expect('text' in edit && edit.text).toContain('BarcodeMismatches,1,,\n');
	});

	it('reads one section as before: nothing to tell apart', () => {
		const text = '[Data]\nid,name\n1,Ann\n';
		expect(parseResponse(text, 'a.csv').value).not.toHaveProperty('Data');
	});
});
