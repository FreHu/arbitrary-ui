import { describe, expect, it } from 'vitest';
import { parseAui } from './aui';
import { setHere, unknownColumns } from './column-names';
import { columnKey, type Row } from './shape';

const rows: Row[] = [
	{
		key: 0,
		cells: {
			region: 'EU',
			amount: 10,
			when: '2024-01-05',
			customer: { name: 'Eva' },
			lines: [{ sku: 'a' }]
		}
	},
	{ key: 1, cells: { region: 'US', amount: 20, note: 'late' } }
];
const columns = ['region', 'amount', 'when', 'customer', 'lines', 'note'].map(
	columnKey
);
const unknown = (options: Record<string, unknown>, of = rows) =>
	unknownColumns(parseAui(JSON.stringify({ $: options }), 'en').auiOptions.$, {
		rows: of,
		own: columns,
		columns
	}).map(({ option, name, suggestion }) => [option, name, suggestion]);

describe('unknownColumns', () => {
	it.each([
		['groupBy', { groupBy: 'regoin' }, 'regoin', 'region'],
		['split', { split: 'regoin' }, 'regoin', 'region'],
		['tree', { tree: 'pth' }, 'pth', undefined],
		['weekHours', { weekHours: 'wen' }, 'wen', 'when'],
		['title', { title: 'nmae' }, 'nmae', 'note'],
		['badge', { badge: 'noet' }, 'noet', 'note'],
		['measure', { measure: 'amuont' }, 'amuont', 'amount'],
		[
			'measure',
			{ measure: { column: 'amuont', currency: 'EUR' } },
			'amuont',
			'amount'
		],
		['sort', { sort: [{ by: 'amuont' }] }, 'amuont', 'amount'],
		['columns', { columns: ['amuont', '...'] }, 'amuont', 'amount'],
		['scatter.x', { scatter: { x: 'wen', y: 'amount' } }, 'wen', 'when'],
		['scatter.y', { scatter: { x: 'when', y: 'amuont' } }, 'amuont', 'amount'],
		[
			'scatter.color',
			{ scatter: { x: 'when', y: 'amount', color: 'regoin' } },
			'regoin',
			'region'
		],
		['from', { view: 'graph', from: 'form', to: 'note' }, 'form', undefined],
		['to', { view: 'graph', from: 'note', to: 'regoin' }, 'regoin', 'region']
	])('finds that %s names no column', (option, options, name, close) => {
		expect(unknown(options)).toEqual([[option, name, close]]);
	});

	it('leaves alone a column only some items have, and the marks for the rest and for a count', () => {
		expect(
			unknown({ groupBy: 'note', measure: 'count', columns: ['note', '...'] })
		).toEqual([]);
	});

	it('looks inside a column for one read from there', () => {
		const known = [...columns, 'customer.name', 'customer.nme', 'lines[].skuu'];
		const { $ } = parseAui(
			'{"$":{"columns":["customer.name","customer.nme","lines[].skuu"]}}',
			'en'
		).auiOptions;
		expect(
			unknownColumns($, { rows, own: columns, columns: known.map(columnKey) })
		).toEqual([
			{ option: 'columns', name: 'customer.nme', suggestion: 'customer.name' },
			{ option: 'columns', name: 'lines[].skuu', suggestion: 'lines[].sku' }
		]);
	});

	it('says nothing of a table with no items', () => {
		expect(unknown({ groupBy: 'regoin' }, [])).toEqual([]);
	});
});

describe('setHere', () => {
	const own = {
		$: ['sort'],
		orders: ['groupBy'],
		'$.shops[].orders': ['tree'],
		'$.blocks[1].value': ['split']
	};
	it('gives the options a file sets for the one table at a path', () => {
		expect([...setHere(own, [])]).toEqual(['sort']);
		expect([...setHere(own, ['orders'])]).toEqual(['groupBy']);
		expect([...setHere(own, ['blocks', 1, 'value'])]).toEqual(['split']);
	});
	it('gives none for a table that is one of several', () => {
		expect([...setHere(own, ['shops', 0, 'orders'])]).toEqual([]);
	});
});
