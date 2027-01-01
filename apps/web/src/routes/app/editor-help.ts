// What the app page tells its editors from what it read: the data's keys offered as you type, the
// problems found marked where they are, what a value reads as on hover.
import { formatCount } from '@arbitrary-ui/core/i18n/intl';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { CsvProblems } from '@arbitrary-ui/core/infer/formats/csv';
import type { DuplicateKey } from '@arbitrary-ui/core/infer/duplicates';
import { isPlainObject, valueAt } from '@arbitrary-ui/core/infer/guards';
import { firstSample } from '@arbitrary-ui/core/infer/sample.svelte';
import { isPrimitive } from '@arbitrary-ui/core/infer/shape';
import { columnType } from '@arbitrary-ui/core/infer/column-type';
import {
	layered,
	resolveOptions,
	type AuiOptions,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import {
	keyPlaceAt,
	keySuggestions,
	keyText,
	valueSuggestions
} from '@arbitrary-ui/core/infer/key-suggestions';
import { lineStarts } from '@arbitrary-ui/core/infer/lines';
import {
	locate,
	pathAt,
	type TextFormat,
	type TextReading
} from '@arbitrary-ui/core/infer/locate';
import {
	schemaErrorText,
	missingFieldsText
} from '@arbitrary-ui/core/infer/schema/schema-errors';
import { structureOf, type Field } from '@arbitrary-ui/core/infer/structure';
import {
	formatValue,
	type FormatOptions
} from '@arbitrary-ui/core/infer/values';
import { fieldKind } from '@arbitrary-ui/viewer/render/field-kinds';
import type { SchemaErrors } from '@arbitrary-ui/viewer/render/schema-index';
import type { Explained, Mark, Suggestions } from '#web/editor/codemirror.ts';

/**
 * Builds the data's structure on the first ask, and again only once the data changes: what the
 * editors' help names fields by. Undefined while there is no data.
 */
export function shapeOf(value: () => unknown) {
	let last: { value: unknown; root: Field } | undefined;
	return (): Field | undefined => {
		const v = value();
		if (v === undefined) return undefined;
		if (last?.value !== v) last = { value: v, root: structureOf(v) };
		return last.root;
	};
}

/**
 * Offers the data's field names and paths where an aui file's key goes, and a field's
 * values under its `values`, `tones` or `icons`.
 */
export function keySuggester(shape: () => Field | undefined) {
	return (text: string, offset: number): Suggestions | null => {
		const place = keyPlaceAt(text, offset);
		if (!place) return null;
		const root = shape();
		if (!root) return null;
		const options =
			place.kind === 'field'
				? keySuggestions(root).map((k) => ({
						label: k.key,
						type: k.kind === 'name' ? 'property' : 'variable'
					}))
				: valueSuggestions(root, place.field).map((label) => ({
						label,
						type: 'enum'
					}));
		return {
			from: place.from,
			to: place.to,
			options: options.map((o) => ({ ...o, apply: keyText(o.label, place) }))
		};
	};
}

/** Finds a `[data-key="` the cursor is inside, with the name typed so far. */
const DATA_KEY = /\[data-key=(["'])([^"'\]\n]*)$/;

/** Offers the data's field names inside a CSS selector's `[data-key="…"]`. */
export function cssSuggester(names: () => Iterable<string>) {
	return (text: string, offset: number): Suggestions | null => {
		const m = DATA_KEY.exec(text.slice(Math.max(0, offset - 200), offset));
		if (!m) return null;
		const quote = m[1];
		return {
			from: offset - m[2].length,
			to: offset,
			options: [...names()].map((label) => ({
				label,
				type: 'property',
				apply: label.replaceAll('\\', '\\\\').replaceAll(quote, `\\${quote}`)
			}))
		};
	};
}

/** Limits the problems marked: past it, the strip above the preview still counts them all. */
const MAX_MARKS = 200;
/** Sets the size above which the editor shows text plain, unmarked: see CodeEditor's `weigh`. */
const PLAIN_ABOVE = 1_000_000;

/** Holds the problems the page found in its text, by kind: keys written twice, CSV problems, schema errors. */
export interface Found {
	duplicates?: DuplicateKey[];
	csvProblems?: CsvProblems;
	schema?: SchemaErrors;
}

/**
 * Lists the problems found in the text as marks where each is: keys written twice, rows of a
 * CSV out of place, values that break the schema. Each mark stays on its first line, so one on
 * a whole object doesn't underline all of it.
 */
export function problemMarks(
	text: string,
	format: TextFormat,
	found: Found,
	locale?: string,
	reading: TextReading = {}
): Mark[] {
	if (text.length > PLAIN_ABOVE) return [];
	const marks: Mark[] = [];
	const count = (n: number) => formatCount(n, locale);
	const firstLine = (start: number, end: number) => {
		const eol = text.indexOf('\n', start);
		return { from: start, to: eol < 0 ? end : Math.min(end, eol) };
	};
	const at = (path: Path, severity: Mark['severity'], message: string) => {
		const r = locate(text, path, format, reading);
		if (r) marks.push({ ...firstLine(r.start, r.end), severity, message });
	};
	const starts = lineStarts(text);
	const onLine = (line: number, message: string) => {
		const start = starts[line - 1];
		if (start === undefined) return;
		const end = starts[line] === undefined ? text.length : starts[line] - 1;
		marks.push({
			from: start,
			to: Math.max(start, end),
			severity: 'warning',
			message
		});
	};
	for (const d of found.duplicates ?? [])
		at(
			[...d.path, d.key],
			'warning',
			t('editor.duplicateKey', {
				key: t('common.quoted', { value: d.key }),
				count: d.count,
				n: count(d.count)
			})
		);
	const csv = found.csvProblems;
	for (const q of csv?.strayQuotes ?? [])
		onLine(q.line, t('editor.strayQuote'));
	if (csv?.unclosedQuote)
		onLine(csv.unclosedQuote.line, t('editor.unclosedQuote'));
	for (const r of csv?.longRows ?? [])
		onLine(
			r.line,
			t('editor.longRow', { count: r.fields, n: count(r.fields) })
		);
	for (const o of csv?.otherSeparators ?? [])
		onLine(o.line, t('editor.otherSeparator'));
	for (const q of csv?.repeatedHeaders ?? [])
		onLine(q.line, t('editor.repeatedHeader'));
	for (const errors of found.schema?.at.values() ?? [])
		for (const e of errors) at(e.path, 'error', schemaErrorText(e));
	for (const m of found.schema?.missing.values() ?? [])
		at(m.parent, 'error', missingFieldsText(m.keys));
	return marks.slice(0, MAX_MARKS);
}

/** Lists the formats whose paths at a cursor reach a single value. */
const EXPLAINED: readonly TextFormat[] = ['json', 'yaml', 'xml', 'csv'];

/**
 * Says what the value at an offset reads as in the preview, with how it shows there: "Date and
 * time · 25 Nov 2024, 14:00". Nothing for plain text, which reads as written, or for an object.
 */
export function explainAt(
	text: string,
	format: TextFormat,
	value: unknown,
	auiOptions: { under?: AuiOptions; over?: AuiOptions },
	options: Omit<FormatOptions, 'now'>,
	offset: number,
	reading: TextReading = {}
): Explained | null {
	if (!EXPLAINED.includes(format)) return null;
	const path = pathAt(text, offset, format, reading);
	if (!path.length) return null;
	let parent: unknown;
	let v: unknown = value;
	for (const segment of path) {
		if (v === null || typeof v !== 'object' || !Object.hasOwn(v, segment))
			return null;
		parent = v;
		v = (v as Record<string | number, unknown>)[segment];
	}
	if (!isPrimitive(v)) return null;
	const key = path.findLast((s) => typeof s === 'string');
	const own = layered(
		resolveOptions(auiOptions.under, path),
		resolveOptions(auiOptions.over, path)
	);
	// A field of a list's items reads as its column does, which its other values may settle.
	const list = valueAt(value, path.slice(0, -2));
	const fieldOptions =
		Array.isArray(list) && typeof path.at(-1) === 'string'
			? columnType(
					firstSample(list as unknown[]).flatMap((cells, i) =>
						isPlainObject(cells) ? [{ key: i, cells }] : []
					),
					path.at(-1) as string,
					own
				).options
			: own;
	const kind = fieldKind(key, v, parent, options, fieldOptions);
	if (!kind || kind === 'text' || kind === 'other') return null;
	const shown = formatValue(key, v, parent, options, fieldOptions).text;
	const range = locate(text, path, format, reading);
	if (!range) return null;
	return {
		from: range.start,
		to: range.end,
		text: t('editor.readAs', {
			kind: t('value.fieldKind', { kind }),
			value: shown
		})
	};
}
