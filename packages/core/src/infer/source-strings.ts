// Reads the texts of a parsed document as the `sourceLocale` option says its file writes numbers and dates: a JSON
// file's strings, an XML file's elements. A CSV's and a markdown table's cells are read so by typedRows. What the
// format itself types stays: a number of a JSON or a YAML file is no text.
import {
	EACH,
	pathPattern,
	resolveOptions,
	type AuiOptions,
	type Path
} from './aui';
import { keyWords, namesWrittenAsIs } from './keys';
import { MISSING_WORDS } from './missing-words';
import { setOwn } from './record';
import { rememberTexts } from './texts-as-written';
import {
	readSourceColumn,
	sourceReader,
	type DecimalMark
} from './values/source-locale';
import type { UnreadCells } from './values/numerals';
import { copyKeepingWritten, rememberSources } from './values/written-digits';

/** Says how the texts of a file write numbers and dates (ReadOptions). */
export interface SourceOptions {
	sourceLocale?: string;
	/** Gives the decimal separator of its own a column states, by its key in the aui file: a name or a path. */
	decimalMarks?: Readonly<Record<string, DecimalMark>>;
	/** Says where what is read sits in the document the keys start at: a table of several, a markdown file's block. */
	at?: Path;
	/** Lists the words that stand for no value. */
	missing?: readonly string[];
}

/** Names a column some of whose cells don't read as the file writes numbers and dates. */
export interface UnreadColumn extends Omit<UnreadCells, 'index'> {
	/** Holds the first such cell's path in the document. */
	path: Path;
	/** Says what the column was to be read by. */
	writing: { locale?: string; decimal?: DecimalMark };
}

/** Holds what of a table's columns isn't read, by their names. */
export type UnreadByName = Record<
	string,
	UnreadCells & Pick<UnreadColumn, 'writing'>
>;

/** Tells whether the options say anything of how a file's texts are written. */
export const statesWriting = (o: SourceOptions): boolean =>
	o.sourceLocale !== undefined || Object.keys(o.decimalMarks ?? {}).length > 0;

/** Remembers the marks of a reading as options, which resolveOptions looks a path up in. */
const MARKS = new WeakMap<object, AuiOptions>();

/**
 * Gives how the column at `path` of what is read (`at`) is written, EACH for the items of a list: the file's locale,
 * and the column's own decimal separator; undefined for neither.
 */
export function writingOf(
	path: Path,
	{ sourceLocale, decimalMarks, at = [] }: SourceOptions
): UnreadColumn['writing'] | undefined {
	let decimal: DecimalMark | undefined;
	if (decimalMarks) {
		let marks = MARKS.get(decimalMarks);
		if (!marks) {
			marks = Object.fromEntries(
				Object.entries(decimalMarks).map(([key, sourceDecimalSeparator]) => [
					key,
					{ sourceDecimalSeparator }
				])
			);
			MARKS.set(decimalMarks, marks);
		}
		decimal = resolveOptions(marks, [...at, ...path])?.sourceDecimalSeparator;
	}
	if (sourceLocale === undefined && decimal === undefined) return undefined;
	return {
		...(sourceLocale !== undefined && { locale: sourceLocale }),
		...(decimal !== undefined && { decimal })
	};
}

/** Lists the last words of a key whose digits name something. */
const NAMES_SOMETHING = new Set(
	'id ids uuid guid key sku ean isbn iban zip zipcode postcode postal phone tel mobile fax pin no nr number num ref reference hash sha serial ip'.split(
		' '
	)
);

/** Tells whether a column's name says its digits name something: no locale reads them. */
export const namesSomething = (name: string): boolean =>
	NAMES_SOMETHING.has(keyWords(name).at(-1) ?? '');

/** Holds an object or list on the way to a text: under which key it is, and what it is in. */
interface Place {
	holder: object;
	/** Holds the same object or list of the document as its format types it, which a read value goes into. */
	typed: object;
	key?: string | number;
	in?: Place;
}

/** Holds the texts under one field in every item: a column. */
interface Column {
	/** Holds the path of the field, EACH for the items of a list. */
	path: Path;
	name: string;
	/** Holds each text's place, and its key there, in step. */
	places: Place[];
	keys: (string | number)[];
	inside: Map<string, Column>;
}

/** Gives the path to what is under `key` in a place. */
function pathOf(place: Place, key: string | number): Path {
	const path = [key];
	for (let p: Place | undefined = place; p?.key !== undefined; p = p.in)
		path.unshift(p.key);
	return path;
}

/** Sorts the texts of a document into columns. */
function columnsOf(value: unknown, typed: unknown): Column[] {
	const found: Column[] = [];
	const column = (path: Path, name: string): Column => ({
		path,
		name,
		places: [],
		keys: [],
		inside: new Map()
	});
	const under = (c: Column, key: string | typeof EACH): Column => {
		// One map for both: a list and an object may stand at the same field.
		const id = typeof key === 'string' ? `.${key}` : '[]';
		let own = c.inside.get(id);
		if (!own) {
			own = column([...c.path, key], typeof key === 'string' ? key : c.name);
			c.inside.set(id, own);
		}
		return own;
	};
	const inTyped = ({ typed }: Place, key: string | number) =>
		(typed as Record<string | number, unknown>)[key];
	const take = (v: unknown, place: Place, key: string | number, c: Column) => {
		if (typeof v === 'string') {
			if (!c.places.length) found.push(c);
			c.places.push(place);
			c.keys.push(key);
		} else if (typeof v === 'object' && v !== null)
			walk(
				{ holder: v, typed: inTyped(place, key) as object, key, in: place },
				c
			);
	};
	const walk = (place: Place, c: Column) => {
		const { holder } = place;
		if (Array.isArray(holder)) {
			const each = under(c, EACH);
			holder.forEach((v: unknown, k) => take(v, place, k, each));
		} else
			for (const k of Object.keys(holder)) {
				const v = (holder as Record<string, unknown>)[k];
				if (typeof v === 'string' || typeof v === 'object')
					take(v, place, k, under(c, k));
			}
	};
	if (typeof value === 'object' && value !== null)
		walk({ holder: value, typed: typed as object }, column([], ''));
	return found;
}

/** Holds a document whose texts were read. */
export interface ReadStrings {
	value: unknown;
	/** Marks the columns with cells that don't fit, as options their cells are shown by. */
	options: AuiOptions;
	unread: UnreadColumn[];
}

/**
 * Reads the texts of `value` as `o` says they are written, a field's in every item of a list together, as a
 * column; undefined where nothing reads otherwise. `value` itself stays as it is. `texts` is the same document with
 * every value the text it is written as, for a format that types nothing (XML): `value` then holds what is guessed
 * of a column nothing is stated of. A format that has numbers wrote plain digits as text on purpose: they stay so.
 */
export function readStrings(
	value: unknown,
	o: SourceOptions,
	texts: unknown = value
): ReadStrings | undefined {
	const untyped = texts !== value;
	const missing = new Set(o.missing ?? MISSING_WORDS);
	const changes: Changes = new Map();
	const options: AuiOptions = {};
	const unread: UnreadColumn[] = [];
	for (const { path, name, places, keys } of columnsOf(texts, value)) {
		const writing = writingOf(path, o);
		if (!writing || namesWrittenAsIs(name)) continue;
		if (writing.decimal === undefined && namesSomething(name)) continue;
		const cells = places.map(({ holder }, i) =>
			(holder as Record<string | number, string>)[keys[i]].trim()
		);
		const read = readSourceColumn(cells, sourceReader(writing), missing, {
			name
		});
		if (!read) continue;
		if (read.unread) {
			const { index, ...first } = read.unread;
			unread.push({
				...first,
				path: pathOf(places[index], keys[index]),
				writing
			});
		}
		if (read.changed || read.unread || read.marks)
			options[pathPattern(path)] = {
				...(read.unread && { unread: true }),
				...(read.changed && { reading: writing }),
				...(read.marks && { marks: read.marks })
			};
		if (!read.changed && !untyped) continue;
		read.values.forEach((v, i) => {
			const { typed, holder } = places[i];
			const held = (typed as Record<string | number, unknown>)[keys[i]];
			if (
				v === undefined
				|| v === held
				|| (v === cells[i] && typeof held === 'string')
			)
				return;
			let own = changes.get(typed);
			if (!own) changes.set(typed, (own = { texts: holder, read: new Map() }));
			own.read.set(keys[i], v);
		});
	}
	if (!changes.size && !Object.keys(options).length) return undefined;
	const read = changes.size ? withChanges(value, changes, !untyped) : value;
	if (read !== value) rememberTexts(read as object, value);
	return { value: read, options, unread };
}

/** Holds, for each object or list, what some of its texts read as, and the same one with all its values as texts. */
type Changes = Map<
	object,
	{ texts: object; read: Map<string | number, unknown> }
>;

/** Copies a document with some of its texts replaced; what holds none of them is shared. */
function withChanges(
	value: unknown,
	changes: Changes,
	typed: boolean
): unknown {
	const copied = (v: unknown): unknown => {
		if (typeof v !== 'object' || v === null) return v;
		let out: object | undefined;
		for (const k of Array.isArray(v) ? v.keys() : Object.keys(v)) {
			const x = (v as Record<string | number, unknown>)[k];
			if (typeof x !== 'object') continue;
			const next = copied(x);
			if (next !== x) setOwn((out ??= copyKeepingWritten(v)), k, next);
		}
		const own = changes.get(v);
		if (own) {
			for (const [k, x] of own.read)
				setOwn((out ??= copyKeepingWritten(v)), k, x);
			rememberSources(out!, own.texts, { typed });
		}
		return out ?? v;
	};
	return copied(value);
}
