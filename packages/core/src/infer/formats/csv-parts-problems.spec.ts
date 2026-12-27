import { describe, expect, it } from 'vitest';
import { fileWarnings, toldBy } from '../../input/file-warnings';
import { valueAt } from '../guards';
import { locate } from '../locate';
import { parseResponse } from '../wire';

/** Reads a CSV, and gives each line its warnings name with the text its path leads to, as a click shows it. */
function told(text: string) {
	const read = parseResponse(text, 'data.csv');
	const p = read.csvProblems ?? {};
	const at = [
		...(p.strayQuotes ?? []),
		...(p.unclosedQuote ? [p.unclosedQuote] : []),
		...(p.longRows ?? []),
		...(p.otherSeparators ?? []),
		...(p.repeatedHeaders ?? []),
		...(p.noHeaderIn ?? [])
	].map(({ row, line, path = [row] }) => {
		const place = locate(text, path, 'csv')!;
		expect(valueAt(read.value, path)).toBeDefined();
		expect(text.slice(0, place.start).split('\n')).toHaveLength(line);
		return line;
	});
	return {
		kinds: Object.keys(p).sort(),
		at,
		lines: fileWarnings('f.csv', toldBy(read, {}))
	};
}

describe('what is out of place in a CSV of more than rows', () => {
	it('is told under a title line, by the line in the file', () => {
		const rows = '1,Ann,1.5\n2,Bob,2.5\n3,Cid,3.5\n4,Dee,4.5';
		const head = 'Trades\nid,name,amount\n';
		expect(told(`${head}${rows}\n5;Eve;5.5\n`)).toMatchObject({
			kinds: ['otherSeparators'],
			at: [7]
		});
		const { lines } = told(`${head}${rows},9\n`);
		expect(lines).toEqual([expect.stringMatching(/line 6 \(4 fields\)$/)]);
	});

	it('is told of each of several tables', () => {
		const text = [
			'Body',
			'day,weight,fat',
			'1,80,20,9',
			'2,81,21',
			'',
			'Activities',
			'day,steps',
			'1,"5" "x"',
			'2,600,7'
		].join('\n');
		expect(told(text)).toMatchObject({
			kinds: ['longRows', 'strayQuotes'],
			at: [8, 3, 9]
		});
	});

	it('is told of sections in brackets, their lines of a name and a value too', () => {
		const text = [
			'[Header]',
			'Date,2024-01-01',
			'Name,"x" "y"',
			'[Data]',
			'id,name,index',
			'1,a,ACG',
			'2,b,ACT,9'
		].join('\n');
		expect(told(text)).toMatchObject({
			kinds: ['longRows', 'strayQuotes'],
			at: [3, 7]
		});
	});

	it('is told of a table in brackets read without a header, which leaves the others theirs', () => {
		const text = '[A]\nid,name,n\n1,a,5\n[B]\n1,2,3\n4,5,6\n7,8,9\n';
		expect(told(text)).toMatchObject({ kinds: ['noHeaderIn'], at: [5] });
	});

	it('is told of a statement keyed by section, whose extra fields show', () => {
		const text = [
			'Trades,Header,Symbol,Qty',
			'Trades,Data,AAPL,5,EXTRA',
			'Trades,Data,"MS" "FT",6',
			'Trades,Total,,11',
			'Fees,Header,Currency,Amount',
			'Fees,Data,USD,1,2'
		].join('\n');
		expect(told(text)).toMatchObject({
			kinds: ['longRows', 'strayQuotes'],
			at: [3, 2, 6]
		});
		expect(parseResponse(text, 'f.csv').value).toMatchObject({
			tables: { Trades: { rows: [{ 'column 3': 'EXTRA' }, {}] } }
		});
	});
});
