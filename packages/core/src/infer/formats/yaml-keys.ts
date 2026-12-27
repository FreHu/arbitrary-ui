import {
	isAlias,
	isMap,
	isScalar,
	isSeq,
	type Document,
	type Node,
	type Pair
} from 'yaml';

/**
 * Names the property a YAML map key gives its value, as toJS does: a null key as `''`, a merge key
 * (a symbol when read with `merge: true`) as `<<`, any other as its text.
 */
export function yamlKeyName(key: unknown): string {
	const v = isScalar(key) ? key.value : key;
	if (typeof v === 'symbol') return v.description ?? '';
	// eslint-disable-next-line @typescript-eslint/no-base-to-string -- a collection key's node writes itself as YAML
	return v === null ? '' : String(v);
}

/** Follows an alias (`*b`) to the node its anchor (`&b`) names; any other node stays itself. */
export function unaliased(
	node: unknown,
	doc: Document
): Node | null | undefined {
	return isAlias(node) ? node.resolve(doc) : (node as Node | null | undefined);
}

/** Tells whether a map's key merges another map into it: `<<`. */
export const isMergeKey = (key: unknown) => yamlKeyName(key) === '<<';

/**
 * Lists the entries a YAML map gives, by key, in the order reading the file puts them: its own, the last
 * of a key written twice winning, and those a merge key (`<<: *b`, `<<: [*a, *b]`) brings in, where
 * the map has no such key of its own and the first source listed wins.
 */
export function yamlPairs(
	map: Node | null | undefined,
	doc: Document,
	seen = new Set<Node>()
): Map<string, Pair> {
	const out = new Map<string, Pair>();
	if (!isMap(map) || seen.has(map)) return out;
	seen.add(map);
	const own = new Set(
		map.items.filter((p) => !isMergeKey(p.key)).map((p) => yamlKeyName(p.key))
	);
	for (const pair of map.items) {
		if (!isMergeKey(pair.key)) {
			out.set(yamlKeyName(pair.key), pair);
			continue;
		}
		const from = unaliased(pair.value, doc);
		for (const source of isSeq(from) ? from.items : [from])
			for (const [k, p] of yamlPairs(unaliased(source, doc), doc, seen))
				if (!own.has(k) && !out.has(k)) out.set(k, p);
	}
	return out;
}
