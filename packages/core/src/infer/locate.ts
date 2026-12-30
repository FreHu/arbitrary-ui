import { getLocation, parseTree, type Node as JsonNode } from 'jsonc-parser';
import {
	isMap,
	isSeq,
	parseAllDocuments,
	type Document,
	type Node
} from 'yaml';
import {
	delimitedLayout,
	fieldIndex,
	fieldName,
	type LaidRow,
	type ReadOptions
} from './formats/csv';
import { sectionPathAt, sectionRow, sectionsOf } from './formats/csv-sections';
import {
	blockAt,
	blockPath,
	blocksOf,
	outerPath,
	readsAsOne
} from './formats/csv-blocks';
import {
	bracketedOf,
	bracketedPath,
	bracketedPathAt
} from './formats/csv-bracketed';
import { gridOf, gridPathAt, gridPlace, readsAsGrid } from './formats/csv-grid';
import { jsonLinesTree } from './formats/json-lines';
import { parseLog } from './formats/logs';
import { locateToken, tokenPathAt } from './formats/token';
import { fenceCode, markdownLayout } from './markdown';
import { memoLong } from './memo';
import { unaliased, yamlKeyName, yamlPairs } from './formats/yaml-keys';
import type { Path } from './aui';
import { locateXml, xmlPathAt } from './formats/xml';
import { locateToml, tomlPathAt } from './formats/toml';

/** Holds offsets into the document's text, end exclusive. */
export interface TextRange {
	start: number;
	end: number;
}

export type TextFormat =
	| 'json'
	| 'yaml'
	| 'toml'
	| 'csv'
	/** JSON lines, a record per line. In a markdown file's block they are a `log`, as any other log is. */
	| 'ndjson'
	| 'log'
	| 'markdown'
	| 'xml'
	| 'jwt';

/** Names the formats laid out as JSON, a JSON lines text as the list of its records. */
export type JsonFormat = 'json' | 'ndjson';

/** Tells whether values of `format` are written as JSON. */
export const isJson = (format: TextFormat): format is JsonFormat =>
	format === 'json' || format === 'ndjson';

/** Tells whether a text of `format` reads as a log's rows, JSON lines among them. */
export const isLog = (format: TextFormat) =>
	format === 'log' || format === 'ndjson';

/**
 * Says how a text was read where its format leaves a choice, so a place is found, and a changed text read
 * again, as the reading found it: whether a CSV's first line is its header, its columns of versions and of
 * lists, how it writes numbers and dates (the aui file's options, cellReading).
 */
export type TextReading = Omit<ReadOptions, 'missing'>;

/**
 * Remembers the YAML text last asked about, parsed: a cursor moving through unchanged text walks the same
 * documents rather than parsing a megabyte again on each move (~850 ms, locate.bench.ts).
 */
const parseYaml = (text: string) => parseAllDocuments(text);
let lastYaml: { text: string; docs: ReturnType<typeof parseYaml> } | undefined;
export function yamlDocs(text: string) {
	if (lastYaml?.text !== text) lastYaml = { text, docs: parseYaml(text) };
	return lastYaml.docs;
}

/** Reads a log's rows, by where they sit in the text, once per text, as a cursor or many paths ask. */
const logRows = memoLong((text: string) => parseLog(text)?.ranges ?? []);

/**
 * Finds where a value sits in the text it was parsed from: its key and value for an object's field.
 * A path the text doesn't have all of (a computed column, JSON inside a string) lands on the
 * deepest part it does have. Positions are worked out only when asked, so parsing stays fast.
 */
export function locate(
	text: string,
	path: Path,
	format: TextFormat = 'json',
	reading: TextReading = {}
): TextRange | undefined {
	if (format === 'markdown') return locateMarkdown(text, path);
	if (format === 'xml') return locateXml(text, path);
	if (format === 'csv') return locateDelimited(text, path, reading.header);
	if (format === 'log') return logRows(text)[Number(path[0])];
	if (format === 'jwt') return locateToken(text, path);
	if (format === 'toml') return locateToml(text, path);
	if (format === 'ndjson')
		return path.length ? locateRecord(text, path) : undefined;
	return format === 'yaml' ? locateYaml(text, path) : locateJson(text, path);
}

const shifted = (r: TextRange, by: number): TextRange => ({
	start: r.start + by,
	end: r.end + by
});
const holds = (r: TextRange, offset: number) =>
	offset >= r.start && offset <= r.end;

/**
 * Finds a markdown file's part by its `MarkdownDoc` path: a front matter field, a text block's element
 * (`['blocks', 2, 'text', 1]`, as the rendered text numbers them), a table's row or its cell.
 */
function locateMarkdown(text: string, path: Path): TextRange | undefined {
	const layout = markdownLayout(text);
	if (path[0] === 'frontMatter') {
		const front = layout.frontMatter;
		if (!front || !layout.frontMatterFormat) return front;
		const inside = text.slice(front.start, front.end);
		const inner =
			layout.frontMatterFormat === 'toml'
				? locateToml(inside, path.slice(1))
				: locateYaml(inside, path.slice(1));
		return inner ? shifted(inner, front.start) : front;
	}
	if (path[0] !== 'blocks') return undefined;
	const block = layout.blocks[Number(path[1])];
	if (!block) return undefined;
	// A fence of data: the value inside its code, found as a file of its language would find it.
	const fence = path[2] === 'value' && fenceCode(text, Number(path[1]));
	if (fence) {
		const { code, format } = fence;
		const inner = locate(
			text.slice(code.start, code.end),
			path.slice(3),
			format
		);
		return inner ? shifted(inner, code.start) : block.range;
	}
	if (!block.rows) return block.parts?.[Number(path[3])] ?? block.range;
	// A table's rows sit under `rows`: `['blocks', 1, 'rows', 0, 'Name']`; its other parts (its
	// columns' `names`) are the table's.
	if (path.length > 2 && path[2] !== 'rows') return block.range;
	const row = block.rows[Number(path[3])];
	if (!row) return block.range;
	const column = path.length > 4 ? block.columns!.indexOf(String(path[4])) : -1;
	return (column < 0 ? undefined : tableCells(text, row)[column]) ?? row;
}

/**
 * Finds where the value at `path` alone is written: without its key, a string without its quotes, a
 * table's cell as written in it (its markup kept). Undefined where the text has no range of exactly
 * that value: a path it has only part of, TOML, XML, a log's field, a table whole. What writes over a
 * value (a mask) then takes the lines locate finds instead.
 */
export function valueRange(
	text: string,
	path: Path,
	format: TextFormat = 'json',
	reading: TextReading = {}
): TextRange | undefined {
	if (format === 'markdown') return markdownValueRange(text, path);
	let r: TextRange | undefined;
	if (format === 'json') r = exactJson(text, path);
	// A record is its fields, each changed by itself.
	else if (format === 'ndjson')
		r = path.length > 1 ? exactJson(text, path, format) : undefined;
	else if (format === 'yaml') r = exactYaml(text, path);
	else if (format === 'csv') return csvValueRanges(text, reading)(path);
	return r && unquoted(text, r);
}

/** Gives what finds valueRange's place of each of many values in one CSV, which decides once how the text reads. */
export function csvValueRanges(
	text: string,
	reading: TextReading = {}
): (path: Path) => TextRange | undefined {
	const placeOf = csvPlaces(text, reading.header);
	return (path) => {
		const place = placeOf(path);
		const r = place?.exact ? place.range : place?.value;
		return r && unquoted(text, r);
	};
}

/** Returns the range inside a quoted string's quotes, the range itself for any other value. */
function unquoted(text: string, r: TextRange): TextRange {
	const q = text[r.start];
	return (q === '"' || q === "'")
		&& r.end - r.start >= 2
		&& text[r.end - 1] === q
		? { start: r.start + 1, end: r.end - 1 }
		: r;
}

function markdownValueRange(text: string, path: Path): TextRange | undefined {
	const layout = markdownLayout(text);
	if (path[0] === 'frontMatter') {
		const front = layout.frontMatter;
		if (!front || layout.frontMatterFormat !== 'yaml') return undefined;
		const inner = valueRange(
			text.slice(front.start, front.end),
			path.slice(1),
			'yaml'
		);
		return inner && shifted(inner, front.start);
	}
	if (path[0] !== 'blocks') return undefined;
	const i = Number(path[1]);
	const block = layout.blocks[i];
	if (!block) return undefined;
	const fence = path[2] === 'value' && fenceCode(text, i);
	if (fence) {
		const { code, format } = fence;
		if (path.length === 3) return code;
		const inner = valueRange(
			text.slice(code.start, code.end),
			path.slice(3),
			format
		);
		return inner && shifted(inner, code.start);
	}
	if (!block.rows || path[2] !== 'rows' || path.length < 4) return undefined;
	const row = block.rows[Number(path[3])];
	if (!row || path.length === 4) return row;
	const column = block.columns!.indexOf(String(path[4]));
	return path.length === 5 && column >= 0
		? tableCells(text, row)[column]
		: undefined;
}

/** Finds a table row's cells, between its unescaped pipes, trimmed. */
export function tableCells(text: string, row: TextRange): TextRange[] {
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

/** Finds the path of the markdown file's part at `offset`: the deepest `locateMarkdown` finds by. */
function markdownPathAt(text: string, offset: number): Path {
	const layout = markdownLayout(text);
	const front = layout.frontMatter;
	if (front && holds(front, offset)) {
		if (!layout.frontMatterFormat) return ['frontMatter'];
		return [
			'frontMatter',
			...(layout.frontMatterFormat === 'toml' ? tomlPathAt : yamlPathAt)(
				text.slice(front.start, front.end),
				offset - front.start
			)
		];
	}
	const i = layout.blocks.findIndex((b) => holds(b.range, offset));
	if (i < 0) return [];
	const block = layout.blocks[i];
	const fence = fenceCode(text, i);
	if (fence && holds(fence.code, offset)) {
		const { code, format } = fence;
		return [
			'blocks',
			i,
			'value',
			...pathAt(text.slice(code.start, code.end), offset - code.start, format)
		];
	}
	if (block.rows) {
		const row = block.rows.findIndex((r) => holds(r, offset));
		return row < 0 ? ['blocks', i, 'rows'] : ['blocks', i, 'rows', row];
	}
	const part = block.parts?.findIndex((p) => holds(p, offset)) ?? -1;
	return part < 0 ? ['blocks', i, 'text'] : ['blocks', i, 'text', part];
}

/**
 * Remembers the CSV text last located in, read through at least `rows` data rows: read again only past what
 * it holds, twice as far each time, so many rows of one text cost one read, not one each.
 */
let lastCsv:
	| {
			text: string;
			header?: boolean;
			asked: number;
			layout: ReturnType<typeof delimitedLayout>;
	  }
	| undefined;
function delimitedRows(text: string, rows: number, header?: boolean) {
	const same = lastCsv?.text === text && lastCsv.header === header;
	const held =
		same
		&& (rows <= lastCsv!.asked || lastCsv!.layout.rows.length < lastCsv!.asked);
	if (!held) {
		const asked = Math.max(rows, same ? lastCsv!.asked * 2 : 0);
		lastCsv = {
			text,
			header,
			asked,
			layout: delimitedLayout(text, { rows: asked }, header)
		};
	}
	return lastCsv!.layout;
}

/**
 * Finds a CSV's row, or the field of it the path names; a column the header doesn't have (computed),
 * the row. With details before the table, a detail's line, or a row under the table's field; in a
 * statement keyed by section, a row of one of its tables (sectionsOf).
 */
const locateDelimited = (text: string, path: Path, header?: boolean) =>
	csvPlaces(text, header)(path)?.range;

/**
 * Gives what finds the places delimitedPlace finds in a file named as CSV, or the cells of its grid when it is no
 * table (readsAsGrid), as the reading reads it. Only the whole file: a table's text inside it reads as a
 * table whatever it holds.
 */
const csvPlaces = (
	text: string,
	header?: boolean
): ((path: Path) => CsvPlace | undefined) => {
	const grid = readsAsGrid(text) ? gridOf(text) : undefined;
	return (path) =>
		grid ? gridPlace(grid, path) : delimitedPlace(text, path, header);
};

/** Remembers the text of each part of a CSV: cut anew for every place, a long one is read through each time. */
const partTexts = new WeakMap<TextRange, string>();
function partText(text: string, part: TextRange): string {
	let own = partTexts.get(part);
	if (own === undefined)
		partTexts.set(part, (own = text.slice(part.start, part.end)));
	return own;
}

/**
 * Says where a path leads in a CSV, and whether that is the value alone (`exact`): a row asked for, or
 * its field. A detail's line holds its name too: `value` is its value's own place.
 */
interface CsvPlace {
	range: TextRange;
	exact: boolean;
	value?: TextRange;
}

/** Moves a place found in a part of the text to where that part starts. */
const placeShifted = (p: CsvPlace | undefined, by: number) =>
	p && {
		...p,
		range: shifted(p.range, by),
		value: p.value && shifted(p.value, by)
	};

/** Finds what locateDelimited finds, with the value's own place. */
function delimitedPlace(
	text: string,
	path: Path,
	header?: boolean
): CsvPlace | undefined {
	const sections = sectionsOf(text);
	if (sections) {
		const found = sectionRow(sections, path);
		return found && fieldPlace(found.row, found.names, found.rest);
	}
	const bracketed = bracketedOf(text);
	if (bracketed) {
		const at = bracketedPath(bracketed, path);
		if (!at || 'range' in at) return at;
		// A table section's text read as a CSV of its own, its places moved to the file's.
		const { section, inner } = at;
		const found = delimitedPlace(partText(text, section), inner, header);
		return placeShifted(found, section.start);
	}
	const blocks = blocksOf(text);
	if (blocks) {
		// A table's text read as a CSV of its own, its places moved to the file's.
		const at = blockPath(text, blocks, path);
		if (!at) return undefined;
		if ('title' in at) return { range: at.title, exact: true };
		const { block, inner } = at;
		const found = delimitedPlace(partText(text, block), inner, header);
		return placeShifted(found, block.start);
	}
	const { details, table, notes, notesKey, totals, totalsKey, ...first } =
		delimitedRows(text, 1, header);
	if (table !== undefined) {
		// A totals row: its line, or its field.
		if (totals && path[0] === totalsKey) {
			const row = totals[Number(path[1])];
			return row && fieldPlace(row, first.names, path.slice(2));
		}
		// The summary row: its line, or its field.
		if (first.summary && path[0] === first.summaryKey)
			return fieldPlace(first.summary, first.names, path.slice(1));
		// A note after the table: its line; the notes whole, from the first to the last.
		if (notes?.length && path[0] === notesKey) {
			const note = path.length > 1 ? notes[Number(path[1])] : undefined;
			if (path.length > 1 && !note) return undefined;
			return {
				range: note ?? { start: notes[0].start, end: notes.at(-1)!.end },
				exact: path.length === 2
			};
		}
		if (path[0] !== table) {
			const detail = details?.find((d) => d.name === String(path[0]));
			return (
				detail && {
					range: { start: detail.start, end: detail.end },
					exact: false,
					value: path.length === 1 ? detail.at : undefined
				}
			);
		}
		path = path.slice(1);
	}
	const index = Number(path[0]);
	const { rows, names } = delimitedRows(text, index + 1, header);
	const row = rows[index];
	return row && fieldPlace(row, names, path.slice(1));
}

/**
 * Finds the field of `row` that `rest` names (the path past the row), or the row: a column the header
 * doesn't have, or none asked for.
 */
function fieldPlace(
	row: LaidRow,
	names: string[],
	rest: Path
): { range: TextRange; exact: boolean } {
	const column = rest.length ? fieldIndex(names, String(rest[0])) : -1;
	const field = column < 0 ? undefined : row.fields[column];
	if (field) return { range: field, exact: rest.length === 1 };
	return {
		range: { start: row.start, end: row.end },
		exact: rest.length === 0
	};
}

/**
 * Finds the CSV row at `offset`; with details before the table, the detail whose line it's on, or the
 * row under the table's field; in a statement keyed by section, the row of one of its tables.
 */
function delimitedPathAt(text: string, offset: number, header?: boolean): Path {
	const sections = sectionsOf(text);
	if (sections) {
		const path = sectionPathAt(sections, offset);
		const found = path.length ? sectionRow(sections, path) : undefined;
		// A name's value is the whole path: its row holds nothing else to name.
		if (found?.record) return path;
		const name = found && fieldNameAt(found.names, found.row, offset);
		return name === undefined ? path : [...path, name];
	}
	const bracketed = bracketedOf(text);
	if (bracketed) {
		const at = bracketedPathAt(bracketed, offset);
		if (!('section' in at)) return at;
		const { section } = at;
		return [
			section.key,
			...delimitedPathAt(
				text.slice(section.start, section.end),
				at.offset,
				header
			)
		];
	}
	const blocks = blocksOf(text);
	if (blocks) {
		// A note before the first table: its line.
		const note = blocks[0].lead?.findIndex(
			(l) => offset >= l.start && offset <= l.end
		);
		if (note !== undefined && note >= 0) return ['notes', note];
		const block = blockAt(blocks, offset);
		if (!block) return [];
		if (offset < block.start)
			return readsAsOne(blocks) ? ['title'] : ['tables', block.key];
		const inner = delimitedPathAt(
			text.slice(block.start, block.end),
			offset - block.start,
			header
		);
		return outerPath(text, blocks, block, inner);
	}
	const layout = delimitedLayout(text, { offset }, header);
	const { rows, details, table, notes, notesKey, totals, totalsKey } = layout;
	const detail = details?.find((d) => offset >= d.start && offset <= d.end);
	if (detail) return [detail.name];
	const note = notes?.findIndex((n) => offset >= n.start && offset <= n.end);
	if (note !== undefined && note >= 0 && notesKey) return [notesKey, note];
	const { summary, summaryKey } = layout;
	if (
		summary
		&& summaryKey
		&& offset >= summary.start
		&& offset <= summary.end
	) {
		const name = fieldNameAt(layout.names, summary, offset);
		return name === undefined ? [summaryKey] : [summaryKey, name];
	}
	const total = totals?.findIndex((r) => offset >= r.start && offset <= r.end);
	if (total !== undefined && total >= 0 && totalsKey) {
		const name = fieldNameAt(layout.names, totals![total], offset);
		return name === undefined ? [totalsKey, total] : [totalsKey, total, name];
	}
	const row = rows.findIndex((r) => offset <= r.end);
	if (row < 0 || (table !== undefined && offset < rows[0].start)) return [];
	const path = [...(table === undefined ? [] : [table]), row];
	const name = fieldNameAt(layout.names, rows[row], offset);
	return name === undefined ? path : [...path, name];
}

/**
 * Finds the header's name for the field of `row` that `offset` is in, its delimiter after it
 * counting as its own: past the header's last column, the name its place gives it (fieldName). None
 * before the row starts (the header, a blank line).
 */
function fieldNameAt(
	names: string[],
	row: LaidRow,
	offset: number
): string | undefined {
	if (offset < row.start) return undefined;
	const field = row.fields.findIndex(
		(f) => offset >= f.start && offset <= f.end
	);
	return field < 0 ? undefined : fieldName(names, field);
}

/**
 * Finds the path of the value at `offset` in the text: the field whose key or value it's on; a
 * CSV's cell, or its row between cells.
 */
export function pathAt(
	text: string,
	offset: number,
	format: TextFormat = 'json',
	reading: TextReading = {}
): Path {
	if (format === 'markdown') return markdownPathAt(text, offset);
	if (format === 'xml') return xmlPathAt(text, offset);
	if (format === 'csv')
		return readsAsGrid(text)
			? gridPathAt(gridOf(text), offset)
			: delimitedPathAt(text, offset, reading.header);
	if (format === 'toml') return tomlPathAt(text, offset);
	if (format === 'jwt') return tokenPathAt(text, offset);
	if (format === 'log') {
		const row = logRows(text).findIndex((r) => offset <= r.end);
		return row < 0 ? [] : [row];
	}
	if (format === 'ndjson') return recordPathAt(text, offset);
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

/** Finds the path at `offset` in JSON lines: the record's number, then the path in its line. */
function recordPathAt(text: string, offset: number): Path {
	const records = jsonTree(text, 'ndjson')?.children;
	if (!records) return pathAt(text, offset, 'log');
	const row = records.findIndex((r) => offset <= r.offset + r.length);
	if (row < 0) return [];
	const { type, offset: start, length } = records[row];
	if (type !== 'object' || offset < start) return [row];
	return [
		row,
		...jsonPathAt(text.slice(start, start + length), offset - start)
	];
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
			path.push(yamlKeyName(pair.key));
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

/** Remembers the JSON text last located in, parsed: many paths in one text parse it once. */
let lastJson:
	| { text: string; format: JsonFormat; root: JsonNode | undefined }
	| undefined;
function jsonTree(text: string, format: JsonFormat = 'json') {
	if (lastJson?.text !== text || lastJson.format !== format)
		lastJson = {
			text,
			format,
			root:
				format === 'ndjson'
					? jsonLinesTree(text)
					: parseTree(text, [], {
							allowTrailingComma: true,
							disallowComments: false
						})
		};
	return lastJson.root;
}

/** Finds a record of JSON lines, or what is at `path` in it; its line alone where lines and records count differently. */
const locateRecord = (text: string, path: Path): TextRange | undefined =>
	locateJson(text, path, 'ndjson') ?? locate(text, path, 'log');

function locateJson(
	text: string,
	path: Path,
	format?: JsonFormat
): TextRange | undefined {
	const root = jsonTree(text, format);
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

/** Finds the child at `segment`, with the property (key and value) holding it in an object. */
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

/** Finds the entry a YAML map gives `key`, as reading the file does (yamlPairs). */
const yamlEntry = (map: Node | null | undefined, key: string, doc: Document) =>
	yamlPairs(map, doc).get(key);

/**
 * Lists the entries of the YAML map or list at `path`, by key or index, as reading the file gives them:
 * a merge key's fields among a map's own (yamlPairs). Undefined when the path holds neither.
 */
export function yamlEntriesAt(
	text: string,
	path: Path
): [string, unknown][] | undefined {
	const found = yamlDocAt(text, path);
	if (!found) return undefined;
	const node = unaliased(yamlNodeAt(text, path), found[0]);
	if (isMap(node))
		return [...yamlPairs(node, found[0])].map(([k, p]) => [
			k,
			unaliased(p.value, found[0])
		]);
	if (isSeq(node))
		return node.items.map((v, i) => [String(i), unaliased(v, found[0])]);
	return undefined;
}

/** Picks the document `path` is in, with the rest of the path: several documents read as a list of them. */
function yamlDocAt(text: string, path: Path): [Document, Path] | undefined {
	const docs = yamlDocs(text);
	if (!Array.isArray(docs) || !docs.length) return undefined;
	const several = docs.length > 1;
	const doc = several ? docs[Number(path[0])] : docs[0];
	return doc && [doc, several ? path.slice(1) : path];
}

function locateYaml(text: string, path: Path): TextRange | undefined {
	const found = yamlDocAt(text, path);
	if (!found?.[0].contents) return undefined;
	const [doc, rest] = found;
	let node = doc.contents as Node;
	let start = node.range?.[0];
	for (const segment of rest) {
		// An alias's fields are written where its anchor is.
		const at = unaliased(node, doc) ?? node;
		if (isMap(at)) {
			const pair = yamlEntry(at, String(segment), doc);
			if (!pair || !pair.value) break;
			node = pair.value as Node;
			start = (pair.key as Node | null)?.range?.[0] ?? node.range?.[0];
		} else if (isSeq(at)) {
			const item = at.items[Number(segment)] as Node | undefined;
			if (!item) break;
			node = item;
			start = node.range?.[0];
		} else break;
	}
	if (!node.range || start === undefined) return undefined;
	return { start, end: node.range[1] };
}

/** Holds a value as written in the text, and the language to color it in (`highlight.ts`). */
export interface ValueSource {
	text: string;
	language: string;
	/** Says which line of the text it starts on, from 1: its lines are numbered as the file's. */
	line: number;
}

/**
 * Finds the value at `path` as written in the text: comments, order and spacing kept, without its key,
 * its lines indented from its own. Undefined where the text doesn't hold exactly that value (a
 * path it has only part of, a computed column, an XML or log document).
 */
export function sourceOf(
	text: string,
	path: Path,
	format: TextFormat = 'json'
): ValueSource | undefined {
	const found = exactRange(text, path, format);
	if (!found) return undefined;
	const [range, language] = found;
	return {
		text: outdented(text, range),
		language,
		line: lineAt(text, range.start)
	};
}

/** Lists where each line of `text` starts: `[0]` and the offset after each `\n`. */
export function lineStarts(text: string): number[] {
	const starts = [0];
	for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1))
		starts.push(i + 1);
	return starts;
}

/** Counts which line of `text` the character at `offset` is on, from 1. */
function lineAt(text: string, offset: number): number {
	let line = 1;
	for (
		let i = text.indexOf('\n');
		i !== -1 && i < offset;
		i = text.indexOf('\n', i + 1)
	)
		line++;
	return line;
}

function exactRange(
	text: string,
	path: Path,
	format: TextFormat
): [TextRange, string] | undefined {
	if (format === 'json') {
		const r = exactJson(text, path);
		return r && [r, 'json'];
	}
	if (format === 'yaml') {
		const r = exactYaml(text, path);
		return r && [r, 'yaml'];
	}
	if (format === 'csv')
		return path.length ? undefined : [{ start: 0, end: text.length }, 'csv'];
	if (format !== 'markdown') return undefined;
	const layout = markdownLayout(text);
	const front = layout.frontMatter;
	// TOML front matter has no exact range of its own (locateToml spans its key's lines).
	if (
		path[0] === 'frontMatter'
		&& front
		&& layout.frontMatterFormat === 'yaml'
	) {
		const r = exactYaml(text.slice(front.start, front.end), path.slice(1));
		return r && [shifted(r, front.start), 'yaml'];
	}
	// A fence of data is its code, a value in it found as a file of its language finds it:
	// `['blocks', 1, 'value', 'amount']`.
	const fence =
		path[0] === 'blocks'
		&& path[2] === 'value'
		&& fenceCode(text, Number(path[1]));
	if (fence) {
		const { code, format: inner } = fence;
		if (path.length === 3) return [code, inner];
		const r = exactRange(
			text.slice(code.start, code.end),
			path.slice(3),
			inner
		);
		return r && [shifted(r[0], code.start), r[1]];
	}
	// A table is its rows: `['blocks', 1, 'rows']`.
	const block =
		path[0] === 'blocks' ? layout.blocks[Number(path[1])] : undefined;
	return block?.rows && path.length === 3 && path[2] === 'rows'
		? [block.range, 'md']
		: undefined;
}

/** Finds the JSON value at `path` in the text's tree; undefined where the text hasn't all of the path. */
export function jsonNodeAt(
	text: string,
	path: Path,
	format?: JsonFormat
): JsonNode | undefined {
	let node = jsonTree(text, format);
	for (const segment of path) node &&= jsonChild(node, segment)?.[0];
	return node;
}

function exactJson(
	text: string,
	path: Path,
	format?: JsonFormat
): TextRange | undefined {
	const node = jsonNodeAt(text, path, format);
	return node && { start: node.offset, end: node.offset + node.length };
}

/** Finds the YAML node at `path`; several documents read as a list of them, the first segment picking one. */
export function yamlNodeAt(text: string, path: Path): Node | null | undefined {
	const found = yamlDocAt(text, path);
	if (!found) return undefined;
	const [doc, rest] = found;
	let node = doc.contents as Node | null | undefined;
	for (const segment of rest) {
		node = unaliased(node, doc);
		if (isMap(node))
			node = yamlEntry(node, String(segment), doc)?.value as
				| Node
				| null
				| undefined;
		else if (isSeq(node))
			node = node.items[Number(segment)] as Node | undefined;
		else return undefined;
	}
	return node;
}

function exactYaml(text: string, path: Path): TextRange | undefined {
	if (!path.length && yamlDocs(text).length > 1)
		return { start: 0, end: text.length };
	const node = yamlNodeAt(text, path);
	return node?.range ? { start: node.range[0], end: node.range[1] } : undefined;
}

/**
 * Returns the range's text with the lines after its first moved left by the first line's indentation,
 * as the value would be written on its own; trailing blank space dropped.
 */
function outdented(text: string, { start, end }: TextRange): string {
	const lineStart = text.lastIndexOf('\n', start - 1) + 1;
	const indent = /^[ \t]*/.exec(text.slice(lineStart, start))![0].length;
	return text
		.slice(start, end)
		.trimEnd()
		.split('\n')
		.map((line, i) =>
			i ? line.slice(Math.min(/^[ \t]*/.exec(line)![0].length, indent)) : line
		)
		.join('\n');
}
