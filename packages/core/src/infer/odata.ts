import { isPlainObject } from './guards';

/**
 * OData (SAP Gateway, SharePoint, Dynamics, Microsoft Graph) puts its own fields on every record
 * beside the data: `__metadata` with the record's URL, type and version tag (v2, v3 verbose), links
 * to related records it left out (`{"__deferred": {"uri": …}}`), and annotations (v4's
 * `@odata.id`, `Orders@odata.navigationLink`, v3's `odata.type`). A table starts their columns
 * hidden, still listed in its column menu.
 */

/**
 * Tells whether an object is an OData v2 or v3 record as JSON writes it, `__metadata` holding its
 * address or type: one whose decimals and times come as strings.
 */
export function isODataRecord(v: unknown): boolean {
	if (!isPlainObject(v) || !isPlainObject(v.__metadata)) return false;
	const m = v.__metadata;
	return typeof m.uri === 'string' || typeof m.type === 'string';
}

/**
 * Matches a decimal as OData v2 and v3 write `Edm.Decimal`, `Double` and `Single` in JSON, as text: a
 * point or an exponent, no leading zero. An integer in text is left as text: an `Edm.Int64` and a
 * string of digits (a phone extension) look the same there.
 */
export const ODATA_DECIMAL =
	/^-?(?:0|[1-9]\d*)(?:\.\d+(?:[eE][-+]?\d+)?|[eE][-+]?\d+)$/;

/** Matches OData v2 and v3's `Edm.Time`, a time of day written as a duration: `PT14H30M00S`. */
const EDM_TIME = /^PT(?:(\d{1,2})H)?(?:(\d{1,2})M)?(?:(\d{1,2})(?:\.\d+)?S)?$/;

/**
 * Reads OData v2 and v3's `Edm.Time` as the time of day it is: `PT14H30M00S` is `14:30:00`. Those
 * versions have no duration type, so in their data this form is a time; undefined for anything else.
 */
export function edmTimeOfDay(s: string): string | undefined {
	const m = s.length > 2 ? EDM_TIME.exec(s) : null;
	if (!m) return undefined;
	const two = (part: string | undefined) => (part ?? '0').padStart(2, '0');
	return `${two(m[1])}:${two(m[2])}:${two(m[3])}`;
}

/** Matches an OData annotation's key: `@odata.etag`, `Orders@odata.navigationLink` (v4), `odata.type` (v3). */
const ANNOTATION = /^(?:[^@]*@)?odata\./;

/** Matches the annotation that names a record's type, as v4 and v3 write it. */
const TYPE_ANNOTATION = /^@?odata\.type$/;

/** Tells whether a value is a link OData sends in place of related records it left out. */
const isDeferred = (v: unknown) =>
	isPlainObject(v)
	&& Object.keys(v).length === 1
	&& isPlainObject(v.__deferred);

/** Returns the record type a row's OData fields name: `__metadata.type`, or `@odata.type` / `odata.type`. */
function typeIn(cells: Record<string, unknown>, column: string): unknown {
	const v = cells[column];
	return column === '__metadata' && isPlainObject(v) ? v.type : v;
}

/** Tells whether rows name more than one record type in `column`: a mixed collection, people and employees. */
function typesDiffer(
	rows: readonly { cells: Record<string, unknown> }[],
	column: string
): boolean {
	const first = rows.length ? typeIn(rows[0].cells, column) : undefined;
	return rows.some((r) => typeIn(r.cells, column) !== first);
}

/**
 * Lists the columns that hold OData's own fields: `__metadata`, annotations, and columns every
 * filled cell of which is a deferred link. A column naming the record's type is left out when the
 * rows differ in it, as GraphQL's `__typename` is: then it tells them apart.
 */
export function odataColumns<C extends string>(
	rows: readonly { cells: Record<string, unknown> }[],
	columns: readonly C[]
): C[] {
	return columns.filter((c) => {
		const named = c === '__metadata' || ANNOTATION.test(c);
		if (named)
			return !(
				(c === '__metadata' || TYPE_ANNOTATION.test(c))
				&& typesDiffer(rows, c)
			);
		const filled = rows.map((r) => r.cells[c]).filter((v) => v != null);
		return filled.length > 0 && filled.every(isDeferred);
	});
}
