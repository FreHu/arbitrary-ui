// Writes a data file's text again, with the fields the options add to its tables written in (see
// added-fields.ts), in the file's own format where that can be written: JSON, YAML, CSV and TSV,
// JSON lines. A CSV's and a JSON-lines file's own cells are kept as written.
import { fileTypeOf } from '../plugins';
import {
	everyItem,
	withAddedFields,
	withFields,
	type AddedFields,
	type FormulaOutcome
} from './added-fields';
import {
	withoutFields,
	type DropOptions,
	type DroppedFields
} from './drop-fields';
import { delimitedCells, headerNames, widenedHead } from './formats/csv';
import { delimitedField } from './formats/csv-field';
import { isPlainObject } from './guards';
import { cellReading, EACH, type AuiOptions, type Path } from './aui';
import { namesWrittenAsIs } from './keys';
import {
	namesSomething,
	writingOf,
	type SourceOptions
} from './source-strings';
import { dayOrderIn, sourceReader, sourceText } from './values/source-locale';
import { dayWrittenAs } from './values/written-as';
import type { TextFormat, TextReading } from './locate';
import type { LogFormat } from './formats/logs';
import { asInFile, parseJson, stringify } from './json';
import { logItems } from './formats/logs';
import { isMarkdownName } from './markdown';
import { readAsShown } from './shown-table';
import { valueText } from './table';
import { moneyOf } from './values/money';
import {
	keepingSpellings,
	keepWritten,
	spellingAt
} from './values/written-digits';
import { maskedCells } from './masked-text';
import { parseResponse, readingOf, type Parsed } from './wire';
import { stringifyYaml, yamlDocumentCount } from './formats/yaml';

export type CopyFormat = 'json' | 'yaml' | 'csv' | 'ndjson';

/** Names what the copy can't carry over from the file. */
export type CopyLoss =
	/** Marks JSONC's or YAML's comments; YAML's anchors and quoting too. */
	| 'comments'
	/** The file's own format can't be written: the copy is JSON or JSON lines. */
	| 'format';

export interface DataCopy {
	text: string;
	format: CopyFormat;
	/** Gives the copy's file name: the original's stem, `.with-fields`, its extension, or the format's where it has none. */
	name: string;
	/** Lists the tables that gained fields; none, and the copy holds the data as it was (unless `dropped` has entries). */
	added: AddedFields[];
	/** Lists the tables that lost fields. */
	dropped: DroppedFields[];
	/** Tells how each `compute` formula went: the copy holds `null` where one failed. */
	formulas: FormulaOutcome[];
	/** Says the names to drop or keep had nothing to be checked against, as the data holds no item. */
	unchecked?: true;
	lost: CopyLoss[];
}

/** A markdown file's or a plugin's text file's value has no tables to add fields to. */
export const canCopyWithAddedFields = (name: string) =>
	!isMarkdownName(name) && !fileTypeOf(name);

/**
 * Says which other format the copy of a data file is written in (copyWithAddedFields), by what reading it
 * found, so a host can say so before it makes one. Undefined where the copy keeps the file's format.
 */
export function copiedAs({
	format,
	log,
	value
}: {
	format: TextFormat;
	log?: LogFormat;
	value: unknown;
}): 'json' | 'ndjson' | undefined {
	if (format === 'xml' || format === 'toml' || format === 'jwt') return 'json';
	if (format === 'log') return log === 'json' ? undefined : 'ndjson';
	// Several tables read as one object, which a CSV can't be written from.
	if (format === 'csv') return Array.isArray(value) ? undefined : 'json';
	return undefined;
}

/**
 * Reads `text` as the app reads a file named `name` and returns it again as text with the columns `options` add
 * written into the rows as real fields (see withAddedFields), and any `dropOpts` columns removed.
 * Numbers keep the spelling the file gives them (`1.50`), where the copy's format has it.
 * Undefined for a file it can't copy (canCopyWithAddedFields). Throws as parseResponse does on text it can't read.
 */
export function copyWithAddedFields(
	text: string,
	name: string,
	auiOptions: AuiOptions,
	under?: AuiOptions,
	dropOpts?: DropOptions
): DataCopy | undefined {
	if (!canCopyWithAddedFields(name)) return undefined;
	return keepingSpellings(() =>
		copyOf(text, name, auiOptions, under, dropOpts)
	);
}

function copyOf(
	text: string,
	name: string,
	auiOptions: AuiOptions,
	under?: AuiOptions,
	dropOpts?: DropOptions
): DataCopy {
	const cells = [under ?? {}, auiOptions].map(cellReading);
	const source: SourceOptions = {
		sourceLocale: cells.findLast((c) => c.sourceLocale !== undefined)
			?.sourceLocale,
		decimalMarks: Object.assign({}, ...cells.map((c) => c.decimalMarks))
	};
	const parsed = parseResponse(text, name, {
		versions: cells.flatMap((c) => c.versions),
		lists: Object.assign({}, ...cells.map((c) => c.lists)),
		...source
	});
	const items = logItems(name, parsed.value);
	const read =
		items === parsed.value
			? items
			: // Masked by the one line's own paths first.
				[readAsShown(parsed.value, auiOptions, under).doc];
	const withAdded = withAddedFields(read, auiOptions, under);
	const { formulas } = withAdded;
	const { value, added, dropped, unchecked } = without(
		withAdded,
		dropOpts,
		[auiOptions, under],
		parsed.csv ? sameHeading(text) : undefined
	);
	const ext = /\.[^.]+$/.exec(name)?.[0] ?? '';
	const stem = ext ? name.slice(0, -ext.length) : name;
	const copy = (
		format: CopyFormat,
		out: string,
		lost: CopyLoss[] = [],
		extension = ext
	): DataCopy => ({
		text: out,
		format,
		name: `${stem}.with-fields${extension || `.${format}`}`,
		added,
		dropped,
		formulas,
		...(unchecked && { unchecked }),
		lost
	});
	const eol = text.endsWith('\n') ? '\n' : '';

	if (parsed.csv) {
		const out = delimitedCopy(text, parsed, value, added, dropped, source);
		if (out !== undefined) return copy('csv', out);
	}
	if (parsed.log) {
		const own = parsed.log === 'json';
		return copy(
			'ndjson',
			jsonLines(text, parsed, value, added, dropped) + eol,
			own ? [] : ['format'],
			own ? ext : '.ndjson'
		);
	}
	// Not one line of JSON lines after all: one object over several lines.
	const whole = read === items ? value : (value as unknown[])[0];
	if (parsed.yaml) {
		const documents = yamlDocumentCount(text) > 1;
		const comments = !!parsed.comments || /^\s*#/m.test(text);
		return copy(
			'yaml',
			stringifyYaml(whole, documents),
			comments ? ['comments'] : []
		);
	}
	// Guarded or chunked JSON, a CSV whose rows the app read as something else, XML, TOML, and text
	// read as text, which has no columns to add.
	if (
		parsed.unwrapped
		|| parsed.csv
		|| parsed.xml
		|| parsed.toml
		|| typeof parsed.value === 'string'
	)
		return copy('json', `${spelledJson(whole, 2)}\n`, ['format'], '.json');
	return copy(
		'json',
		spelledJson(whole, jsonIndent(text)) + eol,
		isJsonc(text) ? ['comments'] : []
	);
}

/**
 * Writes `value` in the format of `text`, which read as `parsed`: `value` is that with some values replaced,
 * masked ones. A CSV keeps all but those cells as written (maskedCells); one with quotes or rows out of place, or
 * with a piece the value lacks (`placed` false), is written anew from its cells, undefined with `asWritten`. Comments of JSONC and YAML are left out. Undefined
 * where the format can't be written back: XML, TOML, a log of plain lines.
 */
export function textWithValue(
	text: string,
	parsed: Parsed,
	value: unknown,
	{
		asWritten = false,
		placed = true,
		reading = readingOf(parsed)
	}: { asWritten?: boolean; placed?: boolean; reading?: TextReading } = {}
): string | undefined {
	const eol = text.endsWith('\n') ? '\n' : '';
	if (parsed.csv !== undefined) {
		const { strayQuotes, unclosedQuote, longRows, otherSeparators } =
			parsed.csvProblems ?? {};
		if (!placed || strayQuotes || unclosedQuote || longRows || otherSeparators)
			// Without rows, a header may be one.
			return asWritten || (Array.isArray(value) && !value.length)
				? undefined
				: delimitedCopy(text, parsed, value, [], []);
		return maskedCells(text, parsed.value, value, reading);
	}
	if (parsed.log)
		return parsed.log === 'json'
			? jsonLines(text, parsed, value, [], []) + eol
			: undefined;
	if (parsed.xml || parsed.toml) return undefined;
	if (parsed.yaml) return stringifyYaml(value, yamlDocumentCount(text) > 1);
	return spelledJson(value, jsonIndent(text)) + eol;
}

/**
 * Leaves out of a copy what `o` says (withoutFields). A field the options added and `o` leaves out again
 * is told as neither added nor dropped: the file never had it.
 */
function without(
	{ value, added, optionsAt }: ReturnType<typeof withAddedFields>,
	o: DropOptions | undefined,
	layers: readonly (AuiOptions | undefined)[],
	alike: ((name: string) => readonly string[]) | undefined
): {
	value: unknown;
	added: AddedFields[];
	dropped: DroppedFields[];
	unchecked?: true;
} {
	if (!o) return { value, added, dropped: [] };
	const left = withoutFields(value, o, optionsAt, layers, alike);
	const newAt = new Map<string, Set<string>>();
	const place = (path: Path) => stringify(everyItem(path));
	for (const a of added) {
		const at = newAt.get(place(a.path)) ?? new Set();
		for (const f of a.fields) at.add(f);
		newAt.set(place(a.path), at);
	}
	const goneAt = new Map(
		left.dropped.map((d) => [stringify(d.path), new Set(d.fields)])
	);
	return {
		value: left.value,
		added: added.flatMap((a) => {
			const gone = goneAt.get(place(a.path));
			if (!gone) return [a];
			const fields = a.fields.filter((f) => !gone.has(f));
			return fields.length ? [{ ...a, fields }] : [];
		}),
		dropped: left.dropped.flatMap((d) => {
			const own = d.fields.filter((f) => !newAt.get(stringify(d.path))?.has(f));
			return own.length ? [{ ...d, fields: own }] : [];
		}),
		...(left.unchecked && { unchecked: true as const })
	};
}

/** Gives a CSV's columns under one heading, which the app tells apart (`email`, `email (2)`), by that heading. */
function sameHeading(text: string): (name: string) => readonly string[] {
	const { head, body } = delimitedCells(text);
	const wide = widenedHead(head, body);
	const names = headerNames(wide);
	const by = new Map<string, string[]>();
	names.forEach((n, i) => {
		const heading = wide[i]?.trim();
		if (heading) by.set(heading, [...(by.get(heading) ?? []), n]);
	});
	return (name) => by.get(name) ?? [name];
}

/** Writes JSON with each value as its file writes it; too deeply nested for that, as JavaScript does. */
function spelledJson(value: unknown, space?: number | string): string {
	try {
		return stringify(value, space, asInFile);
	} catch (e) {
		if (!(e instanceof RangeError)) throw e;
		return stringify(value, space);
	}
}

/** Matches what JSONC may write before its first bracket. */
const BEFORE_JSON = /^(?:\s|\/\/[^\n]*|\/\*[\s\S]*?\*\/)*/;

/** Finds the indent the text's first nested line uses; none for JSON on one line. */
function jsonIndent(text: string): string | undefined {
	const json = text.slice(BEFORE_JSON.exec(text)?.[0].length);
	const m = /^[[{][ \t]*\r?\n([ \t]+)\S/.exec(json);
	if (m) return m[1];
	return /^[[{][ \t]*\r?\n/.test(json) ? '' : undefined;
}

/** Decides whether the text must be read as JSONC: plain JSON.parse refuses its comments or trailing commas. */
function isJsonc(text: string): boolean {
	try {
		JSON.parse(text);
		return false;
	} catch {
		return true;
	}
}

/** Returns the `values` of the root table's new fields for row `i`. */
function rowValues(rows: unknown[], i: number, fields: readonly string[]) {
	const row = rows[i];
	const out: Record<string, unknown> = {};
	for (const f of fields) out[f] = isPlainObject(row) ? row[f] : null;
	if (isPlainObject(row)) keepWritten(row, out);
	return out;
}

/** Gives what writes a day as the file's own first day is written: `06.03.2024` beside `05.03.2024`. */
function dayWriter(
	read: readonly Record<string, unknown>[],
	body: readonly (readonly string[])[],
	names: readonly string[],
	locale: string | undefined
): (iso: string) => string | undefined {
	let like: { was: string; day: string } | undefined | null;
	const find = () => {
		for (const [r, row] of read.entries())
			for (const [i, n] of names.entries()) {
				const day = row[n];
				const was = body[r][i]?.trim();
				if (typeof day === 'string' && was && /^\d{4}-\d{2}-\d{2}$/.test(day))
					return { was, day };
			}
		return null;
	};
	return (iso) => {
		if (locale === undefined) return undefined;
		like ??= find();
		return like
			? dayWrittenAs(like.was, like.day, iso, dayOrderIn(locale))
			: undefined;
	};
}

/**
 * Gives what writes an added CSV column's values as the file writes its own, so the copy reads as the page shows it.
 * `spelled` is how a number is spelled where it was taken from.
 */
function addedWriter(
	name: string,
	source: SourceOptions,
	delimiter: string,
	dayAs: (iso: string) => string | undefined
): (v: unknown, spelled: string | undefined) => string | undefined {
	const own = writingOf([EACH, name], source);
	// A name such as `id` or `version` is read as text: nothing says how to write a number under it.
	const asText =
		namesWrittenAsIs(name) || (!own?.decimal && namesSomething(name));
	const marks = new Set(Object.values(source.decimalMarks ?? {}));
	// Only other columns say how the file writes decimals: this one is read by its cells alone.
	const guessed = !own && marks.size > 0;
	// Between commas a dot is read as one; elsewhere the file's own separator is.
	const mark = delimiter === ',' || marks.size > 1 ? '.' : [...marks][0];
	const writing = guessed ? { decimal: mark } : own;
	if (!writing || asText) return (_, spelled) => spelled;
	const digits = sourceReader(writing).number;
	return (v, spelled) => {
		if (spelled !== undefined && Number(digits(spelled)) === v) return spelled;
		const text = sourceText(v, writing, dayAs);
		// `2,841` alone could be 2841: a zero more says it isn't.
		return guessed
			&& delimiter !== ','
			&& text
			&& /^-?\d{1,3}[.,]\d{3}$/.test(text)
			? `${text}0`
			: text;
	};
}

/** Writes a CSV or TSV with its cells as written, masked ones replaced, new columns beside their source. */
function delimitedCopy(
	text: string,
	parsed: Parsed,
	value: unknown,
	added: AddedFields[],
	dropped: DroppedFields[],
	/** Says how the file writes numbers and dates: what is added is written so too. */
	source: SourceOptions = {}
): string | undefined {
	const read = parsed.value as Record<string, unknown>[];
	if (!Array.isArray(value) || value.length !== read.length) return undefined;
	const { head, body, delimiter } = delimitedCells(text);
	const names = headerNames(widenedHead(head, body));
	const root = added.find((a) => a.path.length === 0);
	const droppedRoot = dropped.find((d) => d.path.length === 0);
	const dropSet = droppedRoot ? new Set<string>(droppedRoot.fields) : undefined;
	const fields = root?.fields ?? [];
	const after = root?.after ?? new Map<string, string[]>();
	const addedAfter = (n: string) =>
		(after.get(n) ?? []).filter((f) => fields.some((x) => x === f));
	const field = (s: string) => delimitedField(s, delimiter);
	// An empty text as `""`, apart from a missing value, so the CSV reader tells them apart (quotedEmpties).
	// Money a formula works out is its amount: a column of numbers, as a spreadsheet adds them up.
	const valueField = (v: unknown, written?: string) =>
		v === '' ? '""' : field(written ?? valueText(moneyOf(v)?.amount ?? v));
	const line = (cells: string[]) => cells.join(delimiter);
	const dayAs = dayWriter(read, body, names, source.sourceLocale);
	const writers = new Map<string, ReturnType<typeof addedWriter>>(
		fields.map((f) => [f, addedWriter(f, source, delimiter, dayAs)])
	);
	const addedField = (f: string, extra: Record<string, unknown>) => {
		const v = extra[f];
		return valueField(
			v,
			writers.get(f)!(moneyOf(v)?.amount ?? v, spellingAt(extra, f))
		);
	};
	const header = names.flatMap((n, i) => [
		...(dropSet?.has(n) ? [] : [head[i]]),
		...addedAfter(n)
	]);
	const lines = [line(header.map((h) => field(h ?? '')))];
	body.forEach((cells, r) => {
		const row = value[r] as Record<string, unknown>;
		const extra = rowValues(value, r, fields);
		const out = names.flatMap((n, i) => {
			const v = row[n];
			// Masked: the mask; otherwise the cell as written.
			const cell =
				v === read[r][n] && v !== '' ? field(cells[i] ?? '') : valueField(v);
			return [
				...(dropSet?.has(n) ? [] : [cell]),
				...addedAfter(n).map((f) => addedField(f, extra))
			];
		});
		lines.push(line(out));
	});
	const eol = text.includes('\r\n') ? '\r\n' : '\n';
	const bom = text.charCodeAt(0) === 0xfeff ? '﻿' : '';
	return bom + lines.join(eol) + (/\r?\n$/.test(text) ? eol : '');
}

/**
 * Writes JSON lines, one row each: a JSON-lines file's own lines with their fields as written (a pino
 * level stays a number), other logs' rows as read.
 */
function jsonLines(
	text: string,
	parsed: Parsed,
	value: unknown,
	added: AddedFields[],
	dropped: DroppedFields[]
): string {
	const rows = Array.isArray(value) ? value : [value];
	const root = added.find((a) => a.path.length === 0);
	const droppedRoot = dropped.find((d) => d.path.length === 0);
	const dropSet = droppedRoot ? new Set<string>(droppedRoot.fields) : undefined;
	const read = Array.isArray(parsed.value) ? parsed.value : [parsed.value];
	const lines = text.split(/\r?\n/).filter((l) => l.trim());
	const own = parsed.log === 'json' && lines.length === rows.length;
	return rows
		.map((row, i) => {
			if (!own || !isPlainObject(row)) return spelledJson(row);
			let raw: unknown;
			try {
				raw = parseJson(lines[i]);
			} catch {
				return spelledJson(row);
			}
			const before = read[i];
			if (!isPlainObject(raw) || !isPlainObject(before))
				return spelledJson(row);
			// Each field as written, unless the app changed it (a mask, an unwrapped value).
			const kept = Object.fromEntries(
				Object.entries(raw).map(([k, v]) => [
					k,
					row[k] === before[k] || dropSet?.has(k) ? v : row[k]
				])
			);
			keepWritten(raw, kept);
			const full = root
				? withFields(kept, rowValues(rows, i, root.fields), root.after)
				: kept;
			if (!dropSet) return spelledJson(full);
			// Dropped last, so a new field sits where the one it is worked out from was.
			const left = Object.fromEntries(
				Object.entries(full).filter(([k]) => !dropSet.has(k))
			);
			keepWritten(full, left);
			return spelledJson(left);
		})
		.join('\n');
}
