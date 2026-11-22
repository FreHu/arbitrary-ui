import { readFileSync } from 'node:fs';

type Snapshot = {
	snapshot: {
		meta: {
			node_fields: string[];
			node_types: [string[], ...unknown[]];
			edge_fields: string[];
			edge_types: [string[], ...unknown[]];
		};
		node_count: number;
	};
	nodes: Uint32Array;
	edges: Uint32Array;
	strings: string[];
};

/** Reads the unsigned integers of the JSON array that starts after `key`. */
function numbers(buf: Buffer, key: string, from: number) {
	let i = buf.indexOf(key, from) + key.length;
	let out = new Uint32Array(1 << 20);
	let n = 0;
	let v = -1;
	for (; ; i++) {
		const c = buf[i];
		if (c >= 48 && c <= 57) v = (v < 0 ? 0 : v * 10) + c - 48;
		else {
			if (v >= 0) {
				if (n === out.length) {
					const grown = new Uint32Array(n * 2);
					grown.set(out);
					out = grown;
				}
				out[n++] = v;
				v = -1;
			}
			if (c === 93) return { values: out.subarray(0, n), end: i };
		}
	}
}

/**
 * Reads a heap snapshot too big for one string: the header and strings through JSON.parse, the
 * node and edge arrays straight from the bytes.
 */
function readSnapshot(path: string): Snapshot {
	const buf = readFileSync(path);
	const nodesAt = buf.indexOf('"nodes":');
	const head = JSON.parse(
		`${buf.subarray(0, nodesAt).toString('utf8').replace(/,\s*$/, '')}}`
	) as Pick<Snapshot, 'snapshot'>;
	const nodes = numbers(buf, '"nodes":[', 0);
	const edges = numbers(buf, '"edges":[', nodes.end);
	const stringsAt = buf.lastIndexOf('"strings":');
	const { strings } = JSON.parse(
		`{${buf.subarray(stringsAt).toString('utf8')}`
	) as { strings: string[] };
	return {
		...head,
		nodes: nodes.values,
		edges: edges.values,
		strings
	};
}

const mb = (bytes: number) => (bytes / 1e6).toFixed(1).padStart(7);

/**
 * Prints what holds a V8 heap snapshot's memory: its own size per kind of object (what DevTools'
 * Summary calls shallow size), then the biggest objects by what they keep alive alone (retained
 * size, from the dominator tree), each with the path that holds it.
 */
export function summarizeSnapshot(path: string, top = 25) {
	const s = readSnapshot(path);
	const { meta } = s.snapshot;
	const NF = meta.node_fields.length;
	const EF = meta.edge_fields.length;
	const nType = meta.node_fields.indexOf('type');
	const nName = meta.node_fields.indexOf('name');
	const nSize = meta.node_fields.indexOf('self_size');
	const nEdges = meta.node_fields.indexOf('edge_count');
	const eType = meta.edge_fields.indexOf('type');
	const eName = meta.edge_fields.indexOf('name_or_index');
	const eTo = meta.edge_fields.indexOf('to_node');
	const nodeTypes = meta.node_types[0];
	const edgeTypes = meta.edge_types[0];
	const weak = edgeTypes.indexOf('weak');
	const shortcut = edgeTypes.indexOf('shortcut');
	const n = s.nodes.length / NF;

	const typeOf = (i: number) => nodeTypes[s.nodes[i * NF + nType]];
	const label = (i: number) => {
		const t = typeOf(i);
		const name = s.strings[s.nodes[i * NF + nName]];
		if (t === 'object' || t === 'native' || t === 'closure') return `${name}`;
		return `(${t})`;
	};
	const edgeLabel = (e: number) => {
		const t = edgeTypes[s.edges[e + eType]];
		const v = s.edges[e + eName];
		return t === 'element' || t === 'hidden' ? `[${v}]` : String(s.strings[v]);
	};

	const firstEdge = new Uint32Array(n + 1);
	for (let i = 0; i < n; i++)
		firstEdge[i + 1] = firstEdge[i] + s.nodes[i * NF + nEdges] * EF;
	const selfSize = (i: number) => s.nodes[i * NF + nSize];
	const total = Array.from({ length: n }, (_, i) => selfSize(i)).reduce(
		(a, b) => a + b,
		0
	);

	const byKind = new Map<string, { count: number; size: number }>();
	for (let i = 0; i < n; i++) {
		const k = label(i);
		const e = byKind.get(k) ?? { count: 0, size: 0 };
		e.count++;
		e.size += selfSize(i);
		byKind.set(k, e);
	}
	console.log(
		`\nheap ${mb(total)} MB in ${n.toLocaleString('en')} objects\n\nown size by kind:`
	);
	for (const [k, e] of [...byKind]
		.sort((a, b) => b[1].size - a[1].size)
		.slice(0, top))
		console.log(`${mb(e.size)} MB ${String(e.count).padStart(10)}×  ${k}`);

	// Dominators (Cooper, Harvey & Kennedy) over strong edges from node 0, the synthetic root.
	const strong = (e: number) => {
		const t = s.edges[e + eType];
		return t !== weak && t !== shortcut;
	};
	const order = new Int32Array(n).fill(-1);
	const post: number[] = [];
	const stack: number[] = [0];
	const cursor = new Uint32Array(n);
	order[0] = 0;
	for (let i = 0; i < n; i++) cursor[i] = firstEdge[i];
	while (stack.length) {
		const v = stack[stack.length - 1];
		if (cursor[v] < firstEdge[v + 1]) {
			const e = cursor[v];
			cursor[v] += EF;
			if (!strong(e)) continue;
			const w = s.edges[e + eTo] / NF;
			if (order[w] === -1) {
				order[w] = 0;
				stack.push(w);
			}
		} else {
			stack.pop();
			order[v] = post.length;
			post.push(v);
		}
	}
	const reached = (i: number) => order[i] !== -1;
	const preds: number[][] = Array.from({ length: n }, () => []);
	const predEdge = new Int32Array(n).fill(-1);
	for (let v = 0; v < n; v++) {
		if (!reached(v)) continue;
		for (let e = firstEdge[v]; e < firstEdge[v + 1]; e += EF) {
			if (!strong(e)) continue;
			const w = s.edges[e + eTo] / NF;
			preds[w].push(v);
			if (predEdge[w] === -1) predEdge[w] = e;
		}
	}
	const idom = new Int32Array(n).fill(-1);
	idom[0] = 0;
	const intersect = (a: number, b: number) => {
		while (a !== b) {
			while (order[a] < order[b]) a = idom[a];
			while (order[b] < order[a]) b = idom[b];
		}
		return a;
	};
	for (let changed = true; changed;) {
		changed = false;
		for (let k = post.length - 1; k >= 0; k--) {
			const v = post[k];
			if (v === 0) continue;
			let d = -1;
			for (const p of preds[v])
				if (idom[p] !== -1) d = d === -1 ? p : intersect(p, d);
			if (d !== -1 && idom[v] !== d) {
				idom[v] = d;
				changed = true;
			}
		}
	}
	const retained = new Float64Array(n);
	for (const v of post) {
		retained[v] += selfSize(v);
		if (v !== 0) retained[idom[v]] += retained[v];
	}

	// Path that holds a node: the edge from its first strong retainer, up the dominators.
	const pathTo = (v: number) => {
		const parts: string[] = [];
		for (let u = v, hops = 0; u !== 0 && hops < 8; u = idom[u], hops++) {
			const e = predEdge[u];
			const from = e === -1 ? -1 : preds[u][0];
			parts.unshift(
				`${from === -1 ? '' : label(from)}.${e === -1 ? '?' : edgeLabel(e)}`
			);
		}
		return parts.join(' → ');
	};
	const children = new Map<number, number[]>();
	for (let v = 1; v < n; v++)
		if (reached(v)) {
			const list = children.get(idom[v]) ?? [];
			list.push(v);
			children.set(idom[v], list);
		}
	// The biggest holders: walk down from the root into any child holding over 2% of the heap.
	console.log(
		`\nwhat keeps memory alive (retained size, over 2% of the heap):`
	);
	const walk = (v: number, depth: number) => {
		const kids = (children.get(v) ?? []).filter(
			(c) => retained[c] > total * 0.02
		);
		kids.sort((a, b) => retained[b] - retained[a]);
		for (const c of kids) {
			const own = (children.get(c) ?? []).length;
			console.log(
				`${mb(retained[c])} MB ${'  '.repeat(depth)}${label(c)} (${own.toLocaleString('en')} held)   ${depth === 0 ? pathTo(c) : edgeLabel(predEdge[c])}`
			);
			if (depth < 6) walk(c, depth + 1);
		}
	};
	walk(0, 0);

	// Objects reached along several paths are held by the root alone; group them by the edge that
	// first reaches them, indices folded, so a million rows held two ways show as one line.
	const shared = new Map<string, { count: number; size: number }>();
	const rootish = [...children.keys()].filter((v) => typeOf(v) === 'synthetic');
	for (const c of rootish.flatMap((r) => children.get(r) ?? [])) {
		if (typeOf(c) === 'synthetic') continue;
		const e = predEdge[c];
		if (e === -1) continue;
		const t = edgeTypes[s.edges[e + eType]];
		const via = t === 'element' || t === 'hidden' ? '[]' : edgeLabel(e);
		const k = `${label(preds[c][0])}.${via} → ${label(c)}`;
		const x = shared.get(k) ?? { count: 0, size: 0 };
		x.count++;
		x.size += retained[c];
		shared.set(k, x);
	}
	console.log(
		`\nheld along several paths, by the edge that first reaches them:`
	);
	for (const [k, e] of [...shared]
		.sort((a, b) => b[1].size - a[1].size)
		.slice(0, top))
		if (e.size > total * 0.005)
			console.log(`${mb(e.size)} MB ${String(e.count).padStart(10)}×  ${k}`);
}

if (import.meta.main && process.argv[2]) summarizeSnapshot(process.argv[2]);
