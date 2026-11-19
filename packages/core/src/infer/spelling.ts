import { createScanner, type JSONScanner, type SyntaxKind } from 'jsonc-parser';
import { Token } from './json-tokens';
import { isMap, isScalar, isSeq, type Node } from 'yaml';
import type { Path } from './hints';
import { yamlDocs } from './locate';

/**
 * Finds how the numbers among an object's or list's first `limit` entries are written in the text, by
 * key or index: `-0`, `1.0`, `1E5` and `0x1F` read as numbers that print otherwise. The text
 * is read only up to the entries asked for, so a list's first rows cost little however long it
 * is. Undefined when the path isn't an object or list in the text.
 */
export function numberSpellings(
	text: string,
	format: 'json' | 'yaml',
	path: Path,
	limit: number
): Map<string, string> | undefined {
	return format === 'yaml'
		? yamlSpellings(text, path, limit)
		: jsonSpellings(text, path, limit);
}

/** Moves past the value whose first token is current, to its last token: a container's closing bracket. */
function skipValue(sc: JSONScanner) {
	let token = sc.getToken();
	if (token !== Token.OpenBrace && token !== Token.OpenBracket) return;
	for (let depth = 1; depth > 0;) {
		token = sc.scan();
		if (token === Token.OpenBrace || token === Token.OpenBracket) depth++;
		else if (token === Token.CloseBrace || token === Token.CloseBracket)
			depth--;
		else if (token === Token.EOF) return;
	}
}

/**
 * Walks the entries of the container whose opening bracket is current, one at a time: `each` gets its
 * key (an index in a list), with the value's first token current, and stops the walk by
 * returning true.
 */
function entries(sc: JSONScanner, each: (key: string) => boolean) {
	const list = sc.getToken() === Token.OpenBracket;
	let token = sc.scan();
	for (let index = 0; ; index++) {
		if (
			token === Token.CloseBrace
			|| token === Token.CloseBracket
			|| token === Token.EOF
		)
			return;
		let key = String(index);
		if (!list) {
			if (token !== Token.String) return;
			key = sc.getTokenValue();
			if (sc.scan() !== Token.Colon) return;
			sc.scan();
		}
		if (each(key)) return;
		skipValue(sc);
		token = sc.scan();
		if (token === Token.Comma) token = sc.scan();
	}
}

const isContainer = (token: SyntaxKind) =>
	token === Token.OpenBrace || token === Token.OpenBracket;

function jsonSpellings(text: string, path: Path, limit: number) {
	const sc = createScanner(text, true);
	sc.scan();
	for (const segment of path) {
		const list = sc.getToken() === Token.OpenBracket;
		if (!list && sc.getToken() !== Token.OpenBrace) return undefined;
		// The last of duplicate keys is the one JSON.parse keeps.
		let found = -1;
		const want = String(segment);
		entries(sc, (key) => {
			if (key === want) found = sc.getTokenOffset();
			// A list's item is found by position: no need to read on past it.
			return found >= 0 && list;
		});
		if (found < 0) return undefined;
		sc.setPosition(found);
		sc.scan();
	}
	if (!isContainer(sc.getToken())) return undefined;
	const out = new Map<string, string>();
	let n = 0;
	entries(sc, (key) => {
		if (n++ >= limit) return true;
		if (sc.getToken() === Token.Number) out.set(key, sc.getTokenValue());
		return false;
	});
	return out;
}

function yamlSpellings(text: string, path: Path, limit: number) {
	const docs = yamlDocs(text);
	if (!docs.length) return undefined;
	const several = docs.length > 1;
	let node: Node | null | undefined = several
		? docs[Number(path[0])]?.contents
		: docs[0].contents;
	for (const segment of several ? path.slice(1) : path) {
		if (isMap(node))
			node = node.items.findLast(
				(p) => String(isScalar(p.key) ? p.key.value : p.key) === String(segment)
			)?.value as Node | null | undefined;
		else if (isSeq(node))
			node = node.items[Number(segment)] as Node | undefined;
		else return undefined;
	}
	if (!isMap(node) && !isSeq(node)) return undefined;
	const entries: [string, unknown][] = isMap(node)
		? node.items.map((p) => [
				String(isScalar(p.key) ? p.key.value : p.key),
				p.value
			])
		: node.items.map((v, i) => [String(i), v]);
	const out = new Map<string, string>();
	for (const [key, v] of entries.slice(0, limit)) {
		if (
			!isScalar(v)
			|| (typeof v.value !== 'number' && typeof v.value !== 'bigint')
		)
			continue;
		if (v.range) out.set(key, text.slice(v.range[0], v.range[1]).trim());
	}
	return out;
}
