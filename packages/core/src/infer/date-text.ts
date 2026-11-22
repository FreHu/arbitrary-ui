// Tells a date written as text from other text, apart from the code that formats it: imports nothing, so
// the structure outline's single pass asks the same patterns the cells read with.

/** Matches an ISO 8601 date or date-time: `2024-03-05`, `2024-03-05T14:30:00Z`, `2024-03-05 14:30+01:00`. */
export const ISO_DATE =
	/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

/**
 * Matches a date as Microsoft's JSON writes it, `/Date(1700000000000)/`: milliseconds since 1970 in UTC,
 * negative before it. Old ASP.NET (WCF, ASMX, Json.NET's MicrosoftDateFormat) and OData v2 (SAP
 * Gateway, SharePoint, Dynamics CRM) send it; JSON escapes its slashes (`\/Date(…)\/`), which a CSV or
 * a log copied from the raw text keeps. A suffix after the number says where it was written, hours
 * and minutes from WCF (`+0100`), minutes from OData (`+0060`): the instant is the milliseconds
 * either way, so it is matched and not read.
 */
const MS_DATE = /^\\?\/Date\((-?\d{1,16})(?:[+-]\d{4})?\)\\?\/$/;

/** Holds the furthest a JavaScript Date reaches from 1970, in ms either way. */
const DATE_RANGE_MS = 8.64e15;

/** Returns the instant a `/Date(ms)/` string names, in ms; undefined for anything else. */
export function msDateMoment(s: string): number | undefined {
	const m = MS_DATE.exec(s);
	if (!m) return undefined;
	const ms = Number(m[1]);
	return Math.abs(ms) <= DATE_RANGE_MS ? ms : undefined;
}

/** Tells whether a string is a date written as text: ISO 8601, or `/Date(ms)/`. */
export const isDateText = (s: string) =>
	ISO_DATE.test(s) || msDateMoment(s) !== undefined;
