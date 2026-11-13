import { describe, expect, it } from 'vitest';
import { EACH } from '@arbitrary-ui/core/infer/hints';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { hintEdit } from './view-edits';

const c = columnKey('total');

describe('hintEdit', () => {
	it('writes nothing for an option the reader left alone, or set as the hints have it', () => {
		expect(hintEdit({}, ['orders'], 'pageSize', undefined, 50)).toEqual([]);
		expect(hintEdit({}, ['orders'], 'pageSize', 50, 50)).toEqual([]);
	});

	it('writes a choice on the table’s own path, a row index as every row', () => {
		expect(
			hintEdit({}, ['orders', 3, 'lines', EACH, c], 'width', 160, undefined)
		).toEqual([
			{
				pattern: '$.orders[].lines[].total',
				option: 'width',
				value: 160
			}
		]);
	});

	it('turning an option off takes it off every key that gives it here, and only those', () => {
		const hints = {
			'$.orders': { pageSize: 50 },
			'$.*': { pageSize: 10, sort: { by: c, dir: 'asc' as const } },
			'$.other': { pageSize: 5 }
		};
		expect(
			hintEdit(hints, ['orders'], 'pageSize', null, 50)
				.map((e) => e.pattern)
				.sort()
		).toEqual(['$.*', '$.orders']);
	});
});
