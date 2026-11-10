import { isMap, isScalar, isSeq, type Node } from 'yaml';
import type { Path } from './hints';
import { yamlDocs } from './locate';

/**
 * How the numbers among an object's or list's first `limit` entries are written in the text, by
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

const isDigitOrSign = (c: number) => (c >= 48 && c <= 57) || c === 45; // 0-9, -

/** Reads JSON, or JSONC (comments, trailing commas), a token at a time. */
class Scanner {
	i = 0;
	constructor(readonly s: string) {}

	/** Past spaces and comments. */
	space() {
		const s = this.s;
		for (;;) {
			const c = s.charCodeAt(this.i);
			if (c === 32 || c === 10 || c === 13 || c === 9) this.i++;
			else if (c === 47 && s.charCodeAt(this.i + 1) === 47) {
				const end = s.indexOf('\n', this.i);
				this.i = end < 0 ? s.length : end;
			} else if (c === 47 && s.charCodeAt(this.i + 1) === 42) {
				const end = s.indexOf('*/', this.i + 2);
				this.i = end < 0 ? s.length : end + 2;
			} else return;
		}
	}

	/** Past a string, the opening quote at `i`; its text as written, quotes included. */
	string(): string {
		const s = this.s;
		const start = this.i;
		for (this.i++; this.i < s.length; this.i++) {
			const c = s.charCodeAt(this.i);
			if (c === 92) this.i++;
			else if (c === 34) break;
		}
		this.i++;
		return s.slice(start, this.i);
	}

	/** Past a whole value; a number's or literal's text as written, else undefined. */
	value(): string | undefined {
		const s = this.s;
		const c = s.charCodeAt(this.i);
		if (c === 34) {
			this.string();
			return undefined;
		}
		if (c === 123 || c === 91) {
			// Brackets inside strings and comments don't count.
			let depth = 0;
			while (this.i < s.length) {
				this.space();
				const d = s.charCodeAt(this.i);
				if (d === 34) {
					this.string();
					continue;
				}
				this.i++;
				if (d === 123 || d === 91) depth++;
				else if (d === 125 || d === 93) {
					if (--depth === 0) return undefined;
				}
			}
			return undefined;
		}
		const start = this.i;
		while (this.i < s.length) {
			const d = s.charCodeAt(this.i);
			if (d === 44 || d === 125 || d === 93 || d === 47 || d <= 32) break;
			this.i++;
		}
		return s.slice(start, this.i);
	}

	/**
	 * The container at `i`'s entries, one at a time: `each` gets its key (an index in a list) and
	 * stops the walk by returning true, with `i` at the entry's value.
	 */
	entries(each: (key: string) => boolean): boolean {
		const s = this.s;
		const list = s.charCodeAt(this.i) === 91;
		this.i++;
		for (let index = 0; ; index++) {
			this.space();
			const c = s.charCodeAt(this.i);
			if (c === 125 || c === 93 || this.i >= s.length) return false;
			let key = String(index);
			if (!list) {
				if (c !== 34) return false;
				key = JSON.parse(this.string()) as string;
				this.space();
				if (s.charCodeAt(this.i) !== 58) return false;
				this.i++;
				this.space();
			}
			if (each(key)) return true;
			this.value();
			this.space();
			if (s.charCodeAt(this.i) === 44) this.i++;
		}
	}
}

function jsonSpellings(text: string, path: Path, limit: number) {
	const sc = new Scanner(text);
	sc.space();
	for (const segment of path) {
		const c = text.charCodeAt(sc.i);
		if (c !== 123 && c !== 91) return undefined;
		// The last of duplicate keys is the one JSON.parse keeps.
		let found = -1;
		const want = String(segment);
		const from = sc.i;
		sc.entries((key) => {
			if (key === want) found = sc.i;
			// A list's item is found by position: no need to read on past it.
			return found >= 0 && text.charCodeAt(from) === 91;
		});
		if (found < 0) return undefined;
		sc.i = found;
	}
	const c = text.charCodeAt(sc.i);
	if (c !== 123 && c !== 91) return undefined;
	const out = new Map<string, string>();
	let n = 0;
	sc.entries((key) => {
		if (n++ >= limit) return true;
		if (isDigitOrSign(text.charCodeAt(sc.i))) {
			const written = sc.value();
			if (written !== undefined) out.set(key, written);
			// Back to the value's start: entries() reads past it.
			sc.i -= written?.length ?? 0;
		}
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
