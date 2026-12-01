// A tree's group lines: their subtotals, and the order a sort by a totaled column gives them.
// tree-option.svelte.spec.ts shows them in a table.
import { describe, expect, it } from 'vitest';
import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
import {
	columnKey,
	type ColumnKey,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import type { Aggregate } from '@arbitrary-ui/core/infer/table';
import type { TreeGroup, TreeNode } from '@arbitrary-ui/core/infer/shapes/tree';
import {
	formatValue,
	type FormatOptions
} from '@arbitrary-ui/core/infer/values';
import type { ColumnModel } from './column-model.svelte';
import type { RenderSettings } from '../context';
import { RowView } from './row-view.svelte';

const FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };

const path = columnKey('path');

/**
 * Holds the rows of `data` as a table that totals the columns `aggregates` names, as a tree by its
 * `path` column, split at the slashes. Gives the column model only what the rows and totals read.
 */
function treeOf(
	data: Record<string, unknown>[],
	aggregates: Record<string, Aggregate>,
	o: { sort?: FieldOptions['sort']; pivot?: boolean } = {}
) {
	const rows: Row[] = data.map((cells, key) => ({ key, cells }));
	const columns = Object.keys(data[0]).map(columnKey);
	const cm: Partial<ColumnModel> = {
		rows,
		columns,
		available: columns,
		columnOptions: new Map<ColumnKey, FieldOptions>(),
		aggregateOf: (c: ColumnKey) => aggregates[c],
		kindOf: () => 'other',
		formatted: (c, v, cells) => formatValue(c, v, cells, FORMAT),
		mixedMoney: () => false,
		signed: () => undefined
	};
	const fieldOptions: FieldOptions = { tree: path, sort: o.sort };
	return new RowView({
		columns: cm as ColumnModel,
		fieldOptions: () => fieldOptions,
		pivot: () => (o.pivot ? 'differs' : false),
		segments: () => undefined,
		tree: () => ({
			column: path,
			segments: (r) => String(r.cells.path).split('/')
		}),
		compareRules: () => undefined,
		previous: () => undefined,
		onlyIn: () => undefined,
		settings: {
			format: FORMAT
		} as Partial<RenderSettings> as RenderSettings,
		count: (n) => String(n)
	});
}

const files = [
	{ path: 'docs/guide/setup.md', size: 10 },
	{ path: 'docs/guide/usage.md', size: 20 },
	{ path: 'docs/notes.md', size: 30 },
	{ path: 'README.md', size: 40 }
];

/** Finds the group labeled `label` anywhere in the tree. */
function groupIn(nodes: readonly TreeNode[], label: string): TreeGroup {
	for (const n of nodes) {
		if (n.kind !== 'group') continue;
		if (n.label.join('/') === label) return n;
		const below = n.children.length ? groupIn(n.children, label) : undefined;
		if (below) return below;
	}
	throw new Error(`no group ${label}`);
}

/** Lists the tree's lines in order, groups and rows by their label, every group open. */
const lines = (nodes: readonly TreeNode[]): string[] =>
	nodes.flatMap((n) => [
		n.label.join('/'),
		...(n.kind === 'group' ? lines(n.children) : [])
	]);

describe('a tree’s group lines', () => {
	it('total their own rows under each column the table totals', () => {
		const rv = treeOf(files, { size: 'sum' });
		const tree = rv.tree!;
		expect(rv.groupTotals(groupIn(tree, 'docs'))).toEqual([
			undefined,
			{ fn: 'sum', text: '60' }
		]);
		expect(rv.groupTotals(groupIn(tree, 'guide'))).toEqual([
			undefined,
			{ fn: 'sum', text: '30' }
		]);
	});

	it('total amounts in several currencies once per currency, and say so', () => {
		const rv = treeOf(
			[
				{ path: 'shop/a', amount: 900, currency: 'CZK' },
				{ path: 'shop/b', amount: 20, currency: 'EUR' },
				{ path: 'shop/c', amount: 30, currency: 'CZK' },
				{ path: 'other', amount: 1, currency: 'EUR' }
			],
			{ amount: 'sum' }
		);
		const [, total] = rv.groupTotals(groupIn(rv.tree!, 'shop'))!;
		expect(total?.perCurrency).toBe(true);
		expect(total?.text.replace(/\s+/g, ' ')).toBe('CZK 930.00 · €20.00');
	});

	it('total nothing where the table totals nothing, nor in a comparison', () => {
		const plain = treeOf(files, {});
		expect(plain.groupTotals(groupIn(plain.tree!, 'docs'))).toBeUndefined();
		const compared = treeOf(files, { size: 'sum' }, { pivot: true });
		expect(
			compared.groupTotals(groupIn(compared.tree!, 'docs'))
		).toBeUndefined();
	});
});

describe('the footer’s totals', () => {
	it('show a dash for a percentile without enough values, and say how many it needs', () => {
		const rv = treeOf(files, { size: 'p99' });
		expect(rv.totals).toEqual([
			undefined,
			{ fn: 'p99', text: '—', needs: { needed: 100, count: 4 } }
		]);
	});

	it('show a dash alone where there is nothing to total', () => {
		const rv = treeOf(
			files.map((f) => ({ ...f, size: null })),
			{ size: 'median' }
		);
		expect(rv.totals?.[1]).toEqual({ fn: 'median', text: '—' });
	});
});

describe('a tree sorted by a column it totals', () => {
	it('ranks each level’s groups by their totals beside its rows, ties as they came', () => {
		const rv = treeOf(
			files,
			{ size: 'sum' },
			{ sort: { by: columnKey('size'), dir: 'desc' } }
		);
		// docs (60) above README (40); in docs, notes.md (30) and guide (30) tie.
		expect(lines(rv.tree!)).toEqual([
			'docs',
			'notes.md',
			'guide',
			'usage.md',
			'setup.md',
			'README.md'
		]);
	});

	it('ranks them the other way ascending, empty values last', () => {
		const rv = treeOf(
			[...files, { path: 'docs/empty.md', size: null }],
			{ size: 'sum' },
			{ sort: { by: columnKey('size'), dir: 'asc' } }
		);
		expect(lines(rv.tree!)).toEqual([
			'README.md',
			'docs',
			'guide',
			'setup.md',
			'usage.md',
			'notes.md',
			'empty.md'
		]);
	});

	it('keeps groups by their first row when the column it sorts by has no total', () => {
		const rv = treeOf(
			files,
			{},
			{ sort: { by: columnKey('size'), dir: 'desc' } }
		);
		// Rows sorted by size: README 40 comes first, so its line leads.
		expect(lines(rv.tree!)[0]).toBe('README.md');
	});
});
