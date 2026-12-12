import { describe, expect, it } from 'vitest';
import { EACH } from '@arbitrary-ui/core/infer/aui';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { auiEdit } from './view-edits';

const c = columnKey('total');

describe('auiEdit', () => {
	it('writes nothing for an option the reader left alone, or set as the options have it', () => {
		expect(auiEdit({}, ['orders'], 'pageSize', undefined, 50)).toEqual([]);
		expect(auiEdit({}, ['orders'], 'pageSize', 50, 50)).toEqual([]);
	});

	it('writes a choice on the table’s own path, a row index as every row', () => {
		expect(
			auiEdit({}, ['orders', 3, 'lines', EACH, c], 'width', 160, undefined)
		).toEqual([
			{
				pattern: '$.orders[].lines[].total',
				option: 'width',
				value: 160
			}
		]);
	});

	it('turning an option off takes it off every key that gives it here, and only those', () => {
		const auiOptions = {
			'$.orders': { pageSize: 50 },
			'$.*': { pageSize: 10, sort: [{ by: c, dir: 'asc' as const }] },
			'$.other': { pageSize: 5 }
		};
		expect(
			auiEdit(auiOptions, ['orders'], 'pageSize', null, 50)
				.map((e) => e.pattern)
				.sort()
		).toEqual(['$.*', '$.orders']);
	});
});
