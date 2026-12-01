import { isPlainObject } from '../guards';

/**
 * GraphQL wraps every list in a "connection": `{ nodes: [...] }` or
 * `{ edges: [{ node, cursor }] }`, with `pageInfo` and `totalCount` alongside. The list is what
 * anyone wants to see, one level down from where it would be, so connections become their list.
 */
const CONNECTION_KEYS = new Set([
	'nodes',
	'edges',
	'pageInfo',
	'totalCount',
	'__typename'
]);

/** Returns the items of a connection, or undefined when `v` isn't one. */
export function connectionItems(v: unknown): unknown[] | undefined {
	if (!isPlainObject(v)) return undefined;
	const keys = Object.keys(v);
	if (!keys.length || !keys.every((k) => CONNECTION_KEYS.has(k)))
		return undefined;
	// Edges of anything but `{ node }` are a graph's own (`[from, to]` pairs), not a connection.
	const edges =
		Array.isArray(v.edges)
		&& v.edges.every((e) => isPlainObject(e) && 'node' in e);
	if ('edges' in v && !edges) return undefined;
	if (Array.isArray(v.nodes)) return v.nodes;
	if (edges) return (v.edges as { node: unknown }[]).map((e) => e.node);
	return undefined;
}

const GID = /^gid:\/\/[\w.-]+\/([\w.-]+)\/([^/?#\s]+)$/;

/** Splits `gid://shopify/Product/154079` into { type: 'Product', id: '154079' }. */
export function globalId(s: string): { type: string; id: string } | undefined {
	const m = GID.exec(s);
	return m ? { type: m[1], id: decodeURIComponent(m[2]) } : undefined;
}
