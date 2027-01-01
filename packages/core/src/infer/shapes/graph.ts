// Reads a network in any of the JSON shapes graph tools write: d3 and NetworkX `{ nodes, links }`, JSON Graph
// Format, Cytoscape elements and graphology exports; or builds one from a table's rows (edgeTable).
import { keepWritten } from '../values/written-digits';
import type { Path } from '../aui';
import { EACH, isFiniteNumber, isPlainObject } from '../guards';
import { assignOwn, recordOf } from '../record';
import { titleOf } from '../shape';

export type NodeId = string | number;

export interface GraphNode {
	id: NodeId;
	label?: string;
	/** Holds where the data puts it; absent when the graph has to be laid out. */
	x?: number;
	y?: number;
	/** Holds what it is colored by: a group, community or club the data names. */
	group?: string | number;
	/** Holds the node's own fields, for the tooltip. */
	fields: Record<string, unknown>;
}

export interface Graph {
	nodes: GraphNode[];
	edges: [NodeId, NodeId][];
	/** Every node has a position, so no layout is needed. */
	placed: boolean;
	/** Holds where the field `group` came from is, in every node, to name it in the legend. */
	groupBy?: Path;
	/** Counts how many rows each edge stands for, when edges were merged from a table. */
	weights?: number[];
	/** Marks per edge, when merged from a table, that every row went from its first end to its second. */
	oneWay?: boolean[];
	/** Every node has at most one parent: edges point from child to parent. */
	tree?: boolean;
}

const NODE_LISTS = ['nodes', 'vertices'];
const EDGE_LISTS = ['edges', 'links'];
/** Lists field names that say which group a node belongs to, most explicit first. */
const GROUP_FIELDS = [
	'group',
	'community',
	'cluster',
	'club',
	'category',
	'class',
	'type'
];
const MIN_NODES = 2;

/** Lists the fields formats nest a node's or edge's own fields in. */
const NESTS = ['data', 'attributes', 'metadata'];

/** Finds a node's or edge's fields, wherever the format nests them: Cytoscape `data`, graphology `attributes`, JGF `metadata`. */
function fieldsOf(item: Record<string, unknown>): Record<string, unknown> {
	const out: Record<string, unknown> = { ...item };
	for (const nest of NESTS)
		if (isPlainObject(item[nest])) {
			delete out[nest];
			assignOwn(out, item[nest]);
			keepWritten(item[nest], out);
		}
	keepWritten(item, out);
	return out;
}

const isId = (v: unknown): v is NodeId =>
	typeof v === 'string' || isFiniteNumber(v);
const num = (v: unknown) => (isFiniteNumber(v) ? v : undefined);

/**
 * Finds the node and edge lists on the value itself, or one Cytoscape element list. A wrapper such as
 * JGF's `graph` or Cytoscape's `elements` isn't looked into: its content is found on its own, and
 * drawn once.
 */
function lists(value: unknown): { nodes: unknown; edges: unknown } | undefined {
	if (Array.isArray(value)) {
		// Cytoscape's flat form: every element says whether it is a node or an edge.
		if (
			!value.length
			|| !value.every(
				(e) => isPlainObject(e) && (e.group === 'nodes' || e.group === 'edges')
			)
		)
			return undefined;
		return {
			nodes: value.filter((e) => (e as { group: string }).group === 'nodes'),
			edges: value.filter((e) => (e as { group: string }).group === 'edges')
		};
	}
	if (!isPlainObject(value)) return undefined;
	const nodes = NODE_LISTS.map((k) => value[k]).find((v) => v !== undefined);
	const edges = EDGE_LISTS.map((k) => value[k]).find((v) => v !== undefined);
	return nodes === undefined || edges === undefined
		? undefined
		: { nodes, edges };
}

/** Reads nodes given as objects, or JGF's object keyed by id. */
function namedNodes(nodes: unknown): GraphNode[] | undefined {
	let entries: [NodeId | undefined, unknown][] = [];
	if (Array.isArray(nodes)) entries = nodes.map((n) => [undefined, n]);
	else if (isPlainObject(nodes)) entries = Object.entries(nodes);
	if (entries.length < MIN_NODES || !entries.every(([, n]) => isPlainObject(n)))
		return undefined;
	const indexed = entries.every(
		([key, n]) =>
			key === undefined
			&& !isId(fieldsOf(n as Record<string, unknown>).id)
			&& !isId((n as Record<string, unknown>).key)
	);
	return entries.map(([key, n], i) => {
		const item = n as Record<string, unknown>;
		const f = fieldsOf(item);
		const id = key ?? [f.id, item.key].find(isId);
		const position = isPlainObject(item.position) ? item.position : f;
		return {
			// d3 and Vega lists without ids refer to nodes by position.
			id: id ?? (indexed ? i : NaN),
			label: [f.label, f.name].find((v): v is string => typeof v === 'string'),
			x: num(position.x),
			y: num(position.y),
			fields: f
		};
	});
}

function edgeEnds(edges: unknown): [NodeId, NodeId][] | undefined {
	if (!Array.isArray(edges)) return undefined;
	const out: [NodeId, NodeId][] = [];
	for (const e of edges) {
		if (!isPlainObject(e)) return undefined;
		const f = fieldsOf(e);
		const from = f.source ?? f.from;
		const to = f.target ?? f.to;
		if (!isId(from) || !isId(to)) return undefined;
		out.push([from, to]);
	}
	return out;
}

/**
 * Finds the named group field most nodes carry, with more than one value and fewer than one per node.
 * Cytoscape's `group: "nodes"` on every element has one value, so it is passed over.
 */
function groupField(nodes: GraphNode[]): string | undefined {
	return GROUP_FIELDS.find((k) => {
		const values = nodes.map((n) => n.fields[k]).filter(isId);
		const distinct = new Set(values).size;
		return (
			values.length >= nodes.length / 2
			&& distinct > 1
			&& distinct < nodes.length
		);
	});
}

/** Finds where the nodes of the network `value` hold `field`: in every item of their list, or in what the format nests it in. */
function placeInNodes(value: unknown, nodes: unknown, field: string): Path {
	const list = isPlainObject(value)
		? NODE_LISTS.filter((k) => value[k] === nodes).slice(0, 1)
		: [];
	const items = Object.values(nodes as object) as Record<string, unknown>[];
	// What is nested goes over the node's own field of the same name, as in fieldsOf.
	const nest = NESTS.findLast((n) =>
		items.some((item) => {
			const inside = item[n];
			return isPlainObject(inside) && Object.hasOwn(inside, field);
		})
	);
	return [...list, EACH, ...(nest ? [nest] : []), field];
}

/**
 * Reads the value as a network: a node list and an edge list whose every end names a node. Positions
 * come from `x`/`y` or `position` when every node has them; otherwise the view lays it out.
 */
export function graphOf(value: unknown): Graph | undefined {
	const found = lists(value);
	if (!found) return undefined;
	const nodes = namedNodes(found.nodes);
	if (!nodes || nodes.some((n) => !isId(n.id) || Number.isNaN(n.id)))
		return undefined;
	const edges = edgeEnds(found.edges);
	if (!edges) return undefined;
	const ids = new Set(nodes.map((n) => n.id));
	if (
		ids.size !== nodes.length
		|| !edges.every(([a, b]) => ids.has(a) && ids.has(b))
	)
		return undefined;
	const field = groupField(nodes);
	if (field !== undefined)
		for (const n of nodes) {
			const g = n.fields[field];
			if (isId(g)) n.group = g;
		}
	return {
		nodes,
		edges,
		placed: nodes.every((n) => n.x !== undefined && n.y !== undefined),
		groupBy:
			field === undefined ? undefined : placeInNodes(value, found.nodes, field)
	};
}

type Rows = readonly { cells: Record<string, unknown> }[];

/** Turns a value into an id: by its text, since one column's `"8864"` names another's `8864`. */
const idText = (v: unknown) => (isId(v) && v !== '' ? String(v) : undefined);

/**
 * Turns a table whose rows each join two values, `from` and `to`, into a network of those values. Rows
 * between the same two values, either way round, merge into one edge weighted by their count;
 * an edge whose rows all went the same way is marked one-way.
 *
 * When no `from` value repeats, each row is a node pointing at its parent (`id` → `parentId`):
 * the graph is a tree, each node carries its row, and `title` names the field that labels it.
 */
export function edgeTable(
	rows: Rows,
	from: string,
	to: string,
	title?: string
): Graph | undefined {
	const index = new Map<string, number>();
	const nodes: GraphNode[] = [];
	const weight = new Map<string, number>();
	const ends = new Map<string, [NodeId, NodeId]>();
	/** Holds links with rows in both directions. */
	const twoWay = new Set<string>();
	const node = (id: string) => {
		if (!index.has(id)) {
			index.set(id, nodes.length);
			nodes.push({
				id,
				label: id,
				fields: {}
			});
		}
		return index.get(id)!;
	};
	const froms = new Set<string>();
	let tree = true;
	for (const r of rows) {
		const a = idText(r.cells[from]);
		const b = idText(r.cells[to]);
		if (a === undefined || b === undefined || a === b) continue;
		if (froms.has(a)) tree = false;
		froms.add(a);
		const ia = node(a);
		const ib = node(b);
		const key = ia < ib ? `${ia} ${ib}` : `${ib} ${ia}`;
		weight.set(key, (weight.get(key) ?? 0) + 1);
		const first = ends.get(key);
		if (!first) ends.set(key, [a, b]);
		else if (first[0] !== a) twoWay.add(key);
	}
	if (nodes.length < MIN_NODES) return undefined;
	if (tree) labelRows(rows, from, nodes, index, title);
	return {
		nodes,
		edges: [...ends.values()],
		weights: [...weight.values()],
		oneWay: [...ends.keys()].map((k) => !twoWay.has(k)),
		placed: false,
		tree
	};
}

/**
 * Each tree node gets its row and a label from it: the `title` field, or the field
 * a person would name it by. A field with one value throughout names no row apart.
 */
function labelRows(
	rows: Rows,
	from: string,
	nodes: GraphNode[],
	index: Map<string, number>,
	title?: string
) {
	const constant = new Set(
		Object.keys(rows[0]?.cells ?? {}).filter((k) =>
			rows.every((r) => r.cells[k] === rows[0].cells[k])
		)
	);
	for (const r of rows) {
		const i = index.get(idText(r.cells[from]) ?? '');
		if (i === undefined) continue;
		const keys = Object.keys(r.cells).filter((k) => !constant.has(k));
		const named = recordOf(keys, (j) => r.cells[keys[j]]);
		nodes[i].fields = r.cells;
		nodes[i].label = titleOf(named, title) ?? nodes[i].label;
	}
}

/**
 * Limits how many rows `pairedColumns` reads. A column menu asks it on every open, and reading
 * every value of every column of a million rows froze the page for ~9 s. Two columns that share
 * their values show it in the first rows already.
 */
export const PAIR_ROWS = 1000;

/** Reads a column's ids: the set of them, and whether no two rows share one. */
export function idsIn(
	rows: Rows,
	column: string
): { set: Set<string>; unique: boolean } {
	const set = new Set<string>();
	let count = 0;
	for (const r of rows) {
		const v = idText(r.cells[column]);
		if (v === undefined) continue;
		count++;
		set.add(v);
	}
	return { set, unique: set.size === count };
}

/** Below this share of shared values, two columns are unrelated. */
const MIN_OVERLAP = 0.5;

/**
 * Finds the two columns `column` makes a graph with, `from` first, when another column mostly shares
 * its values. Two columns that both repeat their values join values of one kind, as `origin`
 * does `destination`. A column of unique ids and one whose values are mostly among them make a
 * tree, as `id` and `parentId` do, `from` being the ids. Anything else is unrelated: a column
 * of unique values beside another would make each row its own island.
 *
 * It reads the first PAIR_ROWS rows only. On a table that small the answer is exact; on a bigger
 * one a pair those rows show is offered, though the rest wasn't read.
 */
export function pairedColumns(
	rows: Rows,
	column: string,
	columns: readonly string[]
): { ends: [from: string, to: string]; tree: boolean } | undefined {
	const read = rows.length > PAIR_ROWS ? rows.slice(0, PAIR_ROWS) : rows;
	const valuesOf = (c: string) => idsIn(read, c);
	const mine = valuesOf(column);
	if (mine.set.size < MIN_NODES) return undefined;
	let best: { ends: [string, string]; tree: boolean } | undefined;
	let bestShare = MIN_OVERLAP;
	for (const c of columns) {
		if (c === column) continue;
		const theirs = valuesOf(c);
		if (theirs.set.size < MIN_NODES || (mine.unique && theirs.unique)) continue;
		let shared = 0;
		for (const v of mine.set) if (theirs.set.has(v)) shared++;
		// A tree's parents are measured against the ids; a network's two columns against the smaller.
		let against = Math.min(mine.set.size, theirs.set.size);
		if (mine.unique) against = theirs.set.size;
		else if (theirs.unique) against = mine.set.size;
		const share = shared / against;
		if (share > bestShare) {
			best = {
				ends: theirs.unique ? [c, column] : [column, c],
				tree: mine.unique || theirs.unique
			};
			bestShare = share;
		}
	}
	return best;
}
