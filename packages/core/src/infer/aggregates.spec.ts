import { describe, expect, it } from 'vitest';
import { aggregatesFor, columnKind, columnText, toTsv } from './table';
import { cols, EN_UTC, labels, rowsOf } from './testing';
import { columnKey } from './shape';
import { formatValue } from './values';

const kindFor = (key: string, value: unknown) =>
	columnKind(formatValue(key, value, undefined, EN_UTC).kind);

describe('aggregates by column kind', () => {
	it('measures get every total; dates earliest and latest; the rest only counts', () => {
		expect(kindFor('amount', 12.5)).toBe('measure');
		expect(kindFor('createdAt', '2026-03-01T10:00:00Z')).toBe('date');
		expect(kindFor('status', 'paid')).toBe('other');
		expect(kindFor('id', 100075)).toBe('other');
		expect(aggregatesFor('measure')).toContain('sum');
		expect(aggregatesFor('date')).toEqual(['count', 'distinct', 'min', 'max']);
		expect(aggregatesFor('other')).toEqual(['count', 'distinct']);
	});
});

describe('clipboard column', () => {
	it('one column, empty cells left out, joined as asked', () => {
		const rows = rowsOf([1001, null, 1003, ''].map((id) => ({ id })));
		expect(columnText(rows, columnKey('id'), '\n')).toBe('1001\n1003');
		expect(columnText(rows, columnKey('id'), ', ')).toBe('1001, 1003');
	});
});

describe('clipboard rows', () => {
	it('tab-separated with a header; a value with tabs or line breaks stays one cell', () => {
		const rows = [
			{
				key: 1,
				cells: {
					name: 'Ann\tNovak',
					note: 'two\nlines',
					n: 3
				}
			}
		];
		expect(
			toTsv(cols('name', 'note', 'n'), labels('Name', 'Note', 'N'), rows)
		).toBe('Name\tNote\tN\nAnn Novak\ttwo lines\t3\n');
	});
});
