// Constructing Intl formatters dominates formatting cost, so reuse them.
const numberFormats = new Map<string, Intl.NumberFormat>();
const dateFormats = new Map<string, Intl.DateTimeFormat>();
const relativeFormats = new Map<string, Intl.RelativeTimeFormat>();

/**
 * Writes a formatter's cache key. Plain JSON.stringify: i18n/ imports nothing from infer/, and a
 * formatter's options hold no BigInt.
 */
const keyOf = (locale: string | undefined, o: object) =>
	// eslint-disable-next-line no-restricted-properties -- see above
	`${locale}|${JSON.stringify(o)}`;

export function numberFormat(
	locale: string | undefined,
	o: Intl.NumberFormatOptions
) {
	const k = keyOf(locale, o);
	let f = numberFormats.get(k);
	if (!f) numberFormats.set(k, (f = new Intl.NumberFormat(locale, o)));
	return f;
}

/** Formats a count with the locale's grouping: 12,000 or 12.000. */
export const formatCount = (n: number, locale: string | undefined) =>
	numberFormat(locale, {}).format(n);

/** Matches a locale that names its calendar itself (`th-TH-u-ca-buddhist`). */
const NAMES_CALENDAR = /-u-(?:[a-z0-9]+-)*ca-/i;

/**
 * Formats dates in the Gregorian calendar, whatever the locale's default (Thai reads 2567, Persian 1402):
 * the data, its filters and its date groups are Gregorian, and a label in another calendar names
 * a period the group doesn't span. A locale that names a calendar gets it.
 */
export function dateFormat(
	locale: string | undefined,
	o: Intl.DateTimeFormatOptions
) {
	const k = keyOf(locale, o);
	let f = dateFormats.get(k);
	if (!f) {
		const options = NAMES_CALENDAR.test(locale ?? '')
			? o
			: { calendar: 'gregory', ...o };
		dateFormats.set(k, (f = new Intl.DateTimeFormat(locale, options)));
	}
	return f;
}

const displayNames = new Map<string, Intl.DisplayNames>();

/**
 * Returns the name of a language (`pt-BR`), region (`CZ`) or calendar field (`quarter`, `weekOfYear`),
 * or undefined when it names none.
 */
export function displayName(
	locale: string | undefined,
	type: 'language' | 'region' | 'dateTimeField',
	code: string
): string | undefined {
	const k = `${locale}|${type}`;
	let names = displayNames.get(k);
	if (!names)
		displayNames.set(
			k,
			(names = new Intl.DisplayNames(locale, { type, fallback: 'none' }))
		);
	try {
		return names.of(code.replace(/_/g, '-'));
	} catch {
		return undefined;
	}
}

const listFormats = new Map<string, Intl.ListFormat>();

/** Joins items as "Prague, Brno and Oslo" or "Prague or Brno", in the language's own words and punctuation. */
export function formatList(
	locale: string | undefined,
	type: Intl.ListFormatType,
	items: string[]
): string {
	const k = `${locale}|${type}`;
	let f = listFormats.get(k);
	if (!f) listFormats.set(k, (f = new Intl.ListFormat(locale, { type })));
	return f.format(items);
}

/**
 * Joins items as formatList does, for a text that becomes a document's value: a no-break space some languages have after
 * their "and" is an ordinary one here, or the page would mark it as a hidden character of the data. Those inside an item stay.
 */
export function formatListInData(
	locale: string | undefined,
	type: Intl.ListFormatType,
	items: string[]
): string {
	return new Intl.ListFormat(locale, { type })
		.formatToParts(items)
		.map((p) =>
			p.type === 'literal' ? p.value.replaceAll('\u00a0', ' ') : p.value
		)
		.join('');
}

const durationFormats = new Map<string, Intl.DurationFormat>();

/**
 * Writes a length of time the way the language says it aloud, for a screen reader where the page shows a
 * clock's 1:32: "1 minute, 32 seconds". `tenths` keeps a short one's tenths: "2.5 seconds".
 */
export function spokenDuration(
	locale: string | undefined,
	seconds: number,
	tenths: boolean
): string {
	// Not known yet, a sound still loading: the page shows –:––, and nothing is said.
	if (!Number.isFinite(seconds)) return '';
	const s = Math.max(0, seconds);
	if (tenths)
		return numberFormat(locale, {
			style: 'unit',
			unit: 'second',
			unitDisplay: 'long',
			maximumFractionDigits: 1
		}).format(s);
	const whole = Math.floor(s);
	let f = durationFormats.get(locale ?? '');
	if (!f)
		durationFormats.set(
			locale ?? '',
			(f = new Intl.DurationFormat(locale, { style: 'long' }))
		);
	return (
		f.format({
			hours: Math.floor(whole / 3600),
			minutes: Math.floor(whole / 60) % 60,
			// Zero seconds alone would say nothing at all.
			seconds: whole % 60
		})
		|| numberFormat(locale, {
			style: 'unit',
			unit: 'second',
			unitDisplay: 'long'
		}).format(0)
	);
}

export function relativeFormat(locale: string | undefined) {
	let f = relativeFormats.get(locale ?? '');
	if (!f)
		relativeFormats.set(
			locale ?? '',
			(f = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }))
		);
	return f;
}
