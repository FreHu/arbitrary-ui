// Writes a JSON Schema (draft 2020-12) from the data itself: types, formats, enums and required
// fields, each with a `$comment` saying what it rests on. A rare exception doesn't bend the
// schema: it is taken for a mistake in the data, left outside the schema and counted in the
// comment, so validating the data against its own schema flags exactly those values.
import { format as formats } from '@cfworker/json-schema';
import { setOwn } from '../record';
import { isPlainObject } from '../guards';
import { detectShape, holdsPerson } from '../shape';
import { titleRank } from '../title-rank';
import { formatValue } from '../values';
import { isWholeAmount } from '../values/money';
import { stringify } from '../json';
import { keyWords } from '../keys';

/** Allows an enum at most this many distinct strings… */
export const ENUM_MAX_VALUES = 12;
/** …and only over at least this many strings. */
export const ENUM_MIN_STRINGS = 50;
/** Values that break a restriction, up to this share of those it covers, are exceptions. */
export const EXCEPTION_SHARE = 0.001;

/** Lists the formats JSON Schema defines that the detection recognizes, by the kind it gives a value. */
const FORMAT_OF_KIND: Record<string, (s: string) => string | undefined> = {
	date: (s) => (s.length === 10 ? 'date' : 'date-time'),
	email: () => 'email',
	link: () => 'uri',
	duration: () => 'duration'
};
/** Lists the kinds whose values can be an enum's: words, not identifiers, numbers or dates. */
const ENUM_KINDS = new Set(['chip', 'text', 'boolean']);
/**
 * Lists the last words of keys whose values are never an enum, however few a sample holds:
 * - prose: a log's message (ECS `message`, pino, bunyan and logfmt `msg`), a description, a note;
 * - names of running things, which grow with the system: threads, hosts, pods, loggers (ECS's
 *   `process.thread.name`, `host.name`, `log.logger`);
 * - whoever did something: `upd_by`, `createdBy`.
 */
const NOT_ENUM_WORDS = new Set([
	'message',
	'msg',
	'description',
	'desc',
	'comment',
	'comments',
	'note',
	'notes',
	'summary',
	'reason',
	'text',
	'body',
	'detail',
	'details',
	'thread',
	'host',
	'hostname',
	'instance',
	'pod',
	'container',
	'worker',
	'logger',
	'by'
]);
/**
 * Matches values that are addresses or code, never categories: an absolute path (`/api/orders`), a URL,
 * a qualified name of three parts or more (`com.shop.OrderController`, `api.example.com`).
 */
const ADDRESS_OR_CODE = /^\/|:\/\/|^[\w$-]+(\.[\w$-]+){2,}$/;
/** Matches a line drawn between a table's rows, read as a value of each column: `--------`. */
const SEPARATOR = /^[-=_~*.#]{3,}$/;
/** Decides whether text is a number: a response code, a year. The values seen are never all there are. */
const isNumeric = (s: string) => s.trim() !== '' && Number.isFinite(Number(s));
/** Holds the titleRank of a key that names its object (`name`, `title`) or a person (`username`, `email`). */
const NAME_RANK = 4;
/** Sets the length past which a value is text, not a category: as long as a chip may be. */
const ENUM_MAX_LENGTH = 40;
/** Counts the strings whose format is detected before the most common one is settled. */
const FORMAT_SAMPLE = 1000;
/** Counts the whole numbers read for whether they are money or a percentage. */
const AMOUNT_SAMPLE = 1000;
/** Limits the distinct strings counted per field: past this, no enum. */
const MAX_DISTINCT = 1000;
/** Limits the exceptions quoted in a comment. */
const MAX_QUOTED = 3;

type Family = 'null' | 'boolean' | 'number' | 'string' | 'array' | 'object';

export type JsonSchema = Record<string, unknown>;

export interface DataSchema {
	schema: JsonSchema;
	/** Counts the values the schema leaves out as exceptions: each fails validation against it. */
	exceptions: number;
}

/** Holds what one place in the document contains, over every value found there. */
interface Node {
	seen: number;
	families: Record<Family, number>;
	/** Keeps the first few values of each family, to quote one an exception. */
	samples: Partial<Record<Family, unknown[]>>;
	/** Counts numbers with a fraction. */
	fractions: number;
	/** Says that a number other than 0 and 1 was seen, or an ID: those two are also a score's or a share's ends. */
	counts: boolean;
	/** Says that a whole number reads as money or a percentage, so the next may have a fraction. */
	amounts: boolean;
	/** Counts each string; undefined past MAX_DISTINCT. */
	strings: Map<string, number> | undefined;
	/** Groups strings by the format they fit ('' none), with a few of each. */
	formats: Map<string, { count: number; samples: string[] }>;
	/** Holds the format settled after FORMAT_SAMPLE strings; '' none. */
	format?: string;
	/** Counts objects whose keys are names (a keyed table), not fields. */
	maps: number;
	props: Map<string, Node>;
	/** Holds a map's values. */
	entries?: Node;
	items?: Node;
}

const node = (): Node => ({
	seen: 0,
	families: {
		null: 0,
		boolean: 0,
		number: 0,
		string: 0,
		array: 0,
		object: 0
	},
	samples: {},
	fractions: 0,
	counts: false,
	amounts: false,
	strings: new Map(),
	formats: new Map(),
	maps: 0,
	props: new Map()
});

function familyOf(v: unknown): Family {
	if (v === null || v === undefined) return 'null';
	if (Array.isArray(v)) return 'array';
	if (typeof v === 'bigint') return 'number';
	if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string')
		return typeof v === 'boolean' ? 'boolean' : (typeof v as Family);
	return 'object';
}

/** Tells whether a key names an ID, which is never a fraction or a date: `EmployeeID`, `sub_id`, `ids`. */
const namesId = (key: string | undefined) =>
	key !== undefined && /^ids?$/.test(keyWords(key).at(-1) ?? '');

/** Tells whether the viewer reads a whole number as an amount that may have a fraction: money, a percentage. */
function mayHaveFraction(
	key: string | undefined,
	v: unknown,
	parent: unknown
): boolean {
	const { kind } = formatValue(key, v, parent);
	return (
		kind === 'percent'
		|| (kind === 'money' && !isWholeAmount(key ? keyWords(key) : [], parent))
	);
}

/** Takes in what a number says of its field: whether it is always whole, and rightly so. */
function visitNumber(
	n: Node,
	v: unknown,
	key: string | undefined,
	parent: unknown
) {
	const x = Number(v);
	if ((x !== 0 && x !== 1) || namesId(key)) n.counts = true;
	if (!Number.isInteger(x)) n.fractions++;
	else if (!n.amounts && !n.fractions && n.families.number <= AMOUNT_SAMPLE)
		n.amounts = mayHaveFraction(key, v, parent);
}

/** Finds the JSON Schema format a string fits, from the kind detection reads in it, when the validator agrees. */
function formatOf(key: string | undefined, s: string, parent: unknown) {
	const kind = formatValue(key, s, parent).kind;
	if (kind === 'date' && namesId(key)) return '';
	const name = FORMAT_OF_KIND[kind]?.(s);
	return name && formats[name]?.(s) ? name : '';
}

/** Tells whether an object of objects reads as a table keyed by name: `{ "cs-CZ": {…}, "de-DE": {…} }`. */
const isMap = (o: Record<string, unknown>) => {
	const values = Object.values(o);
	return (
		values.length >= 2
		&& values.every(isPlainObject)
		&& detectShape(o).kind === 'table'
	);
};

/** Finds the format a string fits: detected until the field's is settled, then checked against it. */
function fitOf(n: Node, key: string | undefined, s: string, parent: unknown) {
	if (n.format === undefined) return formatOf(key, s, parent);
	return n.format && formats[n.format](s) ? n.format : '';
}

function visit(n: Node, v: unknown, key: string | undefined, parent: unknown) {
	n.seen++;
	const family = familyOf(v);
	n.families[family]++;
	const samples = (n.samples[family] ??= []);
	if (samples.length < MAX_QUOTED) samples.push(v);
	if (family === 'number') visitNumber(n, v, key, parent);
	else if (family === 'string') {
		const s = v as string;
		if (n.strings) {
			n.strings.set(s, (n.strings.get(s) ?? 0) + 1);
			if (n.strings.size > MAX_DISTINCT) n.strings = undefined;
		}
		const fits = fitOf(n, key, s, parent);
		const seen = n.formats.get(fits) ?? { count: 0, samples: [] };
		seen.count++;
		if (seen.samples.length < MAX_QUOTED) seen.samples.push(s);
		n.formats.set(fits, seen);
		if (n.format === undefined && n.families.string >= FORMAT_SAMPLE)
			n.format = settled(n.formats, n.families.string)?.[0] ?? '';
	} else if (family === 'array') {
		n.items ??= node();
		for (const item of v as unknown[]) visit(n.items, item, key, v);
	} else if (family === 'object') {
		const o = v as Record<string, unknown>;
		for (const [k, value] of Object.entries(o)) {
			let child = n.props.get(k);
			if (!child) n.props.set(k, (child = node()));
			visit(child, value, k, o);
		}
		if (isMap(o)) {
			n.maps++;
			n.entries ??= node();
			for (const [k, value] of Object.entries(o)) visit(n.entries, value, k, o);
		}
	}
}

/** Decides whether `count` values breaking a restriction over `of` are few enough to be exceptions. */
const rare = (count: number, of: number) =>
	count <= Math.floor(of * EXCEPTION_SHARE);

/**
 * Tells whether a map's entries are records of one kind: all but a rare few have some field in common.
 * A DynamoDB item's fields don't, `{ "id": { "S": "a1" }, "total": { "N": "52" } }`: their keys are fields.
 */
const shareAField = ({ props, families: { object } }: Node) =>
	[...props.values()].some((p) => rare(object - p.seen, object));

/** Finds the format all but a rare few strings fit, with how many don't. */
function settled(
	byFormat: Node['formats'],
	strings: number
): [string, number] | undefined {
	for (const [name, { count }] of byFormat)
		if (name && rare(strings - count, strings)) return [name, strings - count];
	return undefined;
}

const count = (n: number) => n.toLocaleString('en-US');
const quote = (v: unknown) => stringify(v);
const plural = (n: number, one: string, many: string) =>
	`${count(n)} ${n === 1 ? one : many}`;
const FAMILY_NAMES: Record<Family, [string, string]> = {
	null: ['null', 'nulls'],
	boolean: ['boolean', 'booleans'],
	number: ['number', 'numbers'],
	string: ['string', 'strings'],
	array: ['list', 'lists'],
	object: ['object', 'objects']
};

/** Describes the values a restriction leaves out, a few quoted: `2 strings ("12.50", "n/a")`. */
const quoted = (what: string, values: unknown[] = []) =>
	values.length ? `${what} (${values.map(quote).join(', ')})` : what;

interface Emitted {
	schema: JsonSchema;
	exceptions: number;
	notes: string[];
}

/**
 * Writes the schema of the values `n` saw, and the notes on what it rests on. `said`: how many values
 * the note before these has counted already ("In all 1,200 items"), which these don't count again.
 */
function emit(
	n: Node,
	key: string | undefined,
	noun: string,
	said?: number
): Emitted {
	const schema: JsonSchema = {};
	const notes: string[] = [];
	let exceptions = 0;
	const f = n.families;
	const nonNull = n.seen - f.null;
	const present = (Object.keys(f) as Family[]).filter(
		(k) => k !== 'null' && f[k] > 0
	);
	// One type when all but a rare few values have it; the few are exceptions.
	const main = present.find((k) => rare(nonNull - f[k], n.seen));
	const types = main ? [main] : present;
	const left: string[] = [];
	let nullable = false;
	if (f.null && present.length && rare(f.null, n.seen)) {
		exceptions += f.null;
		left.push(plural(f.null, ...FAMILY_NAMES.null));
	} else if (f.null) nullable = true;
	if (main)
		for (const k of present)
			if (k !== main) {
				exceptions += f[k];
				left.push(quoted(plural(f[k], ...FAMILY_NAMES[k]), n.samples[k]));
			}
	const whole = types.includes('number') && n.fractions === 0;
	const integer = whole && n.counts && !n.amounts;
	const names = types.map((k) => (k === 'number' && integer ? 'integer' : k));
	// A field that is only ever null is one no value was seen of: a last page's `nextPage`.
	if (nullable && !present.length)
		notes.push('Always null here, so any value is allowed');
	else if (nullable) names.push('null');
	if (names.length) schema.type = names.length === 1 ? names[0] : names;
	if (whole) notes.push(wholeNote(n, said));
	if (left.length) notes.push(`Exceptions: ${left.join(', ')}`);

	if (types.includes('string')) {
		const format = settled(n.formats, f.string);
		const word = (s: string) =>
			!ADDRESS_OR_CODE.test(s)
			&& !SEPARATOR.test(s)
			&& !isNumeric(s)
			&& ENUM_KINDS.has(formatValue(key, s).kind);
		// Names, handles, people, prose and running things grow with the data, however few the
		// sample has.
		const named =
			key !== undefined
			&& (titleRank(key) >= NAME_RANK
				|| holdsPerson(key)
				|| NOT_ENUM_WORDS.has(keyWords(key).at(-1) ?? ''));
		const values = !format && !named && types.length === 1 && enumOf(n, word);
		if (format) {
			const [name, misses] = format;
			schema.format = name;
			exceptions += misses;
			const others = [...n.formats]
				.filter(([k]) => k !== name)
				.flatMap(([, s]) => s.samples)
				.slice(0, MAX_QUOTED);
			notes.push(formatNote(name, f.string, misses, others, said));
		} else if (values) {
			const [kept, misses, others] = values;
			schema.enum = nullable ? [...kept, null] : kept;
			exceptions += misses;
			const base =
				f.string === said
					? plural(kept.length, 'value', 'values')
					: `${plural(kept.length, 'value', 'values')} in ${count(f.string)} ${noun}`;
			notes.push(
				misses
					? `${base}, and ${quoted(plural(misses, 'other', 'others'), others)}`
					: base
			);
		}
	}

	if (types.includes('array') && n.items?.seen) {
		const items = emit(n.items, key, 'items');
		schema.items = withNotes(items);
		exceptions += items.exceptions;
	}

	if (types.includes('object')) {
		if (n.entries && n.maps === f.object && shareAField(n.entries)) {
			const values = emit(n.entries, undefined, 'entries');
			schema.additionalProperties = withNotes(values);
			exceptions += values.exceptions;
			notes.push(
				`Keyed by name: ${plural(n.entries.seen, 'entry', 'entries')}`
			);
		} else if (n.props.size) {
			const fields = fieldsOf(n, noun);
			schema.properties = fields.properties;
			if (fields.required.length) schema.required = fields.required;
			exceptions += fields.exceptions;
		}
	}
	return {
		schema,
		exceptions,
		notes
	};
}

/** Says how many numbers are whole, and why a fraction is allowed all the same; `said` as emit's. */
function wholeNote(
	{ families: { number }, counts, amounts }: Node,
	said?: number
) {
	const all = `All ${number === said ? '' : `${count(number)} `}are`;
	if (!counts)
		return `${number === 1 ? 'A' : all} 0 or 1, so fractions are allowed too`;
	const base = number === 1 ? 'A whole number' : `${all} whole numbers`;
	return amounts
		? `${base}, but money and percentages may have fractions`
		: base;
}

/** Says how many strings fit a format; `said` as emit's, not counted again. */
function formatNote(
	name: string,
	strings: number,
	misses: number,
	others: string[],
	said?: number
) {
	const again = strings !== said;
	if (!misses) {
		if (strings === 1) return `Fits ${name}`;
		return again ? `All ${count(strings)} fit ${name}` : `All fit ${name}`;
	}
	const fit = strings - misses;
	const not = `${count(misses)} ${misses === 1 ? "doesn't" : "don't"}`;
	const of = again ? ` of ${count(strings)}` : '';
	return `${count(fit)}${of} ${fit === 1 ? 'fits' : 'fit'} ${name}, and ${quoted(not, others)}`;
}

/** Describes an object's fields, required when all but a rare few of its objects have them. */
function fieldsOf(n: Node, noun: string) {
	const objects = n.families.object;
	const properties: JsonSchema = {};
	const required: string[] = [];
	let exceptions = 0;
	for (const [k, child] of n.props) {
		const missing = objects - child.seen;
		// One object can't tell a required field from one it happens to have.
		const isRequired = objects >= 2 && rare(missing, objects);
		// The presence note counts the values it is in, unless it counts those that lack it.
		const said =
			objects >= 2 && !(isRequired && missing) ? child.seen : undefined;
		const e = emit(child, k, noun, said);
		exceptions += e.exceptions;
		if (isRequired) {
			required.push(k);
			exceptions += missing;
		}
		if (objects >= 2)
			e.notes.unshift(presenceNote(child.seen, objects, noun, isRequired));
		setOwn(properties, k, withNotes(e));
	}
	return {
		properties,
		required,
		exceptions
	};
}

function presenceNote(
	seen: number,
	objects: number,
	noun: string,
	isRequired: boolean
) {
	const missing = objects - seen;
	if (!isRequired) return `In ${count(seen)} of ${count(objects)} ${noun}`;
	if (!missing) return `In all ${count(objects)} ${noun}`;
	return `${count(missing)} of ${count(objects)} ${noun} ${missing === 1 ? 'lacks' : 'lack'} it`;
}

/**
 * Finds the strings all but a rare few values are, most common first, when there are at least two and
 * at most ENUM_MAX_VALUES, each a short word: with how many values aren't one of them, and a few
 * of those quoted. One value alone is what this sample happens to hold, not a rule.
 */
function enumOf(
	n: Node,
	word: (s: string) => boolean
): [string[], number, string[]] | false {
	const total = n.families.string;
	if (!n.strings || total < ENUM_MIN_STRINGS) return false;
	const byCount = [...n.strings].sort((a, b) => b[1] - a[1]);
	let covered = 0;
	let k = 0;
	while (k < byCount.length && !rare(total - covered, total))
		covered += byCount[k++][1];
	const kept = byCount.slice(0, k).map(([s]) => s);
	if (
		kept.length < 2
		|| kept.length > ENUM_MAX_VALUES
		|| !kept.every((s) => s.length <= ENUM_MAX_LENGTH && word(s))
	)
		return false;
	const others = byCount.slice(k, k + MAX_QUOTED).map(([s]) => s);
	return [kept, total - covered, others];
}

const withNotes = ({ schema, notes }: Emitted): JsonSchema =>
	notes.length ? { $comment: notes.join('. '), ...schema } : schema;

/**
 * Builds the JSON Schema `value`'s data implies, with how many of its values the schema leaves
 * out. An enum when a field holds 2 to ENUM_MAX_VALUES words over at least ENUM_MIN_STRINGS
 * strings; required when all but EXCEPTION_SHARE of two or more objects have the field; a
 * format when the detection reads one JSON Schema defines and the validator agrees.
 */
export function schemaFromData(value: unknown): DataSchema {
	const root = node();
	visit(root, value, undefined, undefined);
	const e = emit(root, undefined, 'items');
	return {
		schema: {
			$schema: 'https://json-schema.org/draft/2020-12/schema',
			$comment: [
				'Written by Arbitrary UI from the data: each $comment says what a restriction rests on',
				...e.notes
			].join('. '),
			...e.schema
		},
		exceptions: e.exceptions
	};
}
