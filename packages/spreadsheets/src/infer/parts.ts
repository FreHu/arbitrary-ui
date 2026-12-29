// Reads what a workbook's own XML says beyond its cells' values: what kind of sheet each is, what the sender
// hid, the errors its formulas left, and what lies on a sheet besides its cells. `read-excel-file` gives none of it.
import { localName } from '@arbitrary-ui/core/infer/formats/xml-formats';
import { parseTree, type Element } from '@arbitrary-ui/core/infer/formats/xml';
import type { LeftOutSheet } from '@arbitrary-ui/core/plugins';
import { strFromU8, unzipSync } from 'fflate';
import { letterIndex } from '@arbitrary-ui/core/infer/column-letters';
import { formulaText, shiftedFormula } from './formula-text';

const WORKBOOK = 'xl/workbook.xml';
const STYLES = 'xl/styles.xml';

/**
 * Lists the kinds of sheet that hold no table, by the last word of their relationship's type: a chart, a
 * dialog (ECMA-376 Part 1, §12.3), and Excel 4.0's macros (MS-OFFMACRO2, §2.2.1). A kind not listed is
 * read as a worksheet, so a sheet with data never goes missing in silence.
 */
const NO_TABLE: Readonly<Record<string, LeftOutSheet['kind']>> = {
	chartsheet: 'chart',
	dialogsheet: 'noTable',
	xlMacrosheet: 'noTable',
	xlIntlMacrosheet: 'noTable'
};

/** Describes a sheet as the workbook lists it. */
export interface ListedSheet {
	name: string;
	/** Says it holds no table, and what it is. */
	noTable?: LeftOutSheet['kind'];
	hidden: boolean;
	/** Holds its part's path in the ZIP; unset where the workbook names none. */
	path?: string;
}

/** Finds an attribute by its name without the prefix, which the file picks: `r:id`. */
const attribute = (el: Element, name: string) =>
	el.attributes.find(([key]) => localName(key) === name)?.[1];

/** Collects the elements called `name` anywhere under `el`. */
const elementsNamed = (el: Element, name: string): Element[] =>
	el.children.flatMap((c) =>
		localName(c.name) === name ? [c] : elementsNamed(c, name)
	);

/** Decodes `_x000D_` in a name, as the reader does (ECMA-376 Part 1, §22.9.2.19): sheets are asked for by name. */
const unescaped = (name: string) =>
	name.replace(/_x([\da-f]{4})_/gi, (_, hex: string) =>
		String.fromCharCode(parseInt(hex, 16))
	);

type Parts = Record<string, Uint8Array>;

/** Unzips the parts `wanted` names; none of a file that doesn't unzip, which the reader words better. */
function unzipped(bytes: Uint8Array, wanted: (name: string) => boolean): Parts {
	try {
		return unzipSync(bytes, { filter: ({ name }) => wanted(name) });
	} catch {
		return {};
	}
}

/** Gives the path of the part that lists what `path` relates to: `xl/_rels/workbook.xml.rels`. */
const relsOf = (path: string) => path.replace(/([^/]+)$/, '_rels/$1.rels');

interface Relation {
	/** Holds the last word of its type: `worksheet`, `drawing`, `comments`. */
	type: string;
	path: string;
}

/** Reads the relationships of the part at `path`, by their IDs, each target as a path in the ZIP. */
function relations(parts: Parts, path: string): Map<string, Relation> {
	const rels = parts[relsOf(path)];
	if (!rels) return new Map();
	const at = `zip:///${path}`;
	return new Map(
		elementsNamed(parseTree(strFromU8(rels)), 'Relationship').flatMap((r) => {
			const target = attribute(r, 'Target');
			if (target === undefined || attribute(r, 'TargetMode') === 'External')
				return [];
			return [
				[
					attribute(r, 'Id') ?? '',
					{
						type: attribute(r, 'Type')?.split('/').at(-1) ?? '',
						path: decodeURI(new URL(target, at).pathname).slice(1)
					}
				]
			];
		})
	);
}

/** Lists a workbook's sheets in its order; none where its parts don't say, which the reader reports. */
export function listSheets(bytes: Uint8Array): ListedSheet[] {
	const parts = unzipped(
		bytes,
		(name) => name === WORKBOOK || name === relsOf(WORKBOOK)
	);
	if (!(WORKBOOK in parts && relsOf(WORKBOOK) in parts)) return [];
	const rels = relations(parts, WORKBOOK);
	return elementsNamed(parseTree(strFromU8(parts[WORKBOOK])), 'sheet').map(
		(sheet) => {
			const rel = rels.get(attribute(sheet, 'id') ?? '');
			const noTable =
				rel && Object.hasOwn(NO_TABLE, rel.type)
					? NO_TABLE[rel.type]
					: undefined;
			return {
				name: unescaped(attribute(sheet, 'name') ?? ''),
				hidden: /hidden/i.test(attribute(sheet, 'state') ?? ''),
				...(noTable && { noTable }),
				...(rel && { path: rel.path })
			};
		}
	);
}

/** Counts what lies on a sheet besides its cells. */
export interface OnSheet {
	charts: number;
	/** Lists its pictures by the file each shows: a logo on every sheet is one. */
	pictures: string[];
	textBoxes: number;
	comments: number;
	pivots: number;
}

/** Holds what a sheet's own XML says beyond the values the reader gives. */
export interface SheetParts {
	/** Holds the sheet's XML, for rawCells. */
	xml: string;
	/** Lists the rows and columns the sender hid, from 0. */
	hiddenRows: ReadonlySet<number>;
	hiddenColumns: ReadonlySet<number>;
	/** Lists the error values its formulas left, as shown: `#REF!`. */
	errors: RawCell[];
	/** Lists the formulas saved without a result, as Excel shows them: `=B2*C2`. */
	formulas: RawCell[];
	on: OnSheet;
}

/** Holds one cell as its XML has it: its place from 0, its type and its value as text. */
export interface RawCell {
	row: number;
	column: number;
	type: string;
	value: string;
}

const count = (text: string, what: RegExp) => text.match(what)?.length ?? 0;

const attributeIn = (tag: string, name: string) =>
	new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

/** Holds a cell's place from 0, its tag's attributes, what it holds, and where it starts and ends in the XML. */
interface CellAt {
	row: number;
	column: number;
	tag: string;
	body: string;
	start: number;
	end: number;
}

/** Walks the cells of a sheet's XML. A cell or a row may leave its place out: it then follows the one before. */
function* cellsIn(xml: string): Generator<CellAt> {
	const tags =
		/<(?:\w+:)?(?:row(\s[^>]*)?>|c(\s[^>]*[^/])?>([\s\S]*?)<\/(?:\w+:)?c>|c(\s[^>]*)?\/>)/g;
	let row = -1;
	let column = -1;
	for (const m of xml.matchAll(tags)) {
		const [, rowTag, tag = m[4] ?? '', body] = m;
		if (rowTag !== undefined || /^<(?:\w+:)?row/.test(m[0])) {
			row = Number(attributeIn(rowTag ?? '', 'r') ?? row + 2) - 1;
			column = -1;
			continue;
		}
		const letters = /^[A-Z]+/.exec(attributeIn(tag, 'r') ?? '')?.[0];
		column = letters ? letterIndex(letters) : column + 1;
		const start = m.index;
		yield {
			row,
			column,
			tag,
			body: body ?? '',
			start,
			end: start + m[0].length
		};
	}
}

/**
 * Reads the cells of a sheet's XML that `wanted` picks by their tag. One without a value is left out, or has
 * `otherwise` for it.
 */
export function rawCells(
	xml: string,
	wanted: (tag: string, row: number, column: number) => boolean,
	otherwise?: string
): RawCell[] {
	const out: RawCell[] = [];
	for (const { row, column, tag, body } of cellsIn(xml)) {
		if (!wanted(tag, row, column)) continue;
		const value = valueIn(body) ?? otherwise;
		if (value !== undefined)
			out.push({ row, column, type: attributeIn(tag, 't') ?? 'n', value });
	}
	return out;
}

const ERROR = ' t="e"';

/** Stands for an error whose kind the file leaves out: a program that works out no formulas writes such cells. */
export const UNNAMED_ERROR = '#ERROR!';

/** Finds the end of a tag, a `>` inside its attributes aside. */
function tagEnd(xml: string, start: number): number {
	let quoted = false;
	for (let i = start; i < xml.length; i++) {
		if (xml[i] === '"') quoted = !quoted;
		else if (xml[i] === '>' && !quoted) return i;
	}
	return xml.length;
}

/** Gives the value a cell's XML holds, as text; undefined where it has none. A formula may hold a `>` of its own. */
const valueIn = (body: string): string | undefined =>
	/<(?:\w+:)?v(?:\s[^>]*)?>([^<]*)</.exec(body)?.[1];

/** Lists the cells that hold an error. A sheet has few or none, so they are looked for one by one. */
function errorCells(xml: string): RawCell[] {
	const out: RawCell[] = [];
	for (
		let at = xml.indexOf(ERROR);
		at >= 0;
		at = xml.indexOf(ERROR, at + ERROR.length)
	) {
		const start = xml.lastIndexOf('<', at);
		const end = tagEnd(xml, start);
		const place = /^([A-Z]+)(\d+)$/.exec(
			attributeIn(xml.slice(start, end), 'r') ?? ''
		);
		// One that leaves its place out takes a look at every cell before it.
		if (!place)
			return rawCells(xml, (tag) => tag.includes(ERROR), UNNAMED_ERROR);
		// What the cell holds ends with it: the next cell's value is none of its own.
		const name = /^[\w:]+/.exec(xml.slice(start + 1, end))![0];
		const close = xml.indexOf(`</${name}>`, end);
		const body = xml[end - 1] === '/' ? '' : xml.slice(end + 1, close);
		out.push({
			row: Number(place[2]) - 1,
			column: letterIndex(place[1]),
			type: 'e',
			value: valueIn(body) || UNNAMED_ERROR
		});
	}
	return out;
}

/** Matches a formula with no result after it: no `<v>`, or an empty one. */
const UNANSWERED =
	/(?:<\/(?:\w+:)?f|<(?:\w+:)?f(?:\s[^<>]*)?\/)>\s*(?:<\/(?:\w+:)?c>|<(?:\w+:)?v\s*(?:\/>|>\s*<\/))/;

/** Matches a cell's formula: its attributes, then its text. */
const FORMULA = /<(?:\w+:)?f(\s[^<>]*?)?(?:\/>|>([^<]*)<\/)/;

/** Gives the text of a cell's formula, its entities read. */
const formulaIn = (cell: string) =>
	parseTree(`<f>${FORMULA.exec(cell)?.[2] ?? ''}</f>`).text.join('');

/**
 * Lists the formulas without a saved result, which a program that works out none writes. `bytes` are the sheet's,
 * lined up with `xml`, one a character: a formula may name a sheet in any script. An empty text is a result, which
 * Excel says by the cell's type.
 */
function unansweredFormulas(xml: string, bytes: Uint8Array): RawCell[] {
	if (!UNANSWERED.test(xml)) return [];
	const out: RawCell[] = [];
	/** Holds each formula several cells share, by its number, and the cell it is written for. */
	const shared = new Map<string, Pick<RawCell, 'row' | 'column' | 'value'>>();
	for (const { row, column, tag, body, start, end } of cellsIn(xml)) {
		const [found, attributes = '', written] = FORMULA.exec(body) ?? [];
		if (found === undefined) continue;
		const type = attributeIn(tag, 't') ?? 'n';
		const answered =
			!!valueIn(body)
			|| type === 'e'
			|| (type === 'str' && /<(?:\w+:)?v\b/.test(body));
		const group =
			attributeIn(attributes, 't') === 'shared'
				? attributeIn(attributes, 'si')
				: undefined;
		if (answered && (group === undefined || !written)) continue;
		let value = '';
		if (written) {
			value = formulaIn(strFromU8(bytes.subarray(start, end)));
			if (group !== undefined) shared.set(group, { row, column, value });
		} else if (group !== undefined) {
			const of = shared.get(group);
			if (of)
				value = shiftedFormula(of.value, row - of.row, column - of.column);
		}
		if (!answered) out.push({ row, column, type, value: formulaText(value) });
	}
	return out;
}

/** Lists the hidden columns, whose elements each span several. */
function hiddenColumns(head: string): Set<number> {
	const out = new Set<number>();
	for (const [tag] of head.matchAll(/<(?:\w+:)?col\s[^>]*>/g)) {
		if (!/^(?:1|true)$/.test(attributeIn(tag, 'hidden') ?? '')) continue;
		const first = Number(attributeIn(tag, 'min'));
		// Excel hides all the empty columns to the right as one span of thousands.
		const last = Math.min(Number(attributeIn(tag, 'max')), first + 16_383);
		for (let c = first; c <= last; c++) out.add(c - 1);
	}
	return out;
}

/** Lists the hidden rows; those a filter hides are among them. */
function hiddenRows(xml: string): Set<number> {
	const out = new Set<number>();
	let row = -1;
	for (const [tag] of xml.matchAll(/<(?:\w+:)?row(?:\s[^>]*)?>/g)) {
		row = Number(attributeIn(tag, 'r') ?? row + 2) - 1;
		if (/^(?:1|true)$/.test(attributeIn(tag, 'hidden') ?? '')) out.add(row);
	}
	return out;
}

/** Holds the least height a line of text needs to be read, about 4 points, in the units of a drawing (EMU). */
const READABLE = 50_000;

/** Tells whether a shape is large enough to read its text in, and not hidden: add-ins keep notes of theirs in tiny ones. */
function isReadable(shape: string): boolean {
	if (/<xdr:cNvPr\s[^>]*\shidden="(?:1|true)"/.test(shape)) return false;
	const size = /<a:ext\s[^>]*>/.exec(
		shape.replace(/<a:extLst[\s\S]*?<\/a:extLst>/g, '')
	)?.[0];
	if (!size) return true;
	const [cx, cy] = ['cx', 'cy'].map((side) => Number(attributeIn(size, side)));
	return !(cx < READABLE || cy < READABLE);
}

/** Counts what a sheet's drawings and comments hold. */
function onSheet(parts: Parts, rels: Iterable<Relation>): OnSheet {
	const on: OnSheet = {
		charts: 0,
		pictures: [],
		textBoxes: 0,
		comments: 0,
		pivots: 0
	};
	for (const { type, path } of rels) {
		if (type === 'pivotTable') on.pivots++;
		const part = parts[path];
		if (!part) continue;
		const xml = strFromU8(part);
		if (type === 'comments')
			on.comments += count(xml, /<(?:\w+:)?comment[\s>]/g);
		if (type !== 'drawing') continue;
		// What a slicer or a new kind of chart shows in a version of Excel without them isn't on the sheet.
		const drawn = xml.replace(
			/<mc:Fallback(?:\s[^>]*)?>[\s\S]*?<\/mc:Fallback>/g,
			''
		);
		on.charts += count(drawn, /<(?:c|cx|\w+):chart\s/g);
		const media = relations(parts, path);
		for (const [, id] of drawn.matchAll(/<a:blip\s[^>]*?r:embed="([^"]*)"/g))
			on.pictures.push(media.get(id)?.path ?? id);
		// A shape with text in it: an arrow or a line alone says nothing.
		for (const [shape] of drawn.matchAll(/<xdr:sp[\s>][\s\S]*?<\/xdr:sp>/g))
			if (/<a:t>[^<]*[^\s<]/.test(shape) && isReadable(shape)) on.textBoxes++;
	}
	return on;
}

/**
 * Lists the number formats a workbook defines, by their numbers. The reader gives a cell under a number below 100 that
 * number alone, as if it always stood for the built-in format; Excel goes by what the file says (tried for each).
 */
function numberFormats(styles: Uint8Array | undefined): Map<number, string> {
	// Only the list itself: conditional formatting has formats of its own further down, under any number.
	const list =
		styles
		&& /<(?:\w+:)?numFmts[\s>][\s\S]*?<\/(?:\w+:)?numFmts>/.exec(
			strFromU8(styles)
		)?.[0];
	return new Map(
		list
			? elementsNamed(parseTree(list), 'numFmt').flatMap((el) => {
					const code = attribute(el, 'formatCode');
					return code === undefined
						? []
						: [[Number(attribute(el, 'numFmtId')), unescaped(code)]];
				})
			: []
	);
}

/** Holds what a workbook's XML says beyond the values the reader gives. */
export interface WorkbookParts {
	/** Holds an entry for each sheet asked for. */
	sheets: SheetParts[];
	/** Holds the codes of the number formats the file defines itself, by their numbers. */
	formats: ReadonlyMap<number, string>;
	/** Says its dates count from 1904, as Excel's on a Mac once did. */
	from1904: boolean;
}

/** Reads what the XML of a workbook and its `sheets` says beyond their values. */
export function readSheetParts(
	bytes: Uint8Array,
	sheets: readonly ListedSheet[]
): WorkbookParts {
	const own = new Set([
		WORKBOOK,
		STYLES,
		...sheets.flatMap((s) => (s.path ? [s.path, relsOf(s.path)] : []))
	]);
	const parts = unzipped(bytes, (name) => own.has(name));
	const rels = sheets.map((s) => [
		...(s.path
			? relations(parts, s.path)
			: new Map<string, Relation>()
		).values()
	]);
	const lying = new Set(
		rels
			.flat()
			.flatMap(({ type, path }) =>
				type === 'drawing' || type === 'comments' ? [path, relsOf(path)] : []
			)
	);
	const drawn = lying.size ? unzipped(bytes, (name) => lying.has(name)) : {};
	// Read as one byte a character: what is looked for here is plain ASCII, and a sheet can be 200 MB.
	const latin = new TextDecoder('latin1');
	const read = sheets.map((s, i): SheetParts => {
		const part = s.path === undefined ? undefined : parts[s.path];
		const xml = part ? latin.decode(part) : '';
		const data = xml.search(/<(?:\w+:)?sheetData/);
		const hides = xml.includes(' hidden="');
		return {
			xml,
			hiddenRows: hides ? hiddenRows(xml) : new Set(),
			hiddenColumns: hides
				? hiddenColumns(xml.slice(0, Math.max(data, 0)))
				: new Set(),
			errors: errorCells(xml),
			formulas: part ? unansweredFormulas(xml, part) : [],
			on: onSheet(drawn, rels[i])
		};
	});
	const workbook = WORKBOOK in parts ? strFromU8(parts[WORKBOOK]) : '';
	return {
		sheets: read,
		formats: numberFormats(parts[STYLES]),
		from1904: /\sdate1904="(?:1|true)"/.test(workbook)
	};
}
