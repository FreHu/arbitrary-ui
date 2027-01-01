// Reads values a database export wraps in a one-field object to say their type, as the value:
// MongoDB Extended JSON (`{ "$date": … }`), DynamoDB (`{ "N": "12" }`), Firestore REST
// (`{ "timestampValue": … }`), and protobuf's `{ seconds, nanos }`.
import { isPlainObject, NUMBER_TEXT, numberOfText } from '../guards';
import { keyWords } from '../keys';
import { namesMoment } from '../values/dates';
import { namesSpan } from '../values/durations';
import { own } from '../record';

/** Marks a value that is not a wrapper. Distinct from undefined so `{ "NULL": true }` can stand for null. */
export const NOT_TYPED = Symbol('not typed');

const INTEGER = /^-?\d+$/;

/**
 * Reads a number written as text, as every parser does (numberOfText): an integer exactly, the rest
 * as the nearest number. One past a double's range (a decimal128's `"1E+400"`) stays as written.
 */
function numeric(s: unknown): number | bigint | string | typeof NOT_TYPED {
	if (typeof s === 'number') return s;
	if (typeof s !== 'string') return NOT_TYPED;
	const n = numberOfText(s);
	if (n !== undefined) return n;
	if (NUMBER_TEXT.test(s)) return s;
	// MongoDB's `$numberDouble` and Firestore's `doubleValue` write these as words.
	if (s === 'Infinity' || s === '-Infinity' || s === 'NaN') return Number(s);
	return NOT_TYPED;
}

/** Reads an integer written as text, for a wrapper that holds only integers (`$numberLong`). */
const integer = (v: unknown) =>
	typeof v === 'string' && INTEGER.test(v) ? numeric(v) : NOT_TYPED;

const text = (v: unknown) => (typeof v === 'string' ? v : NOT_TYPED);

const iso = (ms: number) => {
	const d = new Date(ms);
	return isNaN(d.getTime()) ? NOT_TYPED : d.toISOString();
};

/** Reads `{ "$date": "2024-…Z" }`, or `{ "$date": { "$numberLong": "<ms>" } }` outside 1970–9999. */
function mongoDate(v: unknown): unknown {
	if (typeof v === 'string') return v;
	if (typeof v === 'number') return iso(v);
	if (isPlainObject(v) && typeof v.$numberLong === 'string')
		return iso(Number(v.$numberLong));
	return NOT_TYPED;
}

const MONGO: Record<string, (v: unknown) => unknown> = {
	$oid: text,
	$date: mongoDate,
	$numberLong: integer,
	$numberInt: numeric,
	$numberDouble: numeric,
	$numberDecimal: numeric,
	$uuid: text,
	$symbol: text,
	// Seconds, and an ordinal within the second: the seconds are the time.
	$timestamp: (v) =>
		isPlainObject(v) && typeof v.t === 'number' ? iso(v.t * 1000) : NOT_TYPED
};

const DYNAMO: Record<string, (v: unknown) => unknown> = {
	S: text,
	N: (v) => (typeof v === 'string' ? numeric(v) : NOT_TYPED),
	BOOL: (v) => (typeof v === 'boolean' ? v : NOT_TYPED),
	NULL: (v) => (v === true ? null : NOT_TYPED),
	L: (v) => (Array.isArray(v) ? v : NOT_TYPED),
	M: (v) => (isPlainObject(v) ? v : NOT_TYPED),
	SS: (v) =>
		Array.isArray(v) && v.every((x) => typeof x === 'string') ? v : NOT_TYPED,
	NS: (v) => {
		const ns = Array.isArray(v) ? v.map(numeric) : [NOT_TYPED];
		return ns.includes(NOT_TYPED) ? NOT_TYPED : ns;
	}
};

const FIRESTORE: Record<string, (v: unknown) => unknown> = {
	stringValue: text,
	integerValue: integer,
	doubleValue: numeric,
	booleanValue: (v) => (typeof v === 'boolean' ? v : NOT_TYPED),
	nullValue: (v) => (v === null || v === 'NULL_VALUE' ? null : NOT_TYPED),
	timestampValue: text,
	referenceValue: text,
	bytesValue: text,
	geoPointValue: (v) =>
		isPlainObject(v) ? { lat: v.latitude, lng: v.longitude } : NOT_TYPED,
	// An empty array or map leaves out `values` or `fields`.
	arrayValue: (v) => {
		if (!isPlainObject(v)) return NOT_TYPED;
		return Array.isArray(v.values) ? v.values : [];
	},
	mapValue: (v) => {
		if (!isPlainObject(v)) return NOT_TYPED;
		return isPlainObject(v.fields) ? v.fields : {};
	}
};

/** The three never share a key. */
const READERS = {
	...MONGO,
	...DYNAMO,
	...FIRESTORE
};

const DOCUMENT_KEYS = new Set(['name', 'fields', 'createTime', 'updateTime']);

/**
 * Turns a Firestore document into one record: its id (the path's last segment), its fields, then its
 * times. As sent, the fields sit one level down, so a list of documents is a column of objects.
 */
function firestoreDocument(v: Record<string, unknown>): unknown {
	const { name, fields } = v;
	if (
		typeof name !== 'string'
		|| !/^projects\/[^/]+\/databases\/[^/]+\/documents\//.test(name)
		|| !isPlainObject(fields)
		|| !Object.keys(v).every((k) => DOCUMENT_KEYS.has(k))
	)
		return NOT_TYPED;
	return {
		id: name.slice(name.lastIndexOf('/') + 1),
		...fields,
		...(v.createTime !== undefined && { createTime: v.createTime }),
		...(v.updateTime !== undefined && { updateTime: v.updateTime })
	};
}

/**
 * Reads protobuf's `{ seconds, nanos }`, as Go's encoding/json writes both a Timestamp and a Duration:
 * a moment when the seconds fall in the epoch window (1973-2096) or the key names a time, an
 * ISO 8601 duration under a span key (`timeout`), else NOT_TYPED, to show as written.
 */
function protobufTime(
	seconds: number,
	nanos: number,
	key: string | undefined
): unknown {
	const words = key ? keyWords(key) : [];
	if (namesSpan(words)) {
		const s = (Math.abs(seconds) + Math.abs(nanos) / 1e9)
			.toFixed(9)
			.replace(/\.?0+$/, '');
		return `${seconds < 0 || nanos < 0 ? '-' : ''}PT${s}S`;
	}
	if ((seconds >= 1e8 && seconds < 4e9) || namesMoment(words))
		return iso(seconds * 1000 + nanos / 1e6);
	return NOT_TYPED;
}

/**
 * Returns the value a type wrapper holds, or NOT_TYPED when `v` isn't one. `key`, the field it sits
 * under, tells protobuf's moments from its spans.
 */
export function typedValue(v: unknown, key?: string): unknown {
	if (!isPlainObject(v)) return NOT_TYPED;
	const keys = Object.keys(v);
	if ('fields' in v) return firestoreDocument(v);
	if (
		keys.length === 2
		&& 'seconds' in v
		&& 'nanos' in v
		&& typeof v.nanos === 'number'
	) {
		const s = numeric(v.seconds);
		return typeof s === 'number' ? protobufTime(s, v.nanos, key) : NOT_TYPED;
	}
	if (keys.length !== 1) return NOT_TYPED;
	const [k] = keys;
	return Object.hasOwn(READERS, k) ? own(READERS, k)!(v[k]) : NOT_TYPED;
}
