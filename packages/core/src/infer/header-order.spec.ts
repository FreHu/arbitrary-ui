// A table read from a table's text shows its columns in the header's order, whichever cells are empty.
import { describe, expect, it } from 'vitest';
import { shapeView, viewsOf } from './views';
import { parseResponse } from './wire';

/** Gives the columns the table `text` holds shows. */
function columns(text: string, name: string) {
	const { value } = parseResponse(text, name);
	const at =
		value !== null && typeof value === 'object' && 'blocks' in value
			? (value.blocks as { rows: unknown }[])[0].rows
			: value;
	const { shape } = shapeView(
		viewsOf(at, { key: undefined, parent: undefined, fieldOptions: undefined })
	);
	return 'columns' in shape ? shape.columns : undefined;
}

describe('columns in the header’s order', () => {
	it.each([
		['the first row leaves one out', 'id,name,city\n1,,Oslo\n2,Bob,Brno\n'],
		['each row leaves another out', 'id,name,city\n1,,Oslo\n2,Bob,\n'],
		['no row fills one', 'id,name,city\n1,,Oslo\n2,,Brno\n'],
		['every cell is filled', 'id,name,city\n1,Ann,Oslo\n2,Bob,Brno\n']
	])('in a CSV, where %s', (_, text) => {
		expect(columns(text, 'a.csv')).toEqual(['id', 'name', 'city']);
	});

	it('in a CSV with a column for each year', () => {
		expect(
			columns('region,2025,2024\nNorth,1,2\nSouth,3,4\n', 'a.csv')
		).toEqual(['region', '2025', '2024']);
	});

	it('in a markdown table', () => {
		const table =
			'| id | name | city |\n| --- | --- | --- |\n| 1 |  | Oslo |\n| 2 | Bob | Brno |\n';
		expect(columns(table, 'a.md')).toEqual(['id', 'name', 'city']);
	});
});
