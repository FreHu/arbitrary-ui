// Reads the texts of a parsed document as the `sourceLocale` option says its file writes numbers and dates: a JSON
// file's strings, an XML file's elements. A CSV's and a markdown table's cells are read so by typedRows. What the
// format itself types stays: a number of a JSON or a YAML file is no text.
import { EACH, pathPattern, type AuiOptions, type Path } from './aui';
import { keyWords, namesWrittenAsIs } from './keys';
import { MISSING_WORDS } from './missing-words';
import { setOwn } from './record';
import { rememberTexts } from './texts-as-written';
import {
	readSourceColumn,
	sourceReader,
	type DecimalMark,
	type UnreadCells
} from './values/source-locale';
import { copyKeepingWritten } from './values/written-digits';

/** Says how the texts of a file write numbers and dates (ReadOptions). */
export interface SourceOptions {
	sourceLocale?: string;
	/** Gives a column's own decimal separator, by its name. */
	decimalMarks?: Readonly<Record<string, DecimalMark>>;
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

/** Tells whether the options say anything of how a file's texts are written. */
export const statesWriting = (o: SourceOptions): boolean =>
	o.sourceLocale !== undefined || Object.keys(o.decimalMarks ?? {}).length > 0;

/** Gives how column `name` is written: the file's locale, and its own decimal separator; undefined for neither. */
export function writingOf(
	name: string,
	{ sourceLocale, decimalMarks = {} }: SourceOptions
): UnreadColumn['writing'] | undefined {
	const decimal = Object.hasOwn(decimalMarks, name)
		? decimalMarks[name]
		: undefined;
	if (sourceLocale === undefined && decimal === undefined) return undefined;
	return {
		...(sourceLocale !== undefined && { locale: sourceLocale }),
		...(decimal !== undefined && { decimal })
	};
}

/** Lists the last words of a key whose digits name something: a JSON file wrote them as text for that. */
const NAMES_SOMETHING = new Set(
	'id ids uuid guid key sku ean isbn iban zip zipcode postcode postal phone tel mobile fax pin no nr number num ref reference hash sha serial ip'.split(
		' '
	)
);

/** Holds an object or list on the way to a text: under which key it is, and what it is in. */
interface Place {
	holder: object;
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
function columnsOf(value: unknown): Column[] {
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
	const take = (v: unknown, place: Place, key: string | number, c: Column) => {
		if (typeof v === 'string') {
			if (!c.places.length) found.push(c);
			c.places.push(place);
			c.keys.push(key);
		} else if (typeof v === 'object' && v !== null)
			walk({ holder: v, key, in: place }, c);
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
		walk({ holder: value }, column([], ''));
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
 * column; undefined where nothing reads otherwise. `value` itself stays as it is. `untyped`: the format types
 * nothing (XML), so a text of plain digits is a number too; elsewhere it stays the text the file chose to write.
 */
export function readStrings(
	value: unknown,
	o: SourceOptions,
	{ untyped = false } = {}
): ReadStrings | undefined {
	const missing = new Set(o.missing ?? MISSING_WORDS);
	const changes = new Map<object, Map<string | number, unknown>>();
	const options: AuiOptions = {};
	const unread: UnreadColumn[] = [];
	for (const { path, name, places, keys } of columnsOf(value)) {
		const writing = writingOf(name, o);
		if (!writing || namesWrittenAsIs(name)) continue;
		if (
			!untyped
			&& writing.decimal === undefined
			&& NAMES_SOMETHING.has(keyWords(name).at(-1) ?? '')
		)
			continue;
		const cells = places.map(({ holder }, i) =>
			(holder as Record<string | number, string>)[keys[i]].trim()
		);
		const read = readSourceColumn(cells, sourceReader(writing), missing);
		if (!read) continue;
		if (read.unread) {
			const { index, ...first } = read.unread;
			unread.push({
				...first,
				path: pathOf(places[index], keys[index]),
				writing
			});
			options[pathPattern(path)] = { unread: true };
		}
		if (!read.changed && !untyped) continue;
		read.values.forEach((v, i) => {
			if (v === undefined || v === cells[i]) return;
			const { holder } = places[i];
			let own = changes.get(holder);
			if (!own) changes.set(holder, (own = new Map()));
			own.set(keys[i], v);
		});
	}
	if (!changes.size && !unread.length) return undefined;
	const read = changes.size ? withChanges(value, changes) : value;
	if (read !== value) rememberTexts(read as object, value);
	return { value: read, options, unread };
}

/** Copies a document with some of its texts replaced; what holds none of them is shared. */
function withChanges(
	value: unknown,
	changes: ReadonlyMap<object, ReadonlyMap<string | number, unknown>>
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
		for (const [k, x] of changes.get(v) ?? [])
			setOwn((out ??= copyKeepingWritten(v)), k, x);
		return out ?? v;
	};
	return copied(value);
}
