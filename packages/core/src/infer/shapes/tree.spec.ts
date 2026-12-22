import { describe, expect, it } from 'vitest';
import { compareRules, type CompareRules } from '../compare';
import { KEY_COLUMN, pivotShape, type Row } from '../shape';
import { buildTree, visibleNodes, type TreeGroup, type TreeNode } from './tree';

const doc = {
	a: {
		openapi: '3.1',
		info: { title: 'Api', version: 'v1' },
		paths: {
			'/orders': {
				get: { summary: 'List', tags: ['x'] },
				post: { summary: 'Create' }
			},
			'/users.v2': { get: { summary: 'Users' } }
		}
	},
	b: {
		openapi: '3.1',
		info: { title: 'Api', version: 'v2' },
		paths: { '/orders': { get: { summary: 'List' } } }
	}
};

const shape = pivotShape(doc);
if (shape.kind !== 'table' || !shape.segments)
	throw new Error('expected a pivot');
const segs = shape.segments;
const tree = buildTree(
	shape.rows,
	(r) => segs.get(String(r.key))!,
	(r) => r.cells.a !== r.cells.b
);
const outline = (nodes: TreeNode[]): unknown =>
	nodes.map((n) =>
		n.kind === 'leaf'
			? n.label.join(' › ')
			: { [n.label.join(' › ')]: outline(n.children) }
	);

describe('pivot lists', () => {
	const rowsOf = (o: Record<string, unknown>) =>
		Object.fromEntries(
			(pivotShape(o) as { rows: Row[] }).rows.map((r) => [r.key, r.cells])
		);

	it('matches list items by identity field, not position', () => {
		const rows = rowsOf({
			dev: { clients: [{ clientId: 'web', ttl: 1 }, { clientId: 'api' }] },
			prod: { clients: [{ clientId: 'api' }, { clientId: 'web', ttl: 2 }] }
		});
		expect(rows['clients.web.ttl']).toMatchObject({ dev: 1, prod: 2 });
		expect(rows['clients.api.clientId']).toMatchObject({
			dev: 'api',
			prod: 'api'
		});
	});
	it('an item one side lacks is missing there', () => {
		const rows = rowsOf({
			a: { roles: [{ name: 'x' }, { name: 'y' }] },
			b: { roles: [{ name: 'x' }] }
		});
		expect(rows['roles.y.name']).toEqual({
			[KEY_COLUMN]: 'roles.y.name',
			a: 'y'
		});
	});
	it('an empty object or list beside a filled one adds no row of its own', () => {
		const rows = rowsOf({
			a: { s: {}, l: [] },
			b: { s: { host: 'h' }, l: [{ id: 1 }] }
		});
		expect(Object.keys(rows)).toEqual(['s.host', 'l.1.id']);
		expect(Object.keys(rowsOf({ a: { s: {} }, b: { s: {} } }))).toEqual(['s']);
	});
	it('objects without an identity line up by position', () => {
		const rows = rowsOf({ a: { s: [{ url: 'x' }] }, b: { s: [{ url: 'y' }] } });
		expect(rows['s.0.url']).toMatchObject({ a: 'x', b: 'y' });
	});
	it('lists of values stay one value', () => {
		const rows = rowsOf({ a: { l: [{ name: 'x' }] }, b: { l: [1, 2] } });
		expect(Object.keys(rows)).toEqual(['l']);
	});
	it('says where each side holds a line’s value, by key, identity or position', () => {
		const placesOf = (o: Record<string, unknown>, rules?: CompareRules) =>
			Object.fromEntries(
				(pivotShape(o, 'differs', rules) as { places: Map<string, unknown> })
					.places
			);
		expect(
			placesOf({
				a: { k: { x: 1 }, roles: [{ name: 'p' }, { name: 'q', n: 1 }] },
				b: { roles: [{ name: 'q', n: 2 }], s: [{ url: 'u' }] }
			})
		).toMatchObject({
			'k.x': { a: ['a', 'k', 'x'] },
			'roles.q.n': { a: ['a', 'roles', 1, 'n'], b: ['b', 'roles', 0, 'n'] },
			's.0.url': { b: ['b', 's', 0, 'url'] }
		});
		// Matched in another order, items keep the place they have in their own list.
		const comparison = { compare: { unordered: true } };
		const unordered = compareRules({ $: comparison }, [], comparison, 1);
		const sorted = placesOf(
			{ a: { s: [{ url: 'z' }, { url: 'y' }] }, b: { s: [{ url: 'y' }] } },
			unordered
		);
		expect(sorted['s.y.url']).toEqual({
			a: ['a', 's', 1, 'url'],
			b: ['b', 's', 0, 'url']
		});
	});
});

describe('buildTree', () => {
	it('groups by segments, merging single-child chains', () => {
		expect(outline(tree)).toEqual([
			'openapi',
			{ info: ['title', 'version'] },
			{
				paths: [
					{ '/orders': [{ get: ['summary', 'tags'] }, 'post › summary'] },
					'/users.v2 › get › summary'
				]
			}
		]);
	});
	it('a key containing a dot stays one segment', () => {
		expect(segs.get('paths./users.v2.get.summary')).toEqual([
			'paths',
			'/users.v2',
			'get',
			'summary'
		]);
	});
	it('groups count their leaves and flagged leaves', () => {
		const paths = tree[2] as TreeGroup;
		expect([paths.size, paths.flagged]).toEqual([4, 3]);
		const info = tree[1] as TreeGroup;
		expect([info.size, info.flagged]).toEqual([2, 1]);
	});
	it('visible nodes follow open groups', () => {
		const closed = visibleNodes(tree, () => false).map((n) =>
			n.label.join(' › ')
		);
		expect(closed).toEqual(['openapi', 'info', 'paths']);
		const open = visibleNodes(tree, (g) => g.label[0] === 'info');
		expect(open.map((n) => n.label.join(' › '))).toEqual([
			'openapi',
			'info',
			'title',
			'version',
			'paths'
		]);
	});
	it('a key that is a value in one column and an object in another keeps both', () => {
		const t = buildTree(
			(pivotShape({ x: { a: 1 }, y: { a: { b: 2 } } }) as { rows: Row[] }).rows,
			(r) => String(r.key).split('.'),
			() => false
		);
		expect(outline(t)).toEqual([{ a: ['', 'b'] }]);
	});
	it('a row that stands for a group is that group, empty: a folder with nothing in it', () => {
		const rows = [
			'docs/a.md',
			'docs/empty/',
			'drafts/',
			'.scratch/claude/'
		].map((path, i): Row => ({ key: String(i), cells: { path } }));
		const path = (r: Row) => String(r.cells.path);
		const t = buildTree(
			rows,
			(r) => path(r).split('/').filter(Boolean),
			() => false,
			(r) => path(r).endsWith('/')
		);
		expect(outline(t)).toEqual([
			{ docs: ['a.md', { empty: [] }] },
			{ drafts: [] },
			{ '.scratch › claude': [] }
		]);
		expect((t[1] as TreeGroup).size).toBe(0);
	});
});
