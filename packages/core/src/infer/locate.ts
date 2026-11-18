import { getLocation, parseTree, type Node as JsonNode } from 'jsonc-parser';
import { isMap, isScalar, isSeq, parseAllDocuments, type Node } from 'yaml';
import { delimitedLayout, fieldRanges } from './csv';
import { parseLog } from './logs';
import { markdownLayout } from './markdown';
import { memoLong } from './memo';
import type { Path } from './hints';
import { locateXml, xmlPathAt } from './xml';

/** Offsets into the document's text, end exclusive. */
export interface TextRange {
	start: number;
	end: number;
}

/**
 * Where a value sits in the text it was parsed from: its key and value for an object's field.
 * A path the text doesn't have all of (a computed column, JSON inside a string) lands on the
 * deepest part it does have. Positions are worked out only when asked, so parsing stays fast.
 */
export type TextFormat = 'json' | 'yaml' | 'csv' | 'log' | 'markdown' | 'xml';

/**
 * The YAML text last asked about, parsed: a cursor moving through unchanged text walks the same
 * documents rather than parsing a megabyte again on each move (~850 ms, locate.bench.ts).
 */
const parseYaml = (text: string) => parseAllDocuments(text);
let lastYaml: { text: string; docs: ReturnType<typeof parseYaml> } | undefined;
export function yamlDocs(text: string) {
	if (lastYaml?.text !== text) lastYaml = { text, docs: parseYaml(text) };
	return lastYaml.docs;
}

/** A log's rows, by where they sit in the text: read once per text, as a cursor or many paths ask. */
const logRows = memoLong((text: string) => parseLog(text)?.ranges ?? []);

export function locate(
	text: string,
	path: Path,
	format: TextFormat = 'json'
): TextRange | undefined {
	if (format === 'markdown') return locateMarkdown(text, path);
	if (format === 'xml') return locateXml(text, path);
	if (format === 'csv') return locateDelimited(text, path);
	if (format === 'log') return logRows(text)[Number(path[0])];
	return format === 'yaml' ? locateYaml(text, path) : locateJson(text, path);
}

const shifted = (r: TextRange, by: number): TextRange => ({
	start: r.start + by,
	end: r.end + by
});
const holds = (r: TextRange, offset: number) =>
	offset >= r.start && offset <= r.end;

/**
 * A markdown file's part by its `MarkdownDoc` path: a front matter field, a text block's element
 * (`['blocks', 2, 'text', 1]`, as the rendered text numbers them), a table's row or its cell.
 */
function locateMarkdown(text: string, path: Path): TextRange | undefined {
	const layout = markdownLayout(text);
	if (path[0] === 'frontMatter') {
		const front = layout.frontMatter;
		if (!front) return undefined;
		const inner = locateYaml(text.slice(front.start, front.end), path.slice(1));
		return inner ? shifted(inner, front.start) : front;
	}
	if (path[0] !== 'blocks') return undefined;
	const block = layout.blocks[Number(path[1])];
	if (!block) return undefined;
	if (!block.rows) return block.parts?.[Number(path[3])] ?? block.range;
	// A table's rows sit under `rows`: `['blocks', 1, 'rows', 0, 'Name']`; its other parts (its
	// columns' `names`) are the table's.
	if (path.length > 2 && path[2] !== 'rows') return block.range;
	const row = block.rows[Number(path[3])];
	if (!row) return block.range;
	const column = path.length > 4 ? block.columns!.indexOf(String(path[4])) : -1;
	return (column < 0 ? undefined : tableCells(text, row)[column]) ?? row;
}

/** A table row's cells, between its unescaped pipes, trimmed. */
function tableCells(text: string, row: TextRange): TextRange[] {
	const cells: TextRange[] = [];
	let start = text[row.start] === '|' ? row.start + 1 : row.start;
	for (let i = start; i <= row.end; i++) {
		const c = text[i];
		if (c === '\\') i++;
		else if (c === '|' || i === row.end) {
			const raw = text.slice(start, i);
			const lead = raw.length - raw.trimStart().length;
			const cell = raw.trim();
			if (cell || c === '|')
				cells.push({ start: start + lead, end: start + lead + cell.length });
			start = i + 1;
		}
	}
	return cells;
}

/** The path of the markdown file's part at `offset`: the deepest `locateMarkdown` finds by. */
function markdownPathAt(text: string, offset: number): Path {
	const layout = markdownLayout(text);
	const front = layout.frontMatter;
	if (front && holds(front, offset))
		return [
			'frontMatter',
			...yamlPathAt(text.slice(front.start, front.end), offset - front.start)
		];
	const i = layout.blocks.findIndex((b) => holds(b.range, offset));
	if (i < 0) return [];
	const block = layout.blocks[i];
	if (block.rows) {
		const row = block.rows.findIndex((r) => holds(r, offset));
		return row < 0 ? ['blocks', i, 'rows'] : ['blocks', i, 'rows', row];
	}
	const part = block.parts?.findIndex((p) => holds(p, offset)) ?? -1;
	return part < 0 ? ['blocks', i, 'text'] : ['blocks', i, 'text', part];
}

/**
 * The CSV text last located in, read through at least `rows` data rows: read again only past what
 * it holds, twice as far each time, so many rows of one text cost one read, not one each.
 */
let lastCsv:
	| { text: string; asked: number; layout: ReturnType<typeof delimitedLayout> }
	| undefined;
function delimitedRows(text: string, rows: number) {
	const held =
		lastCsv?.text === text
		&& (rows <= lastCsv.asked || lastCsv.layout.rows.length < lastCsv.asked);
	if (!held) {
		const asked = Math.max(
			rows,
			lastCsv?.text === text ? lastCsv.asked * 2 : 0
		);
		lastCsv = {
			text,
			asked,
			layout: delimitedLayout(text, { rows: asked })
		};
	}
	return lastCsv!.layout;
}

/** A CSV's row, or the field of it the path names; a column the header doesn't have (computed), the row. */
function locateDelimited(text: string, path: Path): TextRange | undefined {
	const index = Number(path[0]);
	const { rows, names, delimiter } = delimitedRows(text, index + 1);
	const row = rows[index];
	const column = path.length > 1 ? names.indexOf(String(path[1])) : -1;
	if (!row || column < 0) return row;
	return fieldRanges(text, row, delimiter)[column] ?? row;
}

/** The path of the value at `offset` in the text: the field whose key or value it's on; a CSV's row. */
export function pathAt(
	text: string,
	offset: number,
	format: TextFormat = 'json'
): Path {
	if (format === 'markdown') return markdownPathAt(text, offset);
	if (format === 'xml') return xmlPathAt(text, offset);
	if (format === 'csv' || format === 'log') {
		const rows =
			format === 'csv' ? delimitedLayout(text, { offset }).rows : logRows(text);
		const row = rows.findIndex((r) => offset <= r.end);
		return row < 0 ? [] : [row];
	}
	return format === 'yaml'
		? yamlPathAt(text, offset)
		: jsonPathAt(text, offset);
}

/**
 * Between an object's fields (after a comma, at a line's end) the parser names a key not yet
 * written, `""`: the path is then the object's.
 */
function jsonPathAt(text: string, offset: number): Path {
	const at = getLocation(text, offset);
	return at.path.at(-1) === '' && !at.previousNode
		? at.path.slice(0, -1)
		: at.path;
}

function yamlPathAt(text: string, offset: number): Path {
	const docs = yamlDocs(text);
	if (!Array.isArray(docs) || !docs.length) return [];
	const path: (string | number)[] = [];
	let d = docs.findIndex(
		(doc) => doc.range[0] <= offset && offset <= doc.range[2]
	);
	if (d < 0) d = docs.length - 1;
	if (docs.length > 1) path.push(d);
	const within = (n: Node | null | undefined) =>
		!!n?.range && n.range[0] <= offset && offset <= n.range[1];
	let node: Node | null | undefined = docs[d].contents;
	for (;;) {
		if (isMap(node)) {
			const pair = node.items.find(
				(p) =>
					within(p.key as Node)
					|| within(p.value as Node)
					|| (!!(p.key as Node | null)?.range
						&& (p.key as Node).range![0] <= offset
						&& offset <= ((p.value as Node | null)?.range?.[0] ?? -1))
			);
			if (!pair) return path;
			path.push(String(isScalar(pair.key) ? pair.key.value : pair.key));
			if (!within(pair.value as Node)) return path;
			node = pair.value as Node;
		} else if (isSeq(node)) {
			const i = node.items.findIndex((item) => within(item as Node));
			if (i < 0) return path;
			path.push(i);
			node = node.items[i] as Node;
		} else return path;
	}
}

/** The JSON text last located in, parsed: many paths in one text parse it once. */
let lastJson: { text: string; root: JsonNode | undefined } | undefined;
function jsonTree(text: string) {
	if (lastJson?.text !== text)
		lastJson = {
			text,
			root: parseTree(text, [], {
				allowTrailingComma: true,
				disallowComments: false
			})
		};
	return lastJson.root;
}

function locateJson(text: string, path: Path): TextRange | undefined {
	const root = jsonTree(text);
	if (!root) return undefined;
	let node: JsonNode = root;
	let field: JsonNode | undefined;
	for (const segment of path) {
		const next = jsonChild(node, segment);
		if (!next) break;
		[node, field] = next;
	}
	const from = field ?? node;
	return { start: from.offset, end: node.offset + node.length };
}

/** The child at `segment`, with the property (key and value) holding it in an object. */
function jsonChild(
	node: JsonNode,
	segment: string | number
): [JsonNode, JsonNode | undefined] | undefined {
	if (node.type === 'object') {
		// The last one wins, as JSON.parse keeps the last of duplicate keys.
		const property = node.children?.findLast(
			(p) => p.children?.[0]?.value === String(segment)
		);
		const value = property?.children?.[1];
		return value && [value, property];
	}
	if (node.type === 'array') {
		const item = node.children?.[Number(segment)];
		return item && [item, undefined];
	}
	return undefined;
}

function locateYaml(text: string, path: Path): TextRange | undefined {
	const docs = yamlDocs(text);
	if (!Array.isArray(docs) || !docs.length) return undefined;
	// Several documents read as a list of them.
	const several = docs.length > 1;
	const doc = several ? docs[Number(path[0])] : docs[0];
	if (!doc?.contents) return undefined;
	let node: Node = doc.contents;
	let start = node.range?.[0];
	for (const segment of several ? path.slice(1) : path) {
		if (isMap(node)) {
			const pair = node.items.findLast(
				(p) => String(isScalar(p.key) ? p.key.value : p.key) === String(segment)
			);
			if (!pair || !pair.value) break;
			node = pair.value as Node;
			start = (pair.key as Node | null)?.range?.[0] ?? node.range?.[0];
		} else if (isSeq(node)) {
			const item = node.items[Number(segment)] as Node | undefined;
			if (!item) break;
			node = item;
			start = node.range?.[0];
		} else break;
	}
	if (!node.range || start === undefined) return undefined;
	return { start, end: node.range[1] };
}
