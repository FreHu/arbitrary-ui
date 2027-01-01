import { isMeasure } from './values/measures';
import { columnUnit } from './values/column-unit';
import {
	ariaCount,
	ariaGlimpse,
	parseAriaSnapshot,
	type AriaNode
} from './formats/aria';
import { valueKinds, type ValueContext } from '../plugins';
import type { FormatKind, FieldOptions, PercentScale, SourceUnit } from './aui';
import {
	basisPointsOf,
	bitrateOf,
	bytesText,
	namesBytes
} from './values/bytes-and-rates';
import { codeAs, codeIn, type CodeLang } from './values/code';
import { repairCutJson } from './formats/cut-json';
import {
	durationFromOptions,
	numberAsDuration,
	SPAN_ANY,
	stringAsDuration,
	type ClockReading,
	durationText,
	parseDuration
} from './values/durations';
import {
	cutShortBase64Json,
	parseBase64Json,
	parseJwt
} from './formats/encoded';
import { groupedId, shortHash, shortIntegrity } from './values/identifiers';
import { edmTimeOfDay, isODataRecord, ODATA_DECIMAL } from './formats/odata';
import { globalId } from './formats/graphql';
import { displayName, formatCount, numberFormat } from '../i18n/intl';
import {
	HTTP_URL,
	isInternalKey,
	isPlainObject,
	NUMERIC_STRING
} from './guards';
import { parseJsonString } from './json';
import {
	imageFormatted,
	isImageLink,
	localImage,
	MIME_RE
} from './values/media';
import {
	asWritten,
	decimalsOf,
	formatNumber,
	groupingOf,
	numericOf,
	ownDecimals,
	percentText
} from './values/number-format';
import { isPrimitive, summarize } from './shape';
import { CSS_COLOR_NAMES } from './values/css-colors';
import { keyWords, wordsOf } from './keys';
import {
	coordinateDivisor,
	linkFor,
	linkItem,
	mapLink,
	shortUrl,
	siteLink,
	telLink
} from './values/links';
import {
	dateFromOptions,
	isYear,
	numberAsMoment,
	stringAsDate,
	zoneNow
} from './values/dates';
import { httpStatusOf } from './values/http-status';
import { multiplierOf, shownNumber } from './values/multiplier';
import {
	currencyFor,
	currencyBeside,
	formatMoney,
	isCurrency,
	minorDigits,
	MONEY_ANY,
	moneyOf,
	statesCurrency,
	namesAmount,
	namesRate,
	tokenAmount,
	wholeAmount
} from './values/money';
import {
	CHANGE_WORDS,
	digitsFor,
	marketNumber,
	PRICE_WORDS
} from './values/markets';
import { addressKey, isAddress, namesNoAddress } from './values/ip';
import { isUnread, writtenAmount, type WrittenAmount } from './values/numerals';
import {
	decimalPlacesIn,
	writtenAt,
	type DecimalText
} from './values/written-digits';
import {
	cellLook,
	clockText,
	numberLook,
	withLook,
	type NumberLook,
	type SignLook
} from './values/cell-looks';
import { unitOf } from './values/units';
import { formulaClock } from './formula/compile';
import type { FixedClock } from './formula/fixed-clock';
import { t } from '../i18n/language.svelte';
import { own as ownEntry } from './record';

type BuiltinKind =
	| 'null'
	| 'boolean'
	| 'plain'
	| 'money'
	| 'percent'
	| 'bytes'
	| 'duration'
	| 'number'
	| 'date'
	| 'link'
	| 'image'
	| 'email'
	| 'ip'
	| 'color'
	| 'chip'
	| 'json'
	| 'code'
	| 'aria'
	| 'markdown'
	| 'multiline'
	| 'text';
/** Names a built-in kind, or one a plugin adds (see plugins.ts). */
export type Kind = BuiltinKind | (string & {});

export const NAMED_TONES = ['good', 'bad', 'warn', 'neutral'] as const;
/** Names a tone, or a category hue for values that are just different from each other. */
export type Tone = (typeof NAMED_TONES)[number] | number;

/** Names the option that settles what an unclear value means, with the values it may take. */
export type UnclearFix =
	| { option: 'sourceZone' }
	| { option: 'sourceClock'; values: readonly ClockReading[] }
	| { option: 'sourceDecimalSeparator' }
	| { option: 'sourceUnit'; values: readonly SourceUnit[] };

export interface Formatted {
	kind: Kind;
	text: string;
	/** Holds the original value, for tooltips. */
	title?: string;
	href?: string;
	tone?: Tone;
	align?: 'right';
	/** Holds the parsed payload of a JSON string. */
	parsed?: unknown;
	/** Tells how the JSON was wrapped, when it wasn't plain text: base64, or a token's payload. */
	encoded?:
		| { as: 'base64' }
		| { as: 'jwt'; header: Record<string, unknown> }
		/**
		 * Marks JSON (or base64 JSON) cut short and closed where it stopped (`repairCutJson`): `at`, the
		 * path within `parsed` of the value the cut fell inside.
		 */
		| { as: 'cut'; base64?: true; at?: (string | number)[] };
	/** Marks an image carried in the value (a data URI): no link to open, `text` is its caption. */
	inline?: boolean;
	/** Holds an image's path beside the data file (`img/logo.png`), read from its folder when the host can. */
	local?: string;
	/**
	 * Holds code as a block (`kind: 'code'`): the language it lays out (CSS, SQL…), the language its file or options name
	 * (`ts`), which colors it where a grammar has it, and "CSS · 6 KB" to label it.
	 */
	code?: { lang?: CodeLang; language?: string; caption: string };
	/** Holds an accessibility tree (`kind: 'aria'`): its nodes, "ARIA · 34 nodes", and its headings. */
	aria?: { nodes: AriaNode[]; caption: string; glimpse: string };
	/** Holds what a plugin's kind carries for its component. */
	data?: unknown;
	/** Holds the truth value behind `kind: 'boolean'`: true is yes. */
	yes?: boolean;
	/**
	 * Holds the moment behind `kind: 'date'`: when, whether the text names a time of day, and the zone
	 * it is read in (UTC for a day alone). A copy for a spreadsheet writes it as the cell's date.
	 */
	moment?: { ms: number; time: boolean; zone?: string };
	/**
	 * Says the key or an option states what the number counts in (kb/s, kg, cents), whatever its size: a figure
	 * worked out from such numbers is written as they are (formatDerived).
	 */
	stated?: true;
	/** Marks text or title that goes stale as time passes ("3 days ago"): format it again now and then. */
	live?: true;
	/**
	 * Says why it shows only as written, though it may mean more: a duration that doesn't say its unit.
	 * The viewer marks its column.
	 */
	unclear?: string;
	/** Names the option that would say what an unclear value means, and the values it takes. */
	unclearFix?: UnclearFix;
	/**
	 * Says what is wrong with the value, for a warning mark beside it: it came damaged, and `text` is what could be
	 * read of it (the start of base64 JSON a tool cut short), or it is a date the calendar lacks.
	 */
	warning?: string;
	/** Says the sender hid the row or column the value is in: it shows faded, and says so. */
	hidden?: true;
	/** Holds the number of an amount written with its currency (`$9.50`), as its column reads it: what a spreadsheet takes. */
	amount?: number;
	/** Holds a percentage's scale, which a total or a chart's tick from its column keeps. */
	scale?: PercentScale;
}

export const DATE_FORMATS = [
	'auto',
	'date',
	'datetime',
	'time',
	'month',
	'relative',
	'iso'
] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];

export interface FormatOptions {
	locale?: string;
	timeZone?: string;
	/** Sets the style for date columns without their own `dateFormat` option. */
	dates?: 'absolute' | 'relative';
	/**
	 * Writes a date set to `relative` in full: the text is read at any time after it is written, when
	 * "5 days ago" would be wrong.
	 */
	lasting?: true;
	/** Sets "now" for relative dates, in ms; fixed in tests, else the moment of formatting. */
	now?: number;
	/** Fixes the day and moment formulas read (`today()`, `now()`): an exported page's. Unset, the reader's. */
	clock?: FixedClock;
	/** Told as a formula that reads the clock is compiled (CompileOptions): an exported page then says its day. */
	onclock?: (moment: boolean) => void;
	/** Tells which links show as words, leading nowhere: to files an exported page was made without. */
	linkAsWords?: (href: string) => boolean;
	/** Chooses headings as readable labels ("Order Number") or the property names ("orderNumber"). */
	keys?: 'labels' | 'names';
	/**
	 * Shows a wording the `values` option gives alone, without the value after it or in a link's tooltip: for a
	 * host's view of its own things, whose values are ids no reader knows (two folders of one name).
	 */
	namesAlone?: boolean;
}

const PLAIN_LAST = new Set([
	'id',
	'ids',
	'uuid',
	'guid',
	'key',
	'code',
	'sku',
	'ean',
	'isbn',
	'iban',
	'zip',
	'zipcode',
	'postcode',
	'postal',
	'phone',
	'tel',
	'mobile',
	'year',
	'port',
	'pin',
	'version',
	'ver',
	'no',
	'nr',
	'number',
	'num',
	'ref',
	'reference',
	'hash',
	'sha',
	'serial',
	'ip',
	'lat',
	'lng',
	'lon',
	'long',
	'latitude',
	'longitude',
	'index',
	'idx',
	'pid',
	'uid',
	'gid'
]);
/**
 * Lists the records a whole number named after one alone identifies: an `Order` column of 40213 is
 * order 40213, not forty thousand of something. Only the bare word: `orderTotal` and `sortOrder`
 * name something else.
 */
const RECORD_NAMES = new Set([
	'order',
	'invoice',
	'ticket',
	'issue',
	'receipt',
	'booking',
	'reservation',
	'shipment',
	'parcel',
	'transaction',
	'account',
	'customer',
	'employee',
	'member',
	'case',
	'claim',
	'policy',
	'contract',
	'quote'
]);
/** Tells whether a whole number is the number of the record its key alone names (RECORD_NAMES). */
const namesRecord = (words: readonly string[], n: number) =>
	words.length === 1 && RECORD_NAMES.has(words[0]) && Number.isInteger(n);
const COUNT_LAST = new Set(['count', 'qty', 'quantity', 'items', 'n']);
const PERCENT_ANY = new Set(['percent', 'percentage', 'pct']);
/**
 * Lists the words that make a number a fraction of one by its name. A bare share or progress may be
 * 0-100, and a ratio is mostly not a share at all: a Sharpe ratio, P/E, an aspect or compression ratio.
 */
const FRACTION_LAST = new Set(['probability', 'confidence']);
/** Lists the rates that are fractions: conversionRate. A bare rate is interest, tax, a price or per second. */
const RATE_OF = new Set([
	'conversion',
	'error',
	'success',
	'failure',
	'bounce',
	'churn',
	'click',
	'retention',
	'hit',
	'miss',
	'open',
	'win',
	'completion'
]);
/**
 * Lists the keys whose whole numbers are an enum's codes, not amounts (`status: 2`, `type: 4`): they
 * count, never sum. Ordered ones stay numbers, where a median means something (`level`, `priority`).
 */
const ENUM_NUMBER_LAST = new Set([
	'status',
	'state',
	'type',
	'kind',
	'category',
	'role',
	'mode',
	'phase'
]);
const CHIP_LAST = new Set([
	'status',
	'state',
	'type',
	'kind',
	'category',
	'role',
	'level',
	'priority',
	'stage',
	'tag',
	'label',
	'severity',
	'plan',
	'tier',
	'method',
	'mode',
	'env',
	'environment',
	'phase',
	'result',
	'outcome',
	'grade',
	'lang',
	'language',
	'country',
	'currency',
	'gender',
	'channel',
	'source',
	'provider',
	'platform'
]);
export const CHIP_LIST_LAST = new Set([
	'tags',
	'labels',
	'categories',
	'roles',
	'keywords',
	'topics',
	'flags',
	'permissions',
	'scopes',
	'features',
	'skills',
	'genres',
	'types',
	'statuses'
]);

const GOOD = new Set(
	'active ok success succeeded successful paid done complete completed approved enabled delivered shipped published online open healthy passed pass up live resolved available verified confirmed won yes true'.split(
		' '
	)
);
const BAD = new Set(
	'failed failure fail error errored err fatal crit alert emergency severe cancelled canceled rejected inactive disabled blocked overdue offline deleted closed down expired lost unpaid refused denied critical banned suspended no false'.split(
		' '
	)
);
const WARN = new Set(
	// Several words joined by _, as toneOf joins them: "on hold" and "on-hold" match on_hold.
	'pending waiting processing in_progress inprogress draft review queued warning warn partial scheduled on_hold onhold paused degraded trial new high'.split(
		' '
	)
);

/** Matches what markdown shows otherwise than as written: several lines, code, a link, a tag, emphasis of a word (not a `*.md`), a heading, a list. */
const MARKDOWN_MARK =
	/[`\n]|\]\(|\]\[|https?:|<[a-z/!]|~~|__|(?<![\p{L}\p{N}*_/])[*_]{1,3}[\p{L}\p{N}[]|^\s*(?:#{1,6}|[-*+>]|\d+[.)])\s/iu;
/** Matches an e-mail address that is all of a text, not a path or a repository (`git@github.com:a/b.js`). */
const EMAIL_RE = /^(?:mailto:)?[^\s@/\\:]+@[^\s@/\\:]+\.[a-z]{2,}$/i;
/** Matches colors: `#f80`, `#ff8800cc`, `rgb(255 136 0)`, `hsl(32, 100%, 50%)`, `oklch(0.75 0.18 60 / 50%)`. */
const COLOR_RE = (() => {
	const hex = '#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})';
	const n = '[-+]?[\\d.]+(?:e-?\\d+)?(?:%|deg|turn|rad|grad)?';
	const fn = `(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\\(\\s*${n}(?:(?:\\s*,\\s*|\\s+)${n}){2}(?:\\s*[,/]\\s*${n})?\\s*\\)`;
	return new RegExp(`^(?:${hex}|${fn})$`, 'i');
})();
/**
 * `#1201` is a color by syntax but an order or ticket number by habit: a hex of digits alone is
 * a color only under a key that says so.
 */
const DIGITS_HEX = /^#\d+$/;
const COLOR_WORDS = new Set([
	'color',
	'colour',
	'colors',
	'colours',
	'hex',
	'fill',
	'stroke',
	'background',
	'bg',
	'tint',
	'accent',
	'foreground',
	'fg'
]);

/** Lists hues for categorical chips, kept clear of the red/green/amber used for status tones. */
const CATEGORY_HUES = [190, 215, 240, 265, 290, 315, 340];

export function toneOf(text: string): Tone {
	const t = text
		.trim()
		.toLowerCase()
		.replace(/[-\s]+/g, ' ');
	if (GOOD.has(t)) return 'good';
	if (BAD.has(t)) return 'bad';
	if (WARN.has(t) || WARN.has(t.replace(/ /g, '_'))) return 'warn';
	let h = 0;
	for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
	return CATEGORY_HUES[Math.abs(h) % CATEGORY_HUES.length];
}

/**
 * Tells whether a value opened up would show nothing: empty, or a list of nothing but empty strings,
 * nulls and empty lists or objects (`[""]`, `[null]`, `{}`). Written out, such JSON at least shows
 * what is there.
 */
function showsNothing(v: unknown): boolean {
	if (v === null || v === '') return true;
	if (Array.isArray(v)) return v.every(showsNothing);
	return isPlainObject(v) && Object.keys(v).length === 0;
}

/** Returns the JSON a string holds, when opened up it shows something (showsNothing). */
export function nestedJson(s: string): unknown {
	const parsed = parseJsonString(s);
	return parsed === undefined || showsNothing(parsed) ? undefined : parsed;
}

/**
 * Reads a number as an enum's code, shown as a chip: an HTTP status in its class's tone with its
 * reason phrase, or a whole number under a key that names an enum (ENUM_NUMBER_LAST).
 */
function codeChip(
	words: readonly string[],
	n: number,
	raw: string
): Formatted | undefined {
	const http = httpStatusOf(words, n);
	if (http)
		return { kind: 'chip', text: raw, tone: http.tone, title: http.phrase };
	if (ENUM_NUMBER_LAST.has(words.at(-1) ?? '') && Number.isInteger(n))
		return { kind: 'chip', text: raw, tone: toneOf(raw) };
	return undefined;
}

export function isChipListKey(key: string | undefined): boolean {
	if (!key) return false;
	const last = keyWords(key).at(-1);
	return !!last && (CHIP_LIST_LAST.has(last) || CHIP_LAST.has(last));
}

/** Formats a money object as one amount: €24.90. */
export function formatMoneyObject(
	m: { amount: number; currency: string },
	o: FormatOptions = {}
): string {
	return formatValue('amount', m.amount, { currency: m.currency }, o).text;
}

/** Longer than this, or on more lines, text doesn't fit a table's column. */
const LONG_TEXT = 280;
const LONG_LINES = 4;

/**
 * Tells whether a value is too big for a table's column (an ARIA snapshot, code, paragraphs): a table shows a
 * glimpse in the cell and all of it in the row below.
 */
export const opensBelow = (f: Formatted) =>
	f.kind === 'aria'
	|| valueKinds().some((k) => k.opensBelow && k.kind === f.kind)
	|| f.kind === 'code'
	|| ((f.kind === 'text' || f.kind === 'multiline' || f.kind === 'markdown')
		&& (f.text.length > LONG_TEXT
			|| f.text.split('\n', LONG_LINES + 1).length > LONG_LINES));

/**
 * Multiplies a number by an option's multiplier; an integer past 2^53 stays exact under a whole one.
 * Returns anything else as it is.
 */
function scaledBy(value: unknown, multiplier: number): unknown {
	if (typeof value === 'number')
		return Number.isFinite(value) ? value * multiplier : value;
	if (typeof value !== 'bigint') return value;
	return Number.isInteger(multiplier)
		? value * BigInt(multiplier)
		: Number(value) * multiplier;
}

/**
 * Classifies and formats a primitive value. The key name and sibling fields drive the guess;
 * an explicit option overrides it. `heldAs`: the key `parent` holds the value under where that isn't its
 * name, as in a comparison's line, whose cells are named by their files.
 */
export function formatValue(
	key: string | undefined,
	value: unknown,
	parent?: unknown,
	o: FormatOptions = {},
	ofColumn?: FieldOptions,
	heldAs = key
): Formatted {
	const own =
		heldAs === undefined ? undefined : cellLook(parent, heldAs, ofColumn);
	const fieldOptions = own ? withLook(ofColumn, own) : ofColumn;
	// A format of numbers says nothing of a text in the same column.
	const look =
		typeof value === 'number' ? numberLook(fieldOptions?.look) : undefined;
	/** Says how the format has a number of this sign, where it isn't as a positive one with a minus. */
	const signed = look && signLook(look, value as number);
	const words = key ? wordsOf(key, fieldOptions) : [];
	// A price or amount keeps the data's digits; a change is signed and colored; -0 is 0.
	const zeroed = value === 0 ? 0 : value;
	const digits = digitsFor(fieldOptions, words, parent, zeroed);
	let shown =
		digits === undefined ? fieldOptions : { ...fieldOptions, decimals: digits };
	if (signed?.general)
		shown = {
			...shown,
			format: 'number',
			decimals: undefined,
			look: { ungrouped: 'short' }
		};
	// 1,234.5 is no year.
	if (shown?.look?.ungrouped === 'short' && !Number.isInteger(value))
		shown = { ...shown, look: undefined };
	if (signed?.decimals !== undefined)
		shown = { ...shown, decimals: signed.decimals };
	// A column written in thousands or 万元: scale it before it is read as a number.
	const multiplier = multiplierOf(shown);
	const times = signed?.general ? undefined : look?.times;
	const stored =
		multiplier === undefined && times === undefined
			? zeroed
			: scaledBy(zeroed, (multiplier ?? 1) * (times ?? 1));
	const scaled = signed ? Math.abs(stored as number) : stored;
	// The digits written in the file, where a double holds fewer, unless a multiplier changed the value.
	const written =
		heldAs !== undefined && scaled === value
			? writtenAt(parent, heldAs)
			: undefined;
	// Nothing to format: an empty string reads `""` whatever its option (an OpenAPI description's markdown).
	// A list or object has no format to take: as text it would read "[object Object]".
	const plain =
		quietText(value, fieldOptions)
		?? (shown?.format
		&& isPrimitive(scaled)
		&& scaled !== null
		&& scaled !== undefined
		&& scaled !== ''
			? formatAs(shown.format, scaled, words, parent, o, shown, written)
			: undefined)
		?? guess(words, scaled, parent, o, shown, written);
	const f = look
		? asLook(plain, look, signed)
		: onClock(plain, value, fieldOptions?.look);
	const raw =
		typeof zeroed === 'string'
		|| typeof zeroed === 'number'
		|| typeof zeroed === 'bigint'
		|| typeof zeroed === 'boolean'
			? String(zeroed)
			: undefined;
	const named =
		raw !== undefined ? ownEntry(fieldOptions?.values ?? {}, raw) : undefined;
	// Two values named alike (`P` and `PD`, both "Paid") each say which they are.
	const apart =
		named !== undefined
		&& !o.namesAlone
		&& sharedWording(fieldOptions?.values, named);
	// A chip named by `values` whose value as written says no good, bad or warn takes good, bad or
	// warn from its name: a log's `50` named `error` reads bad, as `error` written would. Its hue
	// otherwise stays the written value's, so the same data colors alike in every UI language.
	const namedTone =
		named !== undefined && f.kind === 'chip' && typeof f.tone === 'number'
			? toneOf(named)
			: undefined;
	const tone =
		(raw !== undefined && ownEntry(fieldOptions?.tones ?? {}, raw))
		|| ownEntry(fieldOptions?.tones ?? {}, f.text)
		|| (typeof namedTone === 'string' ? namedTone : undefined);
	let text = named ?? f.text;
	if (apart) text = withValue(text, f.text);
	if (fieldOptions?.look?.hidden === 'said')
		text = t('document.hiddenName', { name: text });
	// A change says which way it went; a price level never does.
	const numeric = numericOf(zeroed);
	const change =
		named === undefined
		&& numeric !== undefined
		&& words.some((w) => CHANGE_WORDS.has(w));
	// A format that says how a sign shows has said it.
	if (change && numeric > 0 && !/^[+-]/.test(text) && !writesSign(look))
		text = `+${text}`;
	let direction: Tone | undefined;
	if (change) {
		if (numeric > 0) direction = 'good';
		else if (numeric < 0) direction = 'bad';
	}
	// A link to a file an exported page was made without is its words.
	const leads = (href: string | undefined) =>
		href !== undefined && !o.linkAsWords?.(href);
	// A "link" option makes the cell a link to the address its formula gives for the item. An image's
	// href is its source, so a link would replace the image.
	const made =
		typeof fieldOptions?.link === 'string' && f.kind !== 'image'
			? linkFor(
					fieldOptions.link,
					linkItem(parent, key, value),
					formulaClock(o)
				)
			: undefined;
	const link = made && leads(made.href) ? made : undefined;
	// A tooltip repeating what the cell already shows is noise; a named value shows the raw one.
	let title = named !== undefined && !apart ? f.text : f.title;
	if (apart) title = undefined;
	if (named === undefined && f.title === f.text) title = undefined;
	// A scaled cell says what the data holds and the scale it was read at.
	if (multiplier !== undefined && scaled !== zeroed)
		title = `${raw} × ${multiplier}`;
	// What the format shows in millions is a value of its own.
	else if (look && named === undefined) title = raw;
	// A link's tooltip says where it goes, instead.
	let tooltip = link ? link.title : title;
	if (!link && title === text) tooltip = undefined;
	// "Open {id}" would name an id no reader knows; the link's text says what it opens.
	if (link && named !== undefined && o.namesAlone) tooltip = undefined;
	const hidden = fieldOptions?.look?.hidden ?? signed?.hidden;
	// Negative money is red however its format marks it: `$30 down` as `-$30`.
	const inRed = f.kind === 'money' && signed && (value as number) < 0;
	// A masked value (`mask` option, bulleted in mask.ts) links nowhere: `mailto:j•••@example.com` or
	// a link template filled with bullets would only lead to a wrong address.
	const masked = raw?.includes('•') && f.kind !== 'image';
	return {
		...f,
		text,
		...(hidden && { hidden: true as const }),
		title: masked ? undefined : tooltip,
		href: masked ? undefined : (link?.href ?? f.href),
		tone:
			tone && (f.kind === 'chip' || f.kind === 'boolean')
				? tone
				: (direction ?? (inRed ? 'bad' : f.tone))
	};
}

/** Words a cell that says why it has no value: an error such as `#N/A`, or a formula its file saved no result for. */
function quietText(
	value: unknown,
	fieldOptions: FieldOptions | undefined
): Formatted | undefined {
	const { quiet, formula } = fieldOptions?.look ?? {};
	if (quiet && typeof value === 'string') return { kind: 'null', text: value };
	return formula !== undefined && value === null && !fieldOptions?.mask
		? { kind: 'null', text: formula }
		: undefined;
}

/** Gives the format's own section for the sign of a number, the positive one's for a zero without its own. */
const signLook = (look: NumberLook, n: number): SignLook | undefined => {
	if (n < 0) return look.negative;
	return n === 0 ? look.zero : undefined;
};

/** Tells whether a format writes something for a number's sign: `3 down`, `▲6.7%`. */
const writesSign = (look: NumberLook | undefined) =>
	!!look && [look.before, look.negative].some((x) => x !== undefined);

/**
 * Writes a formatted number as its file's number format has it: its unit after it, what the section for its sign
 * writes around it. `signed` holds that section, where it has one.
 */
function asLook(
	f: Formatted,
	look: NumberLook,
	signed: SignLook | undefined
): Formatted {
	if (signed?.text !== undefined)
		return { ...f, text: signed.text, stated: true };
	const { before = '', after = '' } = signed ?? look;
	const minus = /^[-−]/.exec(f.text)?.[0] ?? '';
	return {
		...f,
		// Codes in a font whose digits line up, as they are written.
		...(look.digits !== undefined
			&& f.kind === 'number' && { kind: 'plain' as const }),
		text: `${minus}${before}${f.text.slice(minus.length)}${after}`,
		stated: true
	};
}

/** Writes a length of time stated as text on the clock its file's format has it on. */
function onClock(
	f: Formatted,
	value: unknown,
	look: NumberLook | undefined
): Formatted {
	if (!look?.clock || f.kind !== 'duration' || typeof value !== 'string')
		return f;
	const length = parseDuration(value, true);
	return length ? { ...f, text: clockText(length.ms, look.clock) } : f;
}

/** Remembers, for each map the `values` option gives, the wordings more than one value reads as. */
const SHARED = new WeakMap<object, ReadonlySet<string>>();

/**
 * Tells whether `values` gives `wording` to more than one value: `{ "P": "Paid", "PD": "Paid" }`.
 * Shown alike, two groups or two choices of a filter couldn't be told apart.
 */
export function sharedWording(
	values: Readonly<Record<string, string>> | undefined,
	wording: string
): boolean {
	if (!values) return false;
	let shared = SHARED.get(values);
	if (!shared) {
		const seen = new Set<string>();
		const twice = new Set<string>();
		for (const w of Object.values(values))
			if (seen.has(w)) twice.add(w);
			else seen.add(w);
		SHARED.set(values, (shared = twice));
	}
	return shared.has(wording);
}

/** Writes a wording several values share with the value it stands for: `Paid · PD`. */
export const withValue = (wording: string, value: string) =>
	`${wording} · ${value}`;

/**
 * Gives the name the `values` option has for a value, as a cell shows it: beside the value where two share
 * the name. Undefined for a value without one.
 */
export function valueName(
	value: unknown,
	fieldOptions: FieldOptions | undefined
): string | undefined {
	if (!isPrimitive(value) || value === null || value === undefined)
		return undefined;
	const written = String(value);
	const values = fieldOptions?.values;
	const name =
		values && Object.hasOwn(values, written) ? values[written] : undefined;
	return name !== undefined && sharedWording(values, name)
		? withValue(name, written)
		: name;
}

/**
 * Lists the words before an ISO 3166 country code. A bare `region` isn't one: it is a market (NA, LATAM),
 * a game server, a cloud region or a state (`addressRegion: "CA"` is California, not Canada);
 * `regionCode` is a country, as YouTube and Google use it.
 */
const COUNTRY_WORDS = new Set(['country', 'nationality', 'citizenship']);
const LANGUAGE_WORDS = new Set(['lang', 'language', 'locale']);

const namesCountry = (words: readonly string[]) =>
	words.some((w) => COUNTRY_WORDS.has(w))
	|| (words.at(-1) === 'code' && words.at(-2) === 'region');

/** Finds the name behind a code: "Czechia" for `country: "CZ"`, "French" for `lang: "fr"`. */
function codeName(
	words: readonly string[],
	s: string,
	locale: string | undefined
): string | undefined {
	if (s.length > 16) return undefined;
	if (namesCountry(words))
		return /^[a-z]{2}$/i.test(s)
			? displayName(locale, 'region', s.toUpperCase())
			: undefined;
	if (words.some((w) => LANGUAGE_WORDS.has(w)))
		return displayName(locale, 'language', s);
	return undefined;
}

/** Labels a locale code ("French (fr)") in the UI locale; the bare code when it isn't a language. */
export function languageLabel(code: string, locale?: string): string {
	const name = displayName(locale, 'language', code);
	return name ? `${name} (${code})` : code;
}

/**
 * Returns the raw key, as a tooltip for its label, only when the label hides it: "Qty" for `items`
 * shows `items`; "Order number" for `orderNumber` shows nothing.
 */
export function keyTooltip(key: string, label: string): string | undefined {
	// Internal columns (row keys, counts…) have no key worth showing.
	if (isInternalKey(key)) return undefined;
	const squash = (s: string) => s.toLowerCase().replace(/[\s_\-.]/g, '');
	return squash(key) === squash(label) ? undefined : key;
}

/** Lists what `"format": "boolean"` reads as yes and as no, lowercase: a boolean, 1 or 0, the usual words. */
const YES_WORDS = new Set(['true', '1', 'yes', 'y', 'on']);
const NO_WORDS = new Set(['false', '0', 'no', 'n', 'off']);

const boolText = (b: boolean): Formatted => ({
	kind: 'boolean',
	text: b ? t('value.yes') : t('value.no'),
	yes: b,
	tone: b ? 'good' : 'neutral'
});

/**
 * Finds the scale a percentage's number is on: the option's, a stated range's, or 0-100 above 1. At 1 or
 * below it may be either, 0.5 being half or half a percent: undefined.
 */
function percentScale(
	n: number,
	fieldOptions?: FieldOptions
): PercentScale | undefined {
	const stated = fieldOptions?.sourceUnit;
	if (stated === 'fraction' || stated === 'percent') return stated;
	const top = fieldOptions?.range?.[1];
	if (top !== undefined) return top <= 1 ? 'fraction' : 'percent';
	return Math.abs(n) > 1 ? 'percent' : undefined;
}

/** Tells whether the options say a number counts as a percentage, though none names a format. */
const statesPercent = (o: FieldOptions | undefined) =>
	o?.sourceUnit === 'fraction' || o?.sourceUnit === 'percent';

/** Formats a percentage on its scale; one whose scale its value can't tell shows as written, marked. */
function percentOf(
	n: number,
	raw: string,
	o: FormatOptions,
	fieldOptions?: FieldOptions,
	digits?: Intl.NumberFormatOptions
): Formatted {
	const scale = percentScale(n, fieldOptions);
	if (scale) return percentText(n, scale, raw, o, digits);
	if (n === 0)
		return { ...percentText(0, 'fraction', raw, o, digits), scale: undefined };
	return asWritten(n, t('value.percentScaleUnclear'), o, {
		option: 'sourceUnit',
		values: ['fraction', 'percent']
	});
}

/** Holds one of a column's numbers, in its row. */
export interface Sample {
	value: unknown;
	parent: unknown;
	/** Holds the options a figure over the column's numbers shows by, where cells have looks of their own (figureOptions). */
	options?: FieldOptions;
	/** Finds the column's number with the most decimals, for a figure that adds them up. */
	precise?: () => Omit<Sample, 'precise'> | undefined;
	/**
	 * Finds the amount with the most decimals of all the column's, whole ones too, one written `1,045.50` as its
	 * number. None where texts state a unit of their own.
	 */
	finest?: () => Omit<Sample, 'finest'> | undefined;
	/** Gives the share, 0 to 1, of the column's numbers `is` holds for, each given with its row. */
	share?: (is: (n: number, parent: unknown) => boolean) => number;
}

/** Tells whether a number fills all the digits a double holds for certain, as a third of a large one does: it was cut. */
const isEndless = (n: number) =>
	!Number.isInteger(n) && !/0(?:e|$)/.test(Math.abs(n).toPrecision(15));

/**
 * Rounds a figure over a column of numbers to one decimal more than the values have, as a median or a deviation is,
 * or to its first digit where that would leave 0. Money of 1 or more keeps to the decimals of its values, its
 * currency's at least: €598.86, as €598.864 could be read as thousands. Only a division leaves more: a sum has no more
 * decimals than the values, and the lowest is one of them. `settled` is how the column's cells read.
 */
function roundedFigure(
	key: string,
	figure: number,
	sample: Sample,
	settled: Formatted | undefined,
	fieldOptions: FieldOptions | undefined
): number {
	const like = sample.finest?.();
	const money = moneyOf(like?.value);
	const value = money?.amount ?? numericOf(like?.value);
	if (
		value === undefined
		|| fieldOptions?.decimals !== undefined
		|| !(
			settled?.kind === 'money'
			|| (settled?.kind === 'number' && !settled.stated)
		)
	)
		return figure;
	const whole = (n: number) =>
		settled.kind === 'money' && !money
			? wholeAmount(
					shownNumber(n, fieldOptions),
					wordsOf(key, fieldOptions),
					like?.parent,
					fieldOptions
				)
			: { amount: shownNumber(n, fieldOptions), currency: money?.currency };
	const { amount, currency } = whole(figure);
	const own = ownDecimals(whole(value).amount);
	if (ownDecimals(amount) <= own) return figure;
	const isMoney = settled.kind === 'money';
	const digits = Math.max(
		isMoney && Math.abs(amount) >= 1 ? own : own + 1,
		-Math.floor(Math.log10(Math.abs(amount))),
		isMoney ? minorDigits(currency) : 0
	);
	// Back in the unit the cells count in: cents, say.
	return Number(
		(Number(amount.toFixed(digits)) * (figure / amount)).toPrecision(15)
	);
}

/**
 * Writes a figure of plain numbers with the digits its cells would show, six at most. One that doesn't end
 * there, as a chart's tick may not, gets three, or as many as `like`, one of the numbers, has.
 */
function figureText(
	n: number,
	like: () => number,
	o: FormatOptions,
	fieldOptions: FieldOptions | undefined
): string {
	if (n !== 0 && Math.abs(n) < 1e-6) return formatNumber(n, o, undefined);
	return numberFormat(o.locale, {
		...groupingOf(fieldOptions),
		maximumFractionDigits: isEndless(n)
			? Math.min(6, Math.max(3, ownDecimals(like())))
			: 6
	}).format(n);
}

/**
 * Formats `figure`, a number computed from a column (its total, an average, a chart's tick), in the kind and scale
 * the column's values settled on: `sample`, one of them in its row. Guessed afresh from its own
 * size it crossed the cutoffs a guess goes by: sizes of 500 and 700 totalled "1.2 KB", percents
 * of 0.5 and 0.7 "1.2%", ten gene positions a date in 1976. `n` is worked out from the data's numbers: a
 * `multiplier` that scales the cells scales it too.
 */
export function formatDerived(
	key: string,
	figure: number,
	sample: Sample | undefined,
	parent: unknown,
	o: FormatOptions = {},
	ofColumn?: FieldOptions
): Formatted {
	// A figure over cells that each show their own way shows as the ones it counts do.
	const own =
		sample && !sample.options && cellLook(sample.parent, key, ofColumn);
	const given = own ? withLook(ofColumn, own) : (sample?.options ?? ofColumn);
	/** Holds the options for `n`, which has the multiplier in it: 1 where one is stated, so the key's scale isn't asked. */
	const fieldOptions = given && {
		...given,
		multiplier: given.multiplier === undefined ? undefined : 1
	};
	const words = wordsOf(key, given);
	const settled =
		sample
		&& (typeof sample.value === 'number'
			|| typeof sample.value === 'string'
			|| moneyOf(sample.value))
			? formatValue(key, sample.value, sample.parent, o, given)
			: undefined;
	const rounded = sample
		? roundedFigure(key, figure, sample, settled, given)
		: figure;
	const n = shownNumber(rounded, given);
	const raw = String(n);
	// A length written as text says its own unit: a figure over such cells counts in milliseconds, unless the
	// column's numbers count in another (textAmounts).
	if (
		typeof sample?.value === 'string'
		&& settled?.kind === 'duration'
		&& columnUnit(key, given) === undefined
	)
		return given?.look?.clock
			? { ...durationText(n, o), text: clockText(n, given.look.clock) }
			: durationText(n, o);
	// The total and the ticks keep the column's digits, not their own size's.
	let digits = sample
		? digitsFor(given, words, sample.parent, sample.value)
		: undefined;
	// A total has the digits of its most precise value: 1 and 2.375 add up to 3.375, not 3.
	const precise = digits === undefined ? undefined : sample?.precise?.();
	if (precise)
		digits = Math.max(
			digits!,
			digitsFor(given, words, precise.parent, precise.value) ?? 0
		);
	if (digits !== undefined && rounded !== figure)
		digits = Math.max(digits, Math.min(6, ownDecimals(n)));
	const decimals = fieldOptions?.decimals ?? digits;
	// What a file's format writes around its numbers, it writes around their total.
	if (settled && numberLook(given?.look))
		return formatValue(key, n, parent, o, fieldOptions);
	switch (settled?.kind) {
		case 'number':
			if (settled.stated) return formatValue(key, n, parent, o, fieldOptions);
			return {
				kind: 'number',
				text:
					decimals === undefined
						? figureText(
								n,
								() => numericOf((sample!.precise?.() ?? sample!).value) ?? 0,
								o,
								fieldOptions
							)
						: numberFormat(
								o.locale,
								decimalsOf({ ...fieldOptions, decimals }, 6)
							).format(n),
				title: settled.unclear,
				unclear: settled.unclear,
				unclearFix: settled.unclearFix,
				align: 'right'
			};
		case 'bytes':
			return bytesText(n, raw, o);
		case 'percent':
			// Percentages written as text count in the scale the column states, else as written.
			return settled.scale
				? percentText(
						n,
						given?.sourceUnit === 'fraction' ? 'fraction' : settled.scale,
						raw,
						o,
						fieldOptions?.decimals === undefined
							? undefined
							: decimalsOf(fieldOptions, 2)
					)
				: formatValue(key, n, parent, o, fieldOptions);
		default:
			if (settled?.kind !== 'money')
				return formatValue(key, n, parent, o, fieldOptions);
			// A total of a money column stays money when the rows share no currency to name:
			// formatMoney takes the column's kind, which the marker already told the reader.
			return moneyFigure(
				n,
				words,
				parent,
				o,
				raw,
				fieldOptions,
				sample!,
				ofColumn
			);
	}
}

/**
 * Writes a figure over a column of money. Cells that hold their amount with its currency count in that currency's own
 * unit, whatever the item around them says of its amounts, and so does a figure over them. Digits past the
 * currency's that its cells bring in show where most of them have some: one price of $1.23456789 among
 * ordinary ones doesn't make a long total.
 */
function moneyFigure(
	n: number,
	words: readonly string[],
	parent: unknown,
	o: FormatOptions,
	raw: string,
	fieldOptions: FieldOptions | undefined,
	sample: Sample,
	ofColumn: FieldOptions | undefined
): Formatted {
	const inOwn = statesCurrency(sample.value, ofColumn);
	const [names, around] = inOwn
		? [['amount'], { currency: currencyFor(words, parent) }]
		: [words, parent];
	const { amount, currency } = wholeAmount(n, names, around, fieldOptions);
	const usual = minorDigits(currency);
	/** Tells whether a cell's amount has digits past its currency's. */
	const isFine = (v: number, cells: unknown) => {
		const own = shownNumber(v, sample.options ?? ofColumn);
		return (
			ownDecimals(
				inOwn ? own : wholeAmount(own, names, cells, fieldOptions).amount
			) > usual
		);
	};
	let cut = false;
	if (
		fieldOptions?.decimals === undefined
		&& (!currency || isCurrency(currency))
		&& Math.abs(amount) >= 10 ** -usual
		&& ownDecimals(amount) > usual
	) {
		// The lowest price, or a median, is one cell's: it reads as that cell does.
		let isCell = false;
		const fine =
			sample.share?.((v, cells) => {
				isCell ||= shownNumber(v, sample.options ?? ofColumn) === n;
				return isFine(v, cells);
			}) ?? 0;
		cut = !isCell && fine > 0 && fine <= 0.5;
	}
	return formatMoney(
		n,
		names,
		around,
		o,
		raw,
		cut ? { ...fieldOptions, decimals: usual } : fieldOptions,
		true
	);
}

/** Shows `ann@example.com` or `mailto:ann@example.com` as the address. */
function emailText(s: string): Formatted {
	const address = s.replace(/^mailto:/i, '');
	return {
		kind: 'email',
		text: address,
		href: `mailto:${address}`
	};
}

/** Formats as the kind the options ask for, or returns undefined when the value can't be shown that way. */
function formatAs(
	kind: FormatKind,
	value: unknown,
	words: readonly string[],
	parent: unknown,
	o: FormatOptions,
	fieldOptions: FieldOptions,
	written?: DecimalText
): Formatted | undefined {
	const raw = written ?? String(value);
	const n = numericOf(value);
	// Formatted digit for digit: the digits written, or an integer past 2^53's own.
	const exact =
		written
		?? (typeof value === 'bigint' ? (`${value}` as DecimalText) : undefined);
	const num = (f: () => Formatted) => (n === undefined ? undefined : f());
	switch (kind) {
		case 'markdown':
			return typeof value === 'string'
				? { kind: 'markdown', text: value }
				: undefined;
		case 'text':
			return { kind: 'text', text: raw };
		case 'plain':
			return { kind: 'plain', text: raw };
		// As written: a CSV column under this format is read as its text (versionColumns).
		case 'version':
			return { kind: 'plain', text: raw };
		case 'code':
			// The language the options name, as said; else one it knows (CSS, SQL…) as a block, and
			// anything else, a shell command or an expression, as it is in the code font.
			if (typeof value === 'string' && fieldOptions?.language)
				return codeAs(value, fieldOptions.language, o);
			return (
				(typeof value === 'string' && codeIn(value, o)) || {
					kind: 'code',
					text: raw
				}
			);
		case 'number':
			return num(
				() =>
					(isMeasure(fieldOptions.sourceUnit)
						? inUnit(n!, raw, words, o, fieldOptions, exact)
						: undefined) ?? {
						kind: 'number',
						text: formatNumber(exact ?? n!, o, fieldOptions),
						title: raw,
						align: 'right'
					}
			);
		case 'money':
			return num(() =>
				formatMoney(n!, words, parent, o, raw, fieldOptions, true, exact)
			);
		case 'percent':
			return num(() =>
				percentOf(n!, raw, o, fieldOptions, decimalsOf(fieldOptions, 2))
			);
		case 'bytes':
			return num(() => bytesText(n!, raw, o));
		case 'duration':
			return durationFromOptions(value, n, raw, o, fieldOptions);
		case 'date':
			return dateFromOptions(value, n, raw, words, o, fieldOptions);
		case 'chip': {
			const http = n === undefined ? undefined : httpStatusOf(words, n);
			return {
				kind: 'chip',
				text: raw,
				tone: http?.tone ?? toneOf(raw),
				title: http?.phrase
			};
		}
		case 'boolean': {
			// Only a yes or no as written: "delivered" is no answer to either.
			const word = raw.trim().toLowerCase();
			if (YES_WORDS.has(word)) return boolText(true);
			if (NO_WORDS.has(word)) return boolText(false);
			return undefined;
		}
		case 'link':
		case 'image':
			if (kind === 'image' && typeof value === 'string') {
				const inline = imageFormatted(value, o);
				if (inline) return inline;
			}
			return typeof value === 'string' && HTTP_URL.test(value)
				? {
						kind,
						text: kind === 'link' ? shortUrl(value) : value,
						title: value,
						href: value
					}
				: undefined;
		case 'email':
			// Only an address: anything else would become a mailto link nobody can write to.
			return EMAIL_RE.test(raw.trim()) ? emailText(raw.trim()) : undefined;
		case 'ip':
			return addressKey(raw) === undefined
				? undefined
				: { kind: 'ip', text: raw };
		case 'color': {
			// A color CSS reads: anything else would show an empty swatch.
			const c = raw.trim();
			return COLOR_RE.test(c) || CSS_COLOR_NAMES.has(c.toLowerCase())
				? { kind: 'color', text: c }
				: undefined;
		}
		case 'json': {
			const parsed =
				typeof value === 'string' ? parseJsonString(value) : undefined;
			return parsed === undefined
				? undefined
				: {
						kind: 'json',
						text: raw,
						parsed
					};
		}
		default:
			return valueKinds()
				.find((k) => k.kind === kind)
				?.fromOptions?.(value, {
					words,
					parent,
					o,
					fieldOptions
				});
	}
}

/**
 * Tells whether a key names an HTTP entity tag (ETag), a version the server gives a record:
 * `etag`, `ETag`, `eTag`, `e_tag`, `_etag` (Cosmos DB), `@odata.etag`. A key's words split
 * `ETag` into `e` and `tag`.
 */
function namesEntityTag(words: readonly string[]): boolean {
	const last = words.at(-1);
	return last === 'etag' || (last === 'tag' && words.at(-2) === 'e');
}

/** Matches a weak entity tag, `W/"…"`: a version equal in content, not byte for byte. */
const WEAK_ENTITY_TAG = /^W\/"[^"]*"$/;

/** Shows an entity tag as written, its tooltip saying it's a version and whether a weak one. */
function versionTag(s: string): Formatted {
	return {
		kind: 'plain',
		text: s,
		title: t(
			WEAK_ENTITY_TAG.test(s) ? 'value.versionTagWeak' : 'value.versionTag'
		)
	};
}

/** Shows a number whose key says it is a share of one (`conversionRate`), or a size in bytes; undefined for any other. */
function fractionOrBytes(
	n: number,
	raw: string,
	words: readonly string[],
	o: FormatOptions
): Formatted | undefined {
	const last = words.at(-1) ?? '';
	const names =
		FRACTION_LAST.has(last)
		|| (last === 'rate' && words.some((w) => RATE_OF.has(w)));
	if (names && Math.abs(n) <= 1) return percentText(n, 'fraction', raw, o);
	return namesBytes(words) ? bytesText(n, raw, o) : undefined;
}

/** Shows a number whose key names its unit (`weightKg`) with it; undefined for any other. */
function inUnit(
	n: number,
	raw: string,
	words: readonly string[],
	o: FormatOptions,
	fieldOptions: FieldOptions | undefined,
	written?: DecimalText
): Formatted | undefined {
	const unit = words.some((w) => SPAN_ANY.has(w)) ? undefined : unitOf(words);
	return (
		unit && {
			kind: 'number',
			stated: true,
			text:
				'intl' in unit
					? numberFormat(o.locale, {
							style: 'unit',
							unit: unit.intl,
							...decimalsOf(fieldOptions, 2)
						}).format(n)
					: `${formatNumber(written ?? n, o, fieldOptions)} ${unit.label}`,
			title: raw,
			align: 'right'
		}
	);
}

/**
 * Shows an amount written as text as its file writes it, whatever is read of it. A percentage and a number in groups that
 * read one way (`1,234.50`) are written as the reader's locale does, and so is money whose options say how it shows.
 */
function amountText(
	{ n, kind, currency, signed }: WrittenAmount,
	raw: string,
	words: readonly string[],
	parent: unknown,
	o: FormatOptions,
	fieldOptions: FieldOptions | undefined
): Formatted {
	const asked = fieldOptions?.format || fieldOptions?.decimals !== undefined;
	if (kind === 'percent' && !signed && !raw.includes(','))
		return percentText(n, 'percent', raw, o);
	if (
		kind === 'grouped'
		&& !signed
		&& /^-?\d+[,.]/.test(raw)
		&& writtenAmount(raw, undefined)
	)
		return namesAmount(words, fieldOptions)
			? formatMoney(n, words, parent, o, raw, fieldOptions)
			: {
					kind: 'number',
					text: formatNumber(n, o, fieldOptions),
					title: raw,
					align: 'right'
				};
	if (currency && asked)
		// It says its unit by itself: neither its key's cents nor a multiplier is asked.
		return formatMoney(
			n,
			['amount'],
			undefined,
			o,
			raw,
			{
				...fieldOptions,
				multiplier: undefined,
				currency: currencyBeside(currency, words, parent, fieldOptions)
			},
			true
		);
	return {
		kind: KIND_OF[kind],
		text: raw,
		align: 'right',
		...(kind === 'percent' && { scale: 'percent' as const }),
		...(currency && { amount: n }),
		tone: currency && n < 0 ? 'bad' : undefined
	};
}
const KIND_OF = {
	percent: 'percent',
	money: 'money',
	grouped: 'number'
} as const;

function guess(
	words: readonly string[],
	value: unknown,
	parent: unknown,
	o: FormatOptions,
	fieldOptions: FieldOptions | undefined,
	/** Holds the digits a number was written with where its double holds fewer (written-digits.ts). */
	written?: DecimalText
): Formatted {
	const last = words.at(-1) ?? '';
	const any = (set: Set<string>) => words.some((w) => set.has(w));

	// Shown as written, like "" for an empty string; a missing value (undefined) is a dash.
	if (value === null) return { kind: 'null', text: 'null' };
	if (value === undefined) return { kind: 'null', text: '—' };

	if (typeof value === 'boolean') return boolText(value);

	// A record's version as HTTP gives it: as written, never summed, charted or read as a chip or a hash.
	if (
		namesEntityTag(words)
		&& (typeof value === 'string' || typeof value === 'number')
	)
		return versionTag(String(value));

	if (typeof value === 'number' || typeof value === 'bigint') {
		const n = Number(value);
		// The digits written in the file, where the double holds fewer: shown, and formatted from.
		const raw = written ?? String(value);
		if (!Number.isFinite(n))
			return {
				kind: 'number',
				text: raw,
				align: 'right'
			};
		const code = codeChip(words, n, raw);
		if (code) return code;
		// A year among dates, as it is written.
		if (fieldOptions?.years && isYear(n)) return { kind: 'plain', text: raw };
		if (PLAIN_LAST.has(last) || namesRecord(words, n))
			return {
				kind: 'plain',
				text: raw,
				align: 'right',
				...mapLink(words, n, parent)
			};
		// Google Takeout's E7 coordinates: the key divides the value, and the map link with it.
		const divide = coordinateDivisor(words);
		if (divide !== 1)
			return {
				kind: 'plain',
				text: String(n / divide),
				align: 'right',
				...mapLink(words, n, parent)
			};
		// An integer past 2^53 is read for what its key names, as the same digits in a string are
		// (`timeUnixNano`, a Go duration in nanoseconds, an amount in wei); else shown digit for digit.
		if (typeof value === 'bigint') {
			const reading =
				numberAsMoment(n, raw, words, o, fieldOptions)
				?? numberAsDuration(n, words, o, fieldOptions)
				?? (namesAmount(words, fieldOptions)
					? formatMoney(
							n,
							words,
							parent,
							o,
							raw,
							fieldOptions,
							false,
							`${value}` as DecimalText
						)
					: undefined);
			if (reading) return reading;
			return {
				kind: 'number',
				text: numberFormat(o.locale, {}).format(value),
				title: raw,
				align: 'right'
			};
		}
		// Counts first: `rowsUpdated: 150000000` is rows, though it falls in the epoch window.
		if (COUNT_LAST.has(last)) {
			return {
				kind: 'number',
				text: numberFormat(
					o.locale,
					fieldOptions?.decimals === undefined
						? {}
						: decimalsOf(fieldOptions, 6)
				).format(n),
				align: 'right'
			};
		}
		const market = marketNumber(n, raw, words, o, fieldOptions);
		if (market) return market;
		const moment = numberAsMoment(n, raw, words, o, fieldOptions);
		if (moment) return moment;
		const rate =
			bitrateOf(n, raw, words, o, fieldOptions)
			?? basisPointsOf(n, raw, words, o, fieldOptions);
		if (rate) return rate;
		if (any(PERCENT_ANY)) return percentOf(n, raw, o, fieldOptions);
		const claimed = claim('number', n, {
			words,
			parent,
			o,
			fieldOptions
		});
		if (claimed) return claimed;
		const share = fractionOrBytes(n, raw, words, o);
		if (share) return share;
		const duration = numberAsDuration(n, words, o, fieldOptions);
		if (duration) return duration;
		if (statesPercent(fieldOptions)) return percentOf(n, raw, o, fieldOptions);
		if (namesAmount(words, fieldOptions))
			return formatMoney(
				n,
				words,
				parent,
				o,
				raw,
				fieldOptions,
				false,
				written
			);
		const measured = inUnit(n, raw, words, o, fieldOptions, written);
		if (measured) return measured;
		return {
			kind: 'number',
			text: formatNumber(written ?? n, o, fieldOptions),
			title: raw,
			align: 'right'
		};
	}

	if (typeof value === 'string') {
		const s = value;
		if (s === '') return { kind: 'null', text: '""' };
		// A weak entity tag says what it is under any key: a HAR header's `value`.
		if (WEAK_ENTITY_TAG.test(s)) return versionTag(s);
		// In an OData v2 or v3 record, `PT14H30M00S` is Edm.Time, a time of day: they have no duration type.
		const clock = isODataRecord(parent) ? edmTimeOfDay(s) : undefined;
		if (clock)
			return {
				kind: 'plain',
				text: clock,
				title: s
			};
		// Named so (`markdown_description`, `bodyMarkdown`), and markdown would show it otherwise: not a package's
		// version (`markdown-it`) nor a script's command (`lint:markdown`).
		if (words.includes('markdown') && MARKDOWN_MARK.test(s))
			return { kind: 'markdown', text: s };
		const inline = imageFormatted(s, o);
		if (inline) return inline;
		const claimed = claim('string', s, {
			words,
			parent,
			o,
			fieldOptions
		});
		if (claimed) return claimed;
		// A number written otherwise than its file is stated to write them, or one that could be two: as written.
		if (isUnread(s, fieldOptions))
			return {
				kind: 'plain',
				text: s,
				title: t('value.numberUnclear'),
				unclear: t('value.numberUnclear'),
				unclearFix: { option: 'sourceDecimalSeparator' }
			};
		if (isAddress(s) && !namesNoAddress(words)) return { kind: 'ip', text: s };
		// Binance writes prices, volumes, leverages and changes as numeric strings.
		if (NUMERIC_STRING.test(s)) {
			const n = Number(s);
			const bp = basisPointsOf(n, s, words, o, fieldOptions);
			if (bp) return bp;
			if (any(PERCENT_ANY)) return percentOf(n, s, o, fieldOptions);
			const market = marketNumber(n, s, words, o, fieldOptions);
			if (market) return market;
			const code = codeChip(words, n, s);
			if (code) return code;
			if (COUNT_LAST.has(last))
				return {
					kind: 'number',
					// From its text, digit for digit: an Int64 past 2^53, as OData v2 writes one. Its decimals
					// trimmed (an exchange writes eight on every quantity), but an OData field's scale (`12.000`).
					text: formatNumber(s as DecimalText, o, {
						decimals: isODataRecord(parent)
							? decimalPlacesIn(s)
							: ownDecimals(n)
					}),
					title: s,
					align: 'right'
				};
		}
		const gid = globalId(s);
		if (gid)
			return {
				kind: 'plain',
				text: `${gid.type} ${gid.id}`,
				title: s
			};
		const amount = writtenAmount(s, fieldOptions?.marks, () =>
			namesAmount(words, fieldOptions)
		);
		if (amount && amount.kind !== 'grouped')
			return amountText(amount, s, words, parent, o, fieldOptions);
		const date = stringAsDate(s, o, fieldOptions);
		if (date) return date;
		// A moment as digits, as protobuf JSON writes its int64 fields (OpenTelemetry's
		// startTimeUnixNano, a gRPC gateway's timestamp).
		if (s.length <= 21 && NUMERIC_STRING.test(s)) {
			const n = Number(s);
			const moment = numberAsMoment(n, s, words, o, fieldOptions);
			if (moment) return moment;
			// Its key says what it measures, as it does of the same number: a 64-bit size, as protobuf JSON
			// writes it. One whose key names no kind stays as written: it may be an ID.
			if (!PLAIN_LAST.has(last) && !namesRecord(words, n)) {
				const measured =
					bitrateOf(n, s, words, o, fieldOptions)
					?? fractionOrBytes(n, s, words, o)
					?? (statesPercent(fieldOptions)
						? percentOf(n, s, o, fieldOptions)
						: undefined);
				if (measured) return measured;
			}
		}
		const duration = stringAsDuration(s, words, o, fieldOptions);
		if (duration) return duration;
		if (HTTP_URL.test(s)) {
			return {
				kind: isImageLink(s, words) ? 'image' : 'link',
				text: shortUrl(s),
				title: s,
				href: s
			};
		}
		const local = localImage(s, words, parent);
		if (local) return local;
		if (EMAIL_RE.test(s)) return emailText(s);
		const site = siteLink(words, s);
		if (site)
			return {
				kind: 'link',
				text: s,
				title: site,
				href: site
			};
		if (COLOR_RE.test(s) && (!DIGITS_HEX.test(s) || any(COLOR_WORDS)))
			return { kind: 'color', text: s };
		if (amount && !PLAIN_LAST.has(last))
			return amountText(amount, s, words, parent, o, fieldOptions);
		if (
			(any(MONEY_ANY) || any(PRICE_WORDS))
			&& !namesRate(last)
			&& !PLAIN_LAST.has(last)
			&& NUMERIC_STRING.test(s)
		)
			// Its text is the amount exactly: formatted from it, digit for digit.
			return formatMoney(
				Number(s),
				words,
				parent,
				o,
				s,
				fieldOptions,
				false,
				s as DecimalText
			);
		if (
			NUMERIC_STRING.test(s)
			&& !PLAIN_LAST.has(last)
			&& !namesRecord(words, Number(s))
		) {
			const measured = inUnit(Number(s), s, words, o, fieldOptions);
			if (measured) return measured;
		}
		// OData v2 and v3 write decimals as text, typed only in a $metadata seldom saved beside them:
		// read as the number they are, an amount as money, as the same value written as a number is.
		if (isODataRecord(parent) && !PLAIN_LAST.has(last) && ODATA_DECIMAL.test(s))
			return namesAmount(words, fieldOptions)
				? formatMoney(
						Number(s),
						words,
						parent,
						o,
						s,
						fieldOptions,
						false,
						s as DecimalText
					)
				: {
						kind: 'number',
						// Its decimals as written: SAP writes a field's scale (`12.000`), an option's own count wins.
						text: formatNumber(s as DecimalText, o, {
							...fieldOptions,
							decimals: fieldOptions?.decimals ?? decimalPlacesIn(s)
						}),
						title: s,
						align: 'right'
					};
		const parsed = nestedJson(s);
		if (parsed !== undefined)
			return {
				kind: 'json',
				text: s,
				parsed
			};
		if (parseJsonString(s) !== undefined)
			return {
				kind: 'plain',
				text: s,
				title: t('value.jsonStringAsWritten')
			};
		const jwt = parseJwt(s);
		if (jwt)
			return {
				kind: 'json',
				text: s,
				parsed: jwt.payload,
				encoded: { as: 'jwt', header: jwt.header }
			};
		const b64 = parseBase64Json(s);
		if (b64 !== undefined)
			return {
				kind: 'json',
				text: s,
				parsed: b64,
				encoded: { as: 'base64' }
			};
		const cut = cutShortBase64Json(s);
		// The ellipsis came after the whole of it: nothing is missing.
		const whole = cut === undefined ? undefined : parseJsonString(cut);
		if (whole !== undefined)
			return {
				kind: 'json',
				text: s,
				parsed: whole,
				encoded: { as: 'base64' }
			};
		const repaired = repairCutJson(cut ?? s);
		if (repaired)
			return {
				kind: 'json',
				text: s,
				parsed: repaired.value,
				encoded: {
					as: 'cut',
					...(cut !== undefined && { base64: true }),
					...(repaired.cutAt && { at: repaired.cutAt })
				}
			};
		// Too little of it to close up: what there is, marked.
		if (cut !== undefined)
			return {
				kind: 'plain',
				text: `${cut}…`,
				title: s,
				warning: t('value.base64CutShort')
			};
		const nodes = parseAriaSnapshot(s);
		if (nodes) {
			const count = ariaCount(nodes);
			return {
				kind: 'aria',
				text: s,
				title: t('value.ariaTitle'),
				aria: {
					nodes,
					caption: t('value.ariaCaption', {
						count,
						n: formatCount(count, o.locale)
					}),
					glimpse: ariaGlimpse(nodes)
				}
			};
		}
		const code = codeIn(s, o);
		if (code) return code;
		const tel = telLink(words, s);
		if (tel)
			return {
				kind: 'plain',
				text: s,
				...tel
			};
		const zone = zoneNow(words, s, o);
		if (zone)
			return {
				kind: 'plain',
				text: s,
				title: zone,
				live: true
			};
		const shown =
			groupedId(words, s) ?? shortHash(words, s) ?? shortIntegrity(s);
		if (shown)
			return {
				kind: 'plain',
				text: shown,
				title: s
			};
		if (PLAIN_LAST.has(last) && s.length <= 64 && !/\s/.test(s))
			return {
				kind: 'plain',
				text: s,
				title: codeName(words, s, o.locale),
				...mapLink(words, s, parent)
			};
		// A MIME type is a value, not a category: a chip when short and text when long split a column.
		if (MIME_RE.test(s)) return { kind: 'plain', text: s };
		if (CHIP_LAST.has(last) && s.length <= 40)
			return {
				kind: 'chip',
				text: s,
				tone: toneOf(s),
				title: codeName(words, s, o.locale)
			};
		if (s.includes('\n')) return { kind: 'multiline', text: s };
		return { kind: 'text', text: s };
	}

	// A token amount names its own scale, so it reads as the amount and not as a structure.
	if (isPlainObject(value)) {
		const token = tokenAmount(value, o);
		if (token) return token;
		// Money that states its currency reads as that amount: its column says only the decimals shown,
		// and what the amounts count in.
		const money = moneyOf(value);
		if (money)
			return formatValue(
				'amount',
				money.amount,
				{ currency: money.currency },
				o,
				{
					...(fieldOptions?.decimals !== undefined && {
						decimals: fieldOptions.decimals
					}),
					...(fieldOptions?.multiplier !== undefined && {
						multiplier: fieldOptions.multiplier
					}),
					...(fieldOptions?.maxDecimals !== undefined && {
						maxDecimals: fieldOptions.maxDecimals
					})
				}
			);
	}
	// An object or list as text, for a chart label or a copied column: what a table cell shows.
	return {
		kind: 'text',
		text: summarize(value, fieldOptions?.title, o.locale)
	};
}

/** Returns the first installed plugin's reading of the value, in the order they were installed. */
function claim<T extends 'string' | 'number'>(
	as: T,
	value: T extends 'string' ? string : number,
	c: ValueContext
): Formatted | undefined {
	for (const k of valueKinds()) {
		const f = (
			k[as] as
				| ((v: typeof value, c: ValueContext) => Formatted | undefined)
				| undefined
		)?.(value, c);
		if (f) return f;
	}
	return undefined;
}
