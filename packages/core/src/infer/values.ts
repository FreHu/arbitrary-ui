import {
	ariaCount,
	ariaGlimpse,
	parseAriaSnapshot,
	type AriaNode
} from './aria';
import { valueKinds, type ValueContext } from '../plugins';
import type {
	DurationUnit,
	FormatKind,
	Hint,
	BitrateUnit,
	PercentScale,
	SourceUnit
} from './hints';
import { CODE_NAMES, detectCode, type CodeLang } from './code';
import { repairCutJson } from './cut-json';
import { isTwoPartClock, parseDuration, type TextDuration } from './durations';
import {
	binaryImageOf,
	cutShortBase64Json,
	imageOf,
	parseBase64Json,
	parseJwt
} from './encoded';
import { groupedId, shortHash, shortIntegrity } from './identifiers';
import { globalId } from './graphql';
import {
	dateFormat,
	displayName,
	formatCount,
	numberFormat,
	relativeFormat
} from '../i18n/intl';
import {
	HTTP_URL,
	isFiniteNumber,
	isInternalKey,
	isPlainObject,
	localPath,
	NUMERIC_STRING
} from './guards';
import { parseJsonString } from './json';
import { summarize } from './shape';
import { keyWords } from './keys';
import { coordinateDivisor, mapLink, siteLink, telLink } from './links';
import { parsePeriod, periodEnd, type Period } from './periods';
import { localNumbers } from './numerals';
import { unitOf } from './units';
import { t } from '../i18n/language.svelte';

type BuiltinKind =
	| 'null'
	| 'bool'
	| 'plain'
	| 'money'
	| 'percent'
	| 'bytes'
	| 'duration'
	| 'number'
	| 'date'
	| 'url'
	| 'image'
	| 'email'
	| 'color'
	| 'chip'
	| 'json'
	| 'code'
	| 'aria'
	| 'markdown'
	| 'multiline'
	| 'text';
/** A built-in kind, or one a plugin adds (see plugins.ts). */
export type Kind = BuiltinKind | (string & {});

export const NAMED_TONES = ['good', 'bad', 'warn', 'neutral'] as const;
/** A named tone, or a category hue for values that are just different from each other. */
export type Tone = (typeof NAMED_TONES)[number] | number;

export interface Formatted {
	kind: Kind;
	text: string;
	/** Original value, for tooltips. */
	title?: string;
	href?: string;
	tone?: Tone;
	align?: 'right';
	/** Parsed payload of a JSON string. */
	parsed?: unknown;
	/** How the JSON was wrapped, when it wasn't plain text: base64, or a token's payload. */
	encoded?:
		| { as: 'base64' }
		| { as: 'jwt'; header: Record<string, unknown> }
		/**
		 * JSON (or base64 JSON) cut short and closed where it stopped (`repairCutJson`): `at`, the
		 * path within `parsed` of the value the cut fell inside.
		 */
		| { as: 'cut'; base64?: true; at?: (string | number)[] };
	/** An image carried in the value (a data URI): no link to open, `text` is its caption. */
	inline?: boolean;
	/** An image's path beside the data file (`img/logo.png`), read from its folder when the host can. */
	local?: string;
	/** Code in the string (`kind: 'code'`): its language, and "CSS · 6 KB" to label it. */
	code?: { lang: CodeLang; caption: string };
	/** An accessibility tree (`kind: 'aria'`): its nodes, "ARIA · 34 nodes", and its headings. */
	aria?: { nodes: AriaNode[]; caption: string; glimpse: string };
	/** What a plugin's kind carries for its component. */
	data?: unknown;
	/** The truth value behind `kind: 'bool'`. */
	bool?: boolean;
	/** Text or title that goes stale as time passes ("3 days ago"): format it again now and then. */
	live?: true;
	/**
	 * Why it shows only as written, though it may mean more: a duration that doesn't say its unit.
	 * The viewer marks its column.
	 */
	unclear?: string;
	/**
	 * The value came damaged, and `text` is what could be read of it (the start of base64 JSON
	 * a tool cut short): why, for a warning mark beside it.
	 */
	warning?: string;
	/** A percentage's scale, which a total or a chart's tick from its column keeps. */
	scale?: PercentScale;
}

export const DATE_FORMATS = [
	'auto',
	'date',
	'datetime',
	'time',
	'relative',
	'iso'
] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];

export interface FormatOptions {
	locale?: string;
	timeZone?: string;
	/** Style for date columns without their own `dateFormat` hint. */
	dates?: 'absolute' | 'relative';
	/** "Now" for relative dates, in ms; fixed in tests, else the moment of formatting. */
	now?: number;
	/** Headings as readable labels ("Order Number") or the property names ("orderNumber"). */
	keys?: 'labels' | 'names';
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
const COUNT_LAST = new Set(['count', 'qty', 'quantity', 'items', 'n']);
const MONEY_ANY = new Set([
	'amount',
	'amt',
	'price',
	'cost',
	'costs',
	'total',
	'subtotal',
	'balance',
	'salary',
	'fee',
	'fees',
	'revenue',
	'tax',
	'vat',
	'paid',
	'payment',
	'discount',
	'income',
	'spend',
	'spent',
	'budget',
	'charge',
	'refund',
	'wage',
	'profit',
	'notional',
	'pnl',
	'mrr',
	'arr'
]);
const PERCENT_ANY = new Set(['percent', 'percentage', 'pct']);
/** A number that is a fraction of one by its name; a bare share or progress may be 0-100. */
const FRACTION_LAST = new Set(['ratio', 'probability', 'confidence']);
/** A rate that is a fraction: conversionRate. A bare rate is interest, tax, a price or per second. */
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
const BYTES_LAST = new Set(['bytes', 'filesize']);
/**
 * What a `size` is in bytes only after: `fileSize`, `diskSize`, `downloadSize`. A bare `size` is
 * GitHub's repository size in KB, an Elasticsearch page of hits, a shoe: shown as written.
 * `contentLength` is HTTP's, which states bytes.
 */
const STORED_ANY = new Set([
	'file',
	'disk',
	'memory',
	'download',
	'upload',
	'object',
	'blob',
	'attachment',
	'image',
	'video',
	'audio',
	'archive',
	'backup',
	'payload',
	'body',
	'response',
	'request'
]);
/** Words anywhere in a key that make an epoch-sized number a point in time: `startMillisUtc`. */
const MOMENT_ANY = new Set([
	'epoch',
	'utc',
	'gmt',
	'timestamp',
	'date',
	'expires',
	'deadline'
]);
/**
 * Words a moment's key has, and other numbers' keys too: Ensembl's gene `start`/`end` are base
 * positions, `rowsUpdated` a count. A date only with a time word beside them (`startTime`,
 * `end_ts`, `updatedAt`), or, for created/updated/modified, alone (OpenAI's `created`).
 */
const WEAK_MOMENT = new Set([
	'start',
	'end',
	'begin',
	'created',
	'updated',
	'modified'
]);
const ALONE_MOMENT = new Set(['created', 'updated', 'modified']);
const TIME_WORDS = new Set([
	// `lastModified` (a File's, in ms), `lastUpdated`: the last time, not a count.
	'last',
	'time',
	'at',
	'on',
	'ts',
	'date',
	'timestamp',
	'epoch',
	'utc',
	'gmt',
	'ms',
	'millis',
	'seconds',
	'secs'
]);

/** Whether a number's key says it is a moment (an epoch); see WEAK_MOMENT for the weak words. */
export function namesMoment(words: string[]): boolean {
	const last = words.at(-1) ?? '';
	if (words.length === 1 && ALONE_MOMENT.has(last)) return true;
	if (DATE_LAST.has(last) || words.some((w) => MOMENT_ANY.has(w))) return true;
	if (
		words.some((w) => WEAK_MOMENT.has(w))
		&& words.some((w) => TIME_WORDS.has(w))
	)
		return true;
	// A scale word that only times have (`startMicros`, `timeUnixNano`) states a moment itself,
	// unless a money word claims the amount (`cost_micros`).
	return (
		epochScale(words) !== undefined
		&& words.some(
			(w) => TIME_WORDS.has(w) || WEAK_MOMENT.has(w) || w === 'unix'
		)
		&& !words.some((w) => MONEY_ANY.has(w))
	);
}
/** …unless it measures a span: `durationMillis`, `uptimeSeconds`. */
const SPAN_ANY = new Set([
	'duration',
	'elapsed',
	'latency',
	'uptime',
	'ttl',
	'timeout',
	'interval'
]);
/** Durations that don't say their unit: 180 is 3 minutes in one API and 0.18 s in another, and a
 * fraction may be hours. Shown as written unless a hint names the unit. */
const UNITLESS_DURATION = new Set([
	'duration',
	'elapsed',
	'latency',
	'ttl',
	'timeout',
	'interval',
	'uptime',
	'delay'
]);
/** Milliseconds in each unit word a key ends in: `durationMs`, `retentionInDays`, `elapsedMicros`. */
const UNIT_MS_LAST: Record<string, number> = {
	ms: 1,
	millis: 1,
	milliseconds: 1,
	seconds: 1000,
	secs: 1000,
	sec: 1000,
	minutes: 60_000,
	mins: 60_000,
	hours: 3_600_000,
	hrs: 3_600_000,
	hr: 3_600_000,
	days: 86_400_000,
	micros: 1e-3,
	microseconds: 1e-3,
	usec: 1e-3,
	nanos: 1e-6,
	nanoseconds: 1e-6,
	nsec: 1e-6
};

/**
 * Milliseconds in the unit a key's last word states, for a number or a digit string. A bare
 * `micros` also states money's scale (Google Ads' `cost_micros`), so it needs a span word beside
 * it (`elapsedMicros`); a single letter states too little in a key (`h`, `d`, `s`).
 */
function statedUnitMs(words: string[]): number | undefined {
	const last = words.at(-1) ?? '';
	const ms = UNIT_MS_LAST[last];
	if (ms === undefined) return undefined;
	if (last === 'micros' && !words.some((w) => SPAN_ANY.has(w)))
		return undefined;
	return ms;
}
/** Milliseconds in each unit a hint can name. */
const isDurationUnit = (u: SourceUnit | undefined): u is DurationUnit =>
	u !== undefined && u in UNIT_MS;

const UNIT_MS: Record<DurationUnit, number> = {
	ms: 1,
	s: 1000,
	min: 60_000,
	h: 3_600_000
};
/** Words that make `1h30m` and `3:45` durations rather than text or a time of day. */
const DURATION_TEXT_ANY = new Set([
	...SPAN_ANY,
	'runtime',
	'delay',
	'wait',
	'period',
	'length'
]);
/** `length` is a duration as a clock, but `12m` under it is metres, not Go's minutes. */
const GO_TEXT_ANY = new Set(
	[...DURATION_TEXT_ANY].filter((w) => w !== 'length')
);

/** Whether a key says its value is a span of time: `timeout`, `retryDelay`, `uptime`. */
export const namesSpan = (words: string[]) =>
	words.some((w) => GO_TEXT_ANY.has(w));
const DATE_LAST = new Set([
	'at',
	'time',
	'timestamp',
	'ts',
	'date',
	'expires',
	'expiry',
	'since',
	'until',
	'on',
	// JSON Web Token claims, in epoch seconds.
	'exp',
	'iat',
	'nbf'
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
const IMAGE_KEY = new Set([
	'avatar',
	'image',
	'img',
	'photo',
	'picture',
	'thumbnail',
	'thumb',
	'logo',
	'icon',
	'cover',
	'banner'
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

const ISO_DATE =
	/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
/** A date-time without Z or an offset: Python's utcnow().isoformat(), a MySQL DATETIME. */
const NAIVE_TIME = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/;
/** A calendar date as digits: `20240105`, or `20240105143000` with its time. */
const DIGIT_DATE = /^(\d{4})(\d{2})(\d{2})(?:(\d{2})(\d{2})(\d{2}))?$/;
/** The date Chinese documents write: `2024年3月5日`, `14:30` or `14:30:00` after it. */
const CHINESE_DATE =
	/^(\d{4})年(\d{1,2})月(\d{1,2})日(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
/** `12.5%`, `12.5 %` or `12.5％`: a percentage written into the text. */
const PERCENT_STRING = /^(-?\d+(?:\.\d+)?)\s*[%％]$/;
/** `1,234.56`, `1.234,56`, `1,234,567`: never the ambiguous `1,234` or `1.234`, which stay text. */
const GROUPED_NUMBER =
	/^-?\d{1,3}(?:[,.]\d{3}){2,}(?:[.,]\d+)?$|^-?\d{1,3}(?:[,.]\d{3})+(?:[.,]\d+)$/;
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|svg|bmp|ico)(\?.*)?$/i;

/** Fields beside a file's path that state its media type (`image/jpeg`). */
const MEDIA_TYPE_KEYS = [
	'mimeType',
	'mime_type',
	'contentType',
	'content_type',
	'mime',
	'type'
];
const MEDIA_TYPE = /^[a-z]+\/[a-z0-9][\w.+-]*$/i;
/** A media type itself (`image/webp`): a type field's value, never a path to a file. */
export const isMediaType = (s: string) => MEDIA_TYPE.test(s);
/** A value a stated type speaks for: a file's name, with an extension (`holiday.mp3`), not a media type or a caption (`Kettle`). */
export const asFile = (s: string) =>
	/\.[a-z0-9]{1,5}$/i.test(s) && !isMediaType(s);

/** The media type an object states for the file it names, beside it; `type: "admin"` isn't one. */
export function statedType(parent: unknown): string | undefined {
	if (typeof parent !== 'object' || parent === null) return undefined;
	const p = parent as Record<string, unknown>;
	for (const k of MEDIA_TYPE_KEYS) {
		const v = p[k];
		if (typeof v === 'string' && MEDIA_TYPE.test(v)) return v.toLowerCase();
	}
}
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
/** `#f80`, `#ff8800cc`, `rgb(255 136 0)`, `hsl(32, 100%, 50%)`, `oklch(0.75 0.18 60 / 50%)`. */
const COLOR_RE = (() => {
	const hex = '#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})';
	const n = '[-+]?[\\d.]+(?:e-?\\d+)?(?:%|deg|turn|rad|grad)?';
	const fn = `(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\\(\\s*${n}(?:(?:\\s*,\\s*|\\s+)${n}){2}(?:\\s*[,/]\\s*${n})?\\s*\\)`;
	return new RegExp(`^(?:${hex}|${fn})$`, 'i');
})();
/**
 * `#1201` is a colour by syntax but an order or ticket number by habit: a hex of digits alone is
 * a colour only under a key that says so.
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
/** `video/mp4; codecs="avc1.64001F"`: a registered top-level type, a subtype, parameters. */
const MIME_RE =
	/^(application|audio|font|image|message|model|multipart|text|video)\/[\w.+-]{1,100}(\s*;[^\n]{0,500})?$/i;
const BIT_ANY = new Set(['bit', 'bits']);
/** Bits per second in each unit a key or hint can state. */
const BIT_SCALE: Record<BitrateUnit, number> = {
	bps: 1,
	kbps: 1e3,
	Mbps: 1e6
};
const isBitrateUnit = (u: SourceUnit | undefined): u is BitrateUnit =>
	u !== undefined && u in BIT_SCALE;

/**
 * The unit a key states for a bitrate: `bitsPerSecond`, `bitrateKbps`, `downlinkMbps`. A bare
 * `bps` is not one: it is bits per second or basis points, so the value stays as written.
 */
function statedBitrate(words: string[]): BitrateUnit | undefined {
	const last = words.at(-1);
	if (last === 'kbps') return 'kbps';
	if (last === 'mbps') return 'Mbps';
	if (
		last === 'second'
		&& words.includes('per')
		&& words.some((w) => BIT_ANY.has(w))
	)
		return 'bps';
	return undefined;
}

/** A key that may be basis points: `basisPoints` (unambiguous), a hint, or a bare `bp` (base pairs too). */
function isBasisPoint(words: string[], hint?: Hint): boolean {
	return (
		hint?.sourceUnit === 'bp'
		|| (words.includes('basis') && words.includes('points'))
		|| words.at(-1) === 'bp'
	);
}

/** Whether the value is known to be basis points, not just written with the `bp` unit. */
function convertsBasisPoints(words: string[], hint?: Hint): boolean {
	return (
		hint?.sourceUnit === 'bp'
		|| (words.includes('basis') && words.includes('points'))
	);
}

/** Bits per second in the largest unit that keeps the number at least 1: 32.4 kb/s, 1.2 Mb/s. */
function formatBitrate(n: number, locale?: string): string {
	const units = [
		[1e9, 'gigabit-per-second'],
		[1e6, 'megabit-per-second'],
		[1e3, 'kilobit-per-second'],
		[1, 'bit-per-second']
	] as const;
	const [scale, unit] =
		units.find(([s]) => Math.abs(n) >= s) ?? units[units.length - 1];
	return numberFormat(locale, {
		style: 'unit',
		unit,
		unitDisplay: 'short',
		maximumFractionDigits: 1
	}).format(n / scale);
}
const CURRENCY_CODE = /^[A-Z]{3}$/;

/** Keys that name a price: their digits are the instrument's, not a display default. */
const PRICE_WORDS = new Set([
	'price',
	'last',
	'bid',
	'ask',
	'open',
	'high',
	'low',
	'close',
	'mark',
	'entry',
	'liquidation',
	'liq',
	'nav',
	'strike',
	'premium',
	'index',
	'settlement',
	'vwap'
]);
/** Keys that name a change: signed and coloured, unlike a price level. */
const CHANGE_WORDS = new Set([
	'change',
	'delta',
	'pnl',
	'gain',
	'loss',
	'profit'
]);
/** Keys whose numbers are scanned compactly: 41.7K, 2.7B, 1.31T. */
const isCompactKey = (words: string[]): boolean =>
	words.includes('volume')
	|| words.includes('turnover')
	|| (words.includes('market') && words.includes('cap'))
	|| words.includes('fdv')
	|| (words.includes('fully') && words.includes('valuation'));

/** A number, or a string that is only a number. */
function numericOf(value: unknown): number | undefined {
	if (typeof value === 'number')
		return Number.isFinite(value) ? value : undefined;
	if (typeof value === 'bigint') return Number(value);
	if (typeof value === 'string' && NUMERIC_STRING.test(value.trim()))
		return Number(value);
	return undefined;
}

/** The decimals a row's own `tickSize` states, for a price: "0.01000000" is 2. */
function tickDecimals(parent: unknown): number | undefined {
	if (!isPlainObject(parent)) return undefined;
	for (const key of ['tickSize', 'tickSz', 'pricePrecision']) {
		const v = parent[key];
		if (typeof v === 'string') {
			const m = /^\d+(?:\.(\d+))?$/.exec(v.trim());
			if (m) return Math.min(12, (m[1] ?? '').replace(/0+$/, '').length);
		}
		if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 12)
			return v;
	}
	return undefined;
}

/**
 * The digits a number keeps: those it is written with (`sourceDecimals`); a price or an amount, a
 * row's tick size, else the data's own decimals (a price floors at 2, so 65,414 reads 65,414.00);
 * an amount in a named currency keeps that currency's, or more where it is written with more.
 */
function digitsFor(
	hint: Hint | undefined,
	words: string[],
	parent: unknown,
	value: unknown
): number | undefined {
	if (hint?.decimals !== undefined) return undefined;
	const n = numericOf(value);
	if (n === undefined) return undefined;
	// A key that states its own scale decides its digits: cost_micros, price_cents.
	if (words.some((w) => CENTS_LAST.has(w) || MICROS_LAST.has(w)))
		return undefined;
	const written = writtenDigits(hint);
	// Or its unit: pricePerKg, volumeL.
	if (unitOf(words)) return written;
	const price = words.some((w) => PRICE_WORDS.has(w));
	const money = words.some((w) => MONEY_ANY.has(w));
	if (!price && !money) return written;
	if (price) {
		const tick = tickDecimals(parent);
		return tick ?? Math.max(2, written ?? ownDecimals(n));
	}
	// An amount in a named currency uses that currency's minor units; one without is as precise as
	// the data.
	const currency = hint?.currency?.toUpperCase() ?? currencyFor(words, parent);
	if (!currency) return written ?? ownDecimals(n);
	const usual = isCurrency(currency) ? minorDigits(currency) : 2;
	return written !== undefined && written > usual ? written : undefined;
}

/**
 * The digits the numbers are written with, where they say what is shown: not a percentage's (0.125
 * is 12.5%) and not under a multiplier.
 */
function writtenDigits(hint: Hint | undefined): number | undefined {
	const d = hint?.sourceDecimals;
	if (d === undefined || hint?.format === 'percent') return undefined;
	if (hint?.multiplier !== undefined && hint.multiplier !== 1) return undefined;
	return d;
}

/** A large scanned number: 41.7K, 2.7B, 1.31T, in the reader's locale. */
const compactText = (n: number, o: FormatOptions): string =>
	numberFormat(o.locale, {
		notation: 'compact',
		maximumFractionDigits: 2
	}).format(n);

/** Hues for categorical chips, kept clear of the red/green/amber used for status tones. */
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

export { parseJsonString };

/** JSON this short (`[""]`, `{"a":1}`) reads best as written, so it isn't opened up. */
const SHORT_JSON = 32;

/** The JSON a string holds, when it's long enough to be worth showing as structure. */
export function nestedJson(s: string): unknown {
	return s.length > SHORT_JSON ? parseJsonString(s) : undefined;
}

export function isChipListKey(key: string | undefined): boolean {
	if (!key) return false;
	const last = keyWords(key).at(-1);
	return !!last && (CHIP_LIST_LAST.has(last) || CHIP_LAST.has(last));
}

/** Sibling fields that name a row's currency. */
export const CURRENCY_KEYS = [
	'currency',
	'currencyCode',
	'currency_code',
	'curr',
	'ccy'
];

/** The ISO code a row's currency field holds, if any. */
export function currencyOf(parent: unknown): string | undefined {
	if (!isPlainObject(parent)) return undefined;
	for (const k of CURRENCY_KEYS) {
		const c = parent[k];
		if (typeof c === 'string' && CURRENCY_CODE.test(c.toUpperCase()))
			return c.toUpperCase();
	}
	return undefined;
}

/** A field beside an amount whose name ends in a currency word: `priceCurrency`, `price_currency`. */
const CURRENCY_FIELD = /(?:^|_)(?:currency|currency_code)$|currency(?:code)?$/i;

/**
 * Fields beside an amount that name its own currency, as schema.org writes an Offer's
 * `priceCurrency` beside its `price` and money-rails a `price_currency` beside `price_cents`.
 * The field's words start the amount key's: the scale word may follow.
 */
function pairedCurrency(words: string[], parent: unknown): string | undefined {
	if (!isPlainObject(parent)) return undefined;
	for (const key in parent) {
		if (!CURRENCY_FIELD.test(key)) continue;
		const value = parent[key];
		if (typeof value !== 'string' || !CURRENCY_CODE.test(value.toUpperCase()))
			continue;
		const field = keyWords(key.replace(CURRENCY_FIELD, ''));
		if (field.length === 0 || field.length > words.length) continue;
		if (field.every((w, i) => words[i] === w)) return value.toUpperCase();
	}
	return undefined;
}

/** The key's own currency (`total_price_usd`) first: it names that amount's, over the row's. */
function currencyFor(words: string[], parent: unknown): string | undefined {
	const suffix = words.at(-1)?.toUpperCase();
	if (
		suffix
		&& words.length > 1
		&& CURRENCY_CODE.test(suffix)
		&& KNOWN_CURRENCIES.has(suffix)
	)
		return suffix;
	return pairedCurrency(words, parent) ?? currencyOf(parent);
}

/** Key words stating an amount's scale: money-rails' `price_cents`, Google Ads' `cost_micros`. */
const CENTS_LAST = new Set(['cents', 'pence']);
const MICROS_LAST = new Set(['micros']);
/** A key naming a rate (VAT, interest): a currency beside it is the row's, not this number's. */
const namesRate = (last: string) => last === 'rate';

/**
 * Stripe's objects, by their `object` field: Stripe documents every amount on them as an
 * integer in the currency's smallest unit (2000 is $20.00).
 */
const STRIPE_OBJECTS = new Set([
	'charge',
	'payment_intent',
	'price',
	'plan',
	'invoice',
	'invoiceitem',
	'line_item',
	'refund',
	'payout',
	'balance_transaction',
	'checkout.session',
	'credit_note',
	'application_fee',
	'transfer',
	'topup',
	'coupon'
]);

/** Digits a currency's minor unit has: 2 for USD, 0 for JPY, 3 for KWD. */
function minorDigits(currency: string | undefined): number {
	if (!currency) return 2;
	try {
		return (
			new Intl.NumberFormat('en', {
				style: 'currency',
				currency
			}).resolvedOptions().maximumFractionDigits ?? 2
		);
	} catch {
		return 2;
	}
}

/**
 * What a stated scale divides an amount by, and the words saying so; none when the amount is
 * in whole units, or nothing states otherwise.
 */
function amountScale(
	words: string[],
	parent: unknown,
	currency: string | undefined
): { by: number; as: string } | undefined {
	const last = words.at(-1) ?? '';
	if (MICROS_LAST.has(last)) return { by: 1e6, as: 'micros' };
	// Cents are hundredths by the word itself; "minor" needs the currency's own digits.
	if (CENTS_LAST.has(last)) return { by: 100, as: last };
	if (last === 'minor' && currency)
		return { by: 10 ** minorDigits(currency), as: last };
	if (
		isPlainObject(parent)
		&& typeof parent.object === 'string'
		&& STRIPE_OBJECTS.has(parent.object)
		&& currency
	)
		return {
			by: 10 ** minorDigits(currency),
			as: 'minor units, as Stripe sends them'
		};
	return undefined;
}

/** Currencies the browser can format as such; BTC, ETH and the like it can't, and rounds to cents. */
let currencies: Set<string> | undefined;
function isCurrency(code: string): boolean {
	currencies ??= new Set(
		typeof Intl.supportedValuesOf === 'function'
			? Intl.supportedValuesOf('currency')
			: []
	);
	return currencies.size === 0 || currencies.has(code);
}

/**
 * Digits after the point a number has, to the 15 significant digits a double holds: 0.000135
 * has 6, 1.5e-7 has 8, and a sum's float noise (28424.850000000002) is 28424.85's 2.
 */
function ownDecimals(n: number): number {
	const s = String(Number(Math.abs(n).toPrecision(15)));
	const m = /^\d+(?:\.(\d+))?(?:e-(\d+))?$/.exec(s);
	return m ? Math.min(12, (m[1]?.length ?? 0) + Number(m[2] ?? 0)) : 0;
}

/**
 * Currencies a key may end in: `priceUsd`. Not every ISO code: ALL, TOP, PEN and MAD are words,
 * and `totalAll` isn't in Albanian lek.
 */
const KNOWN_CURRENCIES = new Set(
	'USD EUR GBP CZK CHF JPY CNY PLN HUF SEK NOK DKK ISK CAD AUD NZD INR BRL MXN ARS CLP COP RUB TRY UAH RON BGN ZAR EGP NGN KES ILS AED SAR QAR KRW SGD HKD TWD THB IDR MYR VND PHP'.split(
		' '
	)
);

const MONEY_FIELDS = new Set([
	'amount',
	'value',
	'currencyCode',
	'currency',
	'__typename'
]);

/**
 * An amount with its currency as one object, as GraphQL APIs send money (Shopify's MoneyV2:
 * `{ amount: "24.90", currencyCode: "EUR" }`) and schema.org its MonetaryAmount
 * (`{ value: 19.99, currency: "USD" }`). Nothing else may ride along.
 */
export function moneyOf(
	v: unknown
): { amount: number; currency: string } | undefined {
	if (!isPlainObject(v) || !Object.keys(v).every((k) => MONEY_FIELDS.has(k)))
		return undefined;
	const raw = v.currencyCode ?? v.currency;
	const code = typeof raw === 'string' ? raw.toUpperCase() : undefined;
	if (!code || !CURRENCY_CODE.test(code)) return undefined;
	const amount = v.amount ?? v.value;
	const n =
		typeof amount === 'string' && NUMERIC_STRING.test(amount)
			? Number(amount)
			: amount;
	return isFiniteNumber(n) ? { amount: n, currency: code } : undefined;
}

/** A money object as one amount: €24.90. */
export function formatMoneyObject(
	m: { amount: number; currency: string },
	o: FormatOptions = {}
): string {
	return formatValue('amount', m.amount, { currency: m.currency }, o).text;
}

/** `906569258119962241` at 18 decimals, exactly: 0.906569258119962241. */
function tokenAmountText(
	amount: string,
	decimals: number,
	locale?: string
): string {
	const negative = amount.startsWith('-');
	const value = BigInt(negative ? amount.slice(1) : amount);
	const scale = 10n ** BigInt(decimals);
	const whole = value / scale;
	const rest = value % scale;
	const wholeText = numberFormat(locale, { maximumFractionDigits: 0 }).format(
		negative ? -whole : whole
	);
	if (rest === 0n) return wholeText;
	const fraction = rest.toString().padStart(decimals, '0').replace(/0+$/, '');
	// -0.5: Intl formats -0n as 0, so the sign goes on the text.
	const sign = negative && whole === 0n ? '-' : '';
	return `${sign}${wholeText}.${fraction}`;
}

/** The token a `{ amount, decimals }` object means: a symbol when it names one, `uiAmountString` when Solana sends it. */
function tokenAmount(
	value: Record<string, unknown>,
	o: FormatOptions
): Formatted | undefined {
	const decimals = value.decimals;
	if (
		typeof decimals !== 'number'
		|| !Number.isInteger(decimals)
		|| decimals < 0
		|| decimals > 36
	)
		return undefined;
	const raw = value.amount;
	let scaled: string | undefined;
	if (typeof raw === 'string' && /^-?\d+$/.test(raw.trim()))
		scaled = tokenAmountText(raw.trim(), decimals, o.locale);
	else if (typeof raw === 'number' && Number.isInteger(raw))
		scaled = tokenAmountText(String(raw), decimals, o.locale);
	const human =
		typeof value.uiAmountString === 'string'
		&& NUMERIC_STRING.test(value.uiAmountString.trim())
			? value.uiAmountString.trim()
			: scaled;
	if (human === undefined) return undefined;
	const symbol = ['symbol', 'asset', 'token', 'currency']
		.map((k) => value[k])
		.find(
			(s): s is string =>
				typeof s === 'string' && /^[A-Za-z0-9.$-]{1,12}$/.test(s)
		);
	return {
		kind: 'number',
		text: symbol ? `${human} ${symbol}` : human,
		title: `${String(raw)} × 10^-${decimals}`,
		align: 'right'
	};
}

/** An image carried in the string itself, captioned "PNG · 126 KB" instead of its base64. */
function imageFormatted(s: string, o: FormatOptions): Formatted | undefined {
	const img = imageOf(s);
	if (!img) {
		const damaged = s.length < 64 ? undefined : binaryImageOf(s);
		return damaged && 'damaged' in damaged
			? {
					kind: 'plain',
					text: t('value.damagedImage', { format: damaged.damaged }),
					title: t('value.damagedImageTitle'),
					tone: 'bad'
				}
			: undefined;
	}
	return {
		kind: 'image',
		text: `${img.format} · ${formatBytes(img.bytes, o.locale)}`,
		href: img.src,
		inline: true
	};
}

/**
 * Bytes in decimal units, as their names say: 1,000,000,000 is 1 GB, as macOS and disk makers
 * write it. Scaled by 1024 under these names it read 953.7 MB, 7% short at GB.
 */
export function formatBytes(n: number, locale?: string): string {
	const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
	let i = 0;
	let v = Math.abs(n);
	while (v >= 1000 && i < units.length - 1) {
		v /= 1000;
		i++;
	}
	// Past the largest unit (a sentinel or a corrupted value): bytes in scientific notation, as
	// numbers do, instead of hundreds of digits.
	if (v >= 1000) {
		const sci = numberFormat(locale, {
			notation: 'scientific',
			maximumFractionDigits: 4
		}).format(n);
		return `${sci} B`;
	}
	const s = numberFormat(locale, {
		maximumFractionDigits: i === 0 ? 0 : 1
	}).format(v);
	return `${n < 0 ? '-' : ''}${s} ${units[i]}`;
}

const DURATION_UNITS: [number, string][] = [
	[86_400_000, 'd'],
	[3_600_000, 'h'],
	[60_000, 'min'],
	[1000, 's'],
	[1, 'ms']
];

/**
 * A duration's tooltip: exact in its largest units, then the milliseconds it came as,
 * "1 d 12 h · 129,600,000 ms". The cell's rounded "1.5 d" can hide the hours.
 */
function durationTitle(ms: number, locale?: string): string {
	if (Math.abs(ms) < 1) {
		const us = numberFormat(locale, { maximumFractionDigits: 2 }).format(
			Math.abs(ms) * 1000
		);
		const exact = numberFormat(locale, { maximumFractionDigits: 3 }).format(ms);
		return `${ms < 0 ? '−' : ''}${us} µs · ${exact} ms`;
	}
	let rest = Math.abs(Math.round(ms));
	const parts: string[] = [];
	for (const [size, unit] of DURATION_UNITS) {
		const n = Math.floor(rest / size);
		if (n && parts.length < 3) parts.push(`${n} ${unit}`);
		rest -= n * size;
	}
	const exact = `${ms < 0 ? '−' : ''}${parts.join(' ') || '0 ms'}`;
	return `${exact} · ${numberFormat(locale, {}).format(ms)} ms`;
}

/** `ms` in its largest unit; zero in `unitMs`, the unit the data is written in: "0 h", not "0 µs". */
function formatDuration(ms: number, locale?: string, unitMs = 1): string {
	if (ms === 0)
		return `0 ${DURATION_UNITS.find(([size]) => size <= unitMs)?.[1] ?? 'µs'}`;
	const abs = Math.abs(ms);
	const f = (v: number, d = 1) =>
		numberFormat(locale, { maximumFractionDigits: d }).format(v);
	// Below a millisecond (a nanosecond trace's span), a whole-millisecond reading says 0.
	if (abs < 1) return `${f(ms * 1000, 1)} µs`;
	if (abs < 1000) return `${f(ms, 0)} ms`;
	if (abs < 60_000) return `${f(ms / 1000)} s`;
	if (abs < 3_600_000) return `${f(ms / 60_000)} min`;
	if (abs < 86_400_000) return `${f(ms / 3_600_000)} h`;
	return `${f(ms / 86_400_000)} d`;
}

function formatDate(d: Date, withTime: boolean, o: FormatOptions): string {
	return dateFormat(o.locale, {
		dateStyle: 'medium',
		timeStyle: withTime ? 'short' : undefined,
		timeZone: withTime ? o.timeZone : 'UTC'
	}).format(d);
}

const RELATIVE_STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
	['second', 60],
	['minute', 60],
	['hour', 24],
	['day', 7],
	['week', 4.345],
	['month', 12],
	['year', Infinity]
];

/** "3 days ago", "in 2 hours", "yesterday": the largest unit that keeps the number at least 1. */
export function relativeTime(d: Date, now: number, locale?: string): string {
	const f = relativeFormat(locale);
	let v = (d.getTime() - now) / 1000;
	for (const [unit, size] of RELATIVE_STEPS) {
		// Months and years round toward zero: 3½ years ago is "3 years ago", not "4".
		if (Math.abs(v) < size)
			return f.format(
				unit === 'month' || unit === 'year' ? Math.trunc(v) : Math.round(v),
				unit
			);
		v /= size;
	}
	return f.format(Math.trunc(v), 'year');
}

/**
 * A date in the requested style. `hasTime` says whether the source carried a time of day;
 * the tooltip always holds what the text leaves out (the absolute date, or the raw value).
 * A `naive` date-time, which states no zone, shows its wall clock (read as UTC by isoDate) and
 * never as "3 hours ago": its moment is unknown.
 */
function dateText(
	d: Date,
	hasTime: boolean,
	raw: string,
	o: FormatOptions,
	style: DateFormat | undefined,
	naive = false
): Formatted {
	const s = style ?? (o.dates === 'relative' ? 'relative' : 'auto');
	if (naive) {
		const shown = dateText(
			d,
			hasTime,
			raw,
			{ ...o, timeZone: 'UTC' },
			s === 'relative' ? 'auto' : s
		);
		const unclear = t('value.zoneUnclear');
		return {
			...shown,
			text: s === 'iso' ? shown.text.replace(/Z$/, '') : shown.text,
			title: `${shown.title} · ${unclear}`,
			unclear
		};
	}
	const absolute = formatDate(d, hasTime, o);
	switch (s) {
		case 'relative':
			return {
				kind: 'date',
				text: relativeTime(d, o.now ?? Date.now(), o.locale),
				title: absolute,
				live: true
			};
		case 'iso':
			return {
				kind: 'date',
				text: hasTime ? d.toISOString() : d.toISOString().slice(0, 10),
				title: absolute
			};
		case 'date':
			return {
				kind: 'date',
				// A timestamp's calendar day depends on the zone; a bare date string has none.
				text: dateFormat(o.locale, {
					dateStyle: 'medium',
					timeZone: hasTime ? o.timeZone : 'UTC'
				}).format(d),
				title: raw
			};
		case 'datetime':
			return {
				kind: 'date',
				text: formatDate(d, true, o),
				title: raw
			};
		case 'time':
			return {
				kind: 'date',
				text: dateFormat(o.locale, {
					timeStyle: 'short',
					timeZone: o.timeZone
				}).format(d),
				title: absolute
			};
		default:
			return {
				kind: 'date',
				text: absolute,
				title: raw
			};
	}
}

/** "Mar 2024"; "Week 10, 2024" with its days in the tooltip. */
function periodText(p: Period, raw: string, o: FormatOptions): Formatted {
	if (p.unit === 'month')
		return {
			kind: 'date',
			text: dateFormat(o.locale, {
				month: 'short',
				year: 'numeric',
				timeZone: 'UTC'
			}).format(p.start),
			title: raw
		};
	const days = dateFormat(o.locale, {
		dateStyle: 'medium',
		timeZone: 'UTC'
	}).formatRange(p.start, periodEnd(p));
	return {
		kind: 'date',
		text: t('value.week', { week: String(p.week), year: String(p.year) }),
		title: `${raw} · ${days}`
	};
}

/**
 * Epoch seconds or milliseconds from 1973 to 2096. Below that, seconds and milliseconds overlap,
 * and `20231114`-style dates would read as August 1970.
 */
function epochToDate(n: number): Date | undefined {
	if (n >= 1e8 && n < 4e9) return new Date(n * 1000);
	if (n >= 1e11 && n < 4e12) return new Date(n);
	return undefined;
}

/**
 * An ISO 8601 date or date-time as a Date. A date alone is its start, and a date-time without an
 * offset its wall clock, both in UTC: the same for every reader, and shown in UTC as written.
 */
function isoDate(s: string): Date {
	if (s.length === 10) return new Date(`${s}T00:00:00Z`);
	return new Date(NAIVE_TIME.test(s) ? `${s.replace(' ', 'T')}Z` : s);
}

/** "UTC", "Europe/Prague": a zone the browser knows. */
export function isTimeZone(v: unknown): v is string {
	if (typeof v !== 'string' || !v) return false;
	try {
		new Intl.DateTimeFormat('en', { timeZone: v });
		return true;
	} catch {
		return false;
	}
}

/** The zone's offset from UTC at that moment, in ms: +2 h for Prague in summer. */
function zoneOffset(zone: string, at: number): number {
	const name =
		dateFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' })
			.formatToParts(at)
			.find((p) => p.type === 'timeZoneName')?.value ?? '';
	const m = /([+-])(\d{2}):(\d{2})/.exec(name);
	if (!m) return 0;
	return (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]) * 60_000;
}

/** A wall clock read as UTC (isoDate), moved to the moment it names in `zone`. */
function inZone(wall: Date, zone: string): Date {
	const t = wall.getTime();
	const guess = t - zoneOffset(zone, t);
	// Near a daylight-saving change the offset at the guess is the one that holds.
	return new Date(t - zoneOffset(zone, guess));
}

/** A calendar date's parts as an ISO string, when they name a real day; undefined otherwise. */
function isoOfParts(
	year: string,
	month: string,
	day: string,
	time?: [string, string, string?]
): string | undefined {
	const y = Number(year);
	const m = Number(month);
	const d = Number(day);
	if (y < 1900 || y > 2099 || m < 1 || m > 12 || d < 1 || d > 31)
		return undefined;
	const at = new Date(
		Date.UTC(
			y,
			m - 1,
			d,
			time ? Number(time[0]) : 0,
			time ? Number(time[1]) : 0,
			time?.[2] ? Number(time[2]) : 0
		)
	);
	if (at.getUTCMonth() !== m - 1 || at.getUTCDate() !== d) return undefined;
	const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
	return time
		? `${date}T${time[0].padStart(2, '0')}:${time[1].padStart(2, '0')}${time[2] ? `:${time[2]}` : ''}`
		: date;
}

/** `20240105`, `20240105143000` or `2024年3月5日`, as ISO; undefined unless a real day. */
function isoOfDateLike(s: string, pattern: RegExp): string | undefined {
	const m = pattern.exec(s);
	return m
		? isoOfParts(m[1], m[2], m[3], m[4] ? [m[4], m[5], m[6]] : undefined)
		: undefined;
}

/**
 * A date or date-time string's moment, as its cell shows it, with `naive` for a date-time that
 * states no zone: its wall clock, unless a `sourceZone` hint names the zone it was written in.
 */
function isoDateIn(
	s: string,
	hint?: Hint
): { d: Date; naive: boolean } | undefined {
	const d = isoDate(s);
	if (isNaN(d.getTime())) return undefined;
	if (!NAIVE_TIME.test(s)) return { d, naive: false };
	return hint?.sourceZone
		? { d: inZone(d, hint.sourceZone), naive: false }
		: { d, naive: true };
}

/**
 * The moment an ISO 8601 date or date-time names, in ms, as its cell shows it (isoDate);
 * undefined for anything else, a month or week included.
 */
export function isoMoment(s: string): number | undefined {
	if (!ISO_DATE.test(s)) return undefined;
	const t = isoDate(s).getTime();
	return isNaN(t) ? undefined : t;
}

/**
 * The moment a value names, read as cells read it: an ISO string or epoch seconds/ms.
 * A month or week is its first day.
 */
export function toDate(v: unknown): Date | undefined {
	if (typeof v === 'number') return epochToDate(v);
	if (typeof v !== 'string') return undefined;
	if (!ISO_DATE.test(v)) return parsePeriod(v)?.start;
	const d = isoDate(v);
	return isNaN(d.getTime()) ? undefined : d;
}

/** Longer than this, or on more lines, text doesn't fit a table's column. */
const LONG_TEXT = 280;
const LONG_LINES = 4;

/**
 * A value too big for a table's column (an ARIA snapshot, code, paragraphs): a table shows a
 * glimpse in the cell and all of it in the row below.
 */
export const opensBelow = (f: Formatted) =>
	f.kind === 'aria'
	|| valueKinds().some((k) => k.opensBelow && k.kind === f.kind)
	|| f.kind === 'code'
	|| ((f.kind === 'text' || f.kind === 'multiline' || f.kind === 'markdown')
		&& (f.text.length > LONG_TEXT
			|| f.text.split('\n', LONG_LINES + 1).length > LONG_LINES));

/** The token a `linkTemplate` hint replaces with the value. */
const LINK_VALUE = '{value}';
/** A template's own scheme, before the value goes in, so a value can't choose one. */
const LINK_SCHEME = /^https?:\/\//i;

/**
 * Whether a template can make a link of a value: it starts with http(s), names `{value}`, and
 * parses. Hints reach the viewer from hosts that skip parseHints, so formatValue asks too.
 */
export function isLinkTemplate(template: unknown): template is string {
	if (
		typeof template !== 'string'
		|| !LINK_SCHEME.test(template)
		|| !template.includes(LINK_VALUE)
	)
		return false;
	try {
		new URL(template.replaceAll(LINK_VALUE, 'x'));
		return true;
	} catch {
		return false;
	}
}

/**
 * The link a `linkTemplate` hint makes of a value: `{value}` is the value as written, encoded, so
 * it stays one path segment. Undefined for an empty value, a number that isn't finite, a structure
 * or a template that isn't one.
 */
function linkFor(
	template: string,
	value: unknown
): { href: string; title: string } | undefined {
	const simple =
		typeof value === 'string'
		|| typeof value === 'bigint'
		|| (typeof value === 'number' && Number.isFinite(value));
	if (!simple || !isLinkTemplate(template)) return undefined;
	const raw = String(value);
	if (!raw) return undefined;
	const u = new URL(template.replaceAll(LINK_VALUE, encodeURIComponent(raw)));
	if (u.protocol !== 'http:' && u.protocol !== 'https:') return undefined;
	return {
		href: u.href,
		title: t('value.openLink', { host: u.host })
	};
}

/**
 * Classifies and formats a primitive value. The key name and sibling fields drive the guess;
 * an explicit hint overrides it.
 */
export function formatValue(
	key: string | undefined,
	value: unknown,
	parent?: unknown,
	o: FormatOptions = {},
	hint?: Hint
): Formatted {
	// A list projection's sum formats like its field: `lineItems[].total:sum` reads as a total.
	const words = key ? keyWords(key.replace(/:(sum|count)$/, '')) : [];
	// A price or amount keeps the data's digits; a change is signed and coloured; -0 is 0.
	const zeroed = value === 0 ? 0 : value;
	const digits = digitsFor(hint, words, parent, zeroed);
	const shown = digits === undefined ? hint : { ...hint, decimals: digits };
	// A column written in thousands or 万元: scale it before it is read as a number.
	const multiplier = shown?.multiplier;
	const scaled =
		typeof zeroed === 'number'
		&& Number.isFinite(zeroed)
		&& multiplier !== undefined
		&& Number.isFinite(multiplier)
		&& multiplier !== 1
			? zeroed * multiplier
			: zeroed;
	// Nothing to format: an empty string reads `""` whatever its hint (an OpenAPI description's markdown).
	const f =
		(shown?.format && scaled !== null && scaled !== undefined && scaled !== ''
			? formatAs(shown.format, scaled, words, parent, o, shown)
			: undefined) ?? guess(words, scaled, parent, o, shown);
	const raw =
		typeof zeroed === 'string'
		|| typeof zeroed === 'number'
		|| typeof zeroed === 'boolean'
			? String(zeroed)
			: undefined;
	const named = raw !== undefined ? hint?.values?.[raw] : undefined;
	const tone =
		(raw !== undefined && hint?.tones?.[raw]) || hint?.tones?.[f.text];
	let text = named ?? f.text;
	// A change says which way it went; a price level never does.
	const numeric = numericOf(zeroed);
	const change =
		named === undefined
		&& numeric !== undefined
		&& words.some((w) => CHANGE_WORDS.has(w));
	if (change && numeric > 0 && !/^[+-]/.test(text)) text = `+${text}`;
	let direction: Tone | undefined;
	if (change) {
		if (numeric > 0) direction = 'good';
		else if (numeric < 0) direction = 'bad';
	}
	// A "linkTemplate" hint makes the cell a link wherever the value is simple enough. An image's
	// href is its source, so a link would replace the picture.
	const link =
		hint?.linkTemplate && f.kind !== 'image'
			? linkFor(hint.linkTemplate, zeroed)
			: undefined;
	// A tooltip repeating what the cell already shows is noise; a named value shows the raw one.
	let title = named !== undefined ? f.text : f.title;
	if (named === undefined && f.title === f.text) title = undefined;
	// A scaled cell says what the data holds and the scale it was read at.
	if (scaled !== zeroed) title = `${raw} × ${multiplier}`;
	// A link's tooltip says where it goes, instead.
	let tooltip = link ? link.title : title;
	if (!link && title === text) tooltip = undefined;
	return {
		...f,
		text,
		title: tooltip,
		href: link?.href ?? f.href,
		tone:
			tone && (f.kind === 'chip' || f.kind === 'bool')
				? tone
				: (direction ?? f.tone)
	};
}

/**
 * Words before an ISO 3166 country code. A bare `region` isn't one: it is a market (NA, LATAM),
 * a game server, a cloud region or a state (`addressRegion: "CA"` is California, not Canada);
 * `regionCode` is a country, as YouTube and Google use it.
 */
const COUNTRY_WORDS = new Set(['country', 'nationality', 'citizenship']);
const LANGUAGE_WORDS = new Set(['lang', 'language', 'locale']);

const namesCountry = (words: string[]) =>
	words.some((w) => COUNTRY_WORDS.has(w))
	|| (words.at(-1) === 'code' && words.at(-2) === 'region');

/** "Czechia" for `country: "CZ"`, "French" for `lang: "fr"`: the name behind a code. */
function codeName(
	words: string[],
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

/**
 * "GMT+02:00 · 3:05 PM there now" for `timeZone: "Europe/Prague"`: the zone's offset and
 * local time, which its name doesn't say. Undefined when the browser doesn't know the zone.
 */
function zoneNow(
	words: string[],
	s: string,
	o: FormatOptions
): string | undefined {
	const last = words.at(-1);
	if (last !== 'zone' && last !== 'timezone' && last !== 'tz') return undefined;
	try {
		const at = o.now ?? Date.now();
		const offset = dateFormat(o.locale, {
			timeZone: s,
			timeZoneName: 'longOffset'
		})
			.formatToParts(at)
			.find((p) => p.type === 'timeZoneName')?.value;
		const time = dateFormat(o.locale, {
			timeZone: s,
			timeStyle: 'short'
		}).format(at);
		return t('value.zoneNow', { offset: offset ?? '', time });
	} catch {
		return undefined;
	}
}

/** "French (fr)" for a locale code, in the UI locale; the bare code when it isn't a language. */
export function languageLabel(code: string, locale?: string): string {
	const name = displayName(locale, 'language', code);
	return name ? `${name} (${code})` : code;
}

/**
 * The raw key, as a tooltip for its label, only when the label hides it: "Qty" for `items`
 * shows `items`; "Order number" for `orderNumber` shows nothing.
 */
export function keyTooltip(key: string, label: string): string | undefined {
	// Internal columns (row keys, counts…) have no key worth showing.
	if (isInternalKey(key)) return undefined;
	const squash = (s: string) => s.toLowerCase().replace(/[\s_\-.]/g, '');
	return squash(key) === squash(label) ? undefined : key;
}

function toNumber(value: unknown): number | undefined {
	if (typeof value === 'number') return value;
	if (typeof value === 'bigint') return Number(value);
	if (typeof value === 'string' && NUMERIC_STRING.test(value.trim()))
		return Number(value);
	return undefined;
}

const boolText = (b: boolean): Formatted => ({
	kind: 'bool',
	text: b ? t('value.yes') : t('value.no'),
	bool: b,
	tone: b ? 'good' : 'neutral'
});

/** A number shown as written, its column marked with why. */
const asWritten = (
	n: number,
	unclear: string,
	o: FormatOptions
): Formatted => ({
	kind: 'number',
	text: numberFormat(o.locale, {}).format(n),
	title: unclear,
	unclear,
	align: 'right'
});

const percentText = (
	n: number,
	scale: PercentScale,
	raw: string,
	o: FormatOptions,
	digits: Intl.NumberFormatOptions = { maximumFractionDigits: 2 }
): Formatted => ({
	kind: 'percent',
	text: numberFormat(o.locale, { style: 'percent', ...digits }).format(
		scale === 'fraction' ? n : n / 100
	),
	title: raw,
	align: 'right',
	scale
});

/** `30 bp`, with the percent it means on hover when the key or hint says basis points. */
function basisPointText(
	n: number,
	raw: string,
	o: FormatOptions,
	hint: Hint | undefined,
	convert: boolean
): Formatted {
	return {
		kind: 'number',
		text: `${numberFormat(o.locale, decimalsOf(hint, 6)).format(n)} bp`,
		title: convert
			? percentText(n / 100, 'percent', raw, o, {
					minimumFractionDigits: 2,
					maximumFractionDigits: 4
				}).text
			: raw,
		align: 'right'
	};
}

/**
 * The scale a percentage's number is on: the hint's, a stated range's, or 0-100 above 1. At 1 or
 * below it may be either, 0.5 being half or half a percent: undefined.
 */
function percentScale(n: number, hint?: Hint): PercentScale | undefined {
	const stated = hint?.sourceUnit;
	if (stated === 'fraction' || stated === 'percent') return stated;
	const top = hint?.range?.[1];
	if (top !== undefined) return top <= 1 ? 'fraction' : 'percent';
	return Math.abs(n) > 1 ? 'percent' : undefined;
}

/** A percentage on its scale; one whose scale its value can't tell shows as written, marked. */
function percentOf(
	n: number,
	raw: string,
	o: FormatOptions,
	hint?: Hint,
	digits?: Intl.NumberFormatOptions
): Formatted {
	const scale = percentScale(n, hint);
	if (scale) return percentText(n, scale, raw, o, digits);
	if (n === 0)
		return { ...percentText(0, 'fraction', raw, o, digits), scale: undefined };
	return asWritten(n, t('value.percentScaleUnclear'), o);
}

const bytesText = (n: number, raw: string, o: FormatOptions): Formatted => ({
	kind: 'bytes',
	text: formatBytes(n, o.locale),
	title: raw,
	align: 'right'
});

/**
 * A number computed from a column (its total, an average, a chart's tick), in the kind and scale
 * the column's values settled on: `sample`, one of them in its row. Guessed afresh from its own
 * size it crossed the cutoffs a guess goes by: sizes of 500 and 700 totalled "1.2 KB", percents
 * of 0.5 and 0.7 "1.2%", ten gene positions a date in 1976.
 */
export function formatDerived(
	key: string,
	n: number,
	sample: { value: unknown; parent: unknown } | undefined,
	parent: unknown,
	o: FormatOptions = {},
	hint?: Hint
): Formatted {
	const raw = String(n);
	const words = keyWords(key.replace(/:(sum|count)$/, ''));
	const settled =
		sample && typeof sample.value === 'number'
			? formatValue(key, sample.value, sample.parent, o, hint)
			: undefined;
	// The total and the ticks keep the column's digits, not their own size's.
	const digits = sample
		? digitsFor(hint, words, sample.parent, sample.value)
		: undefined;
	const decimals = hint?.decimals ?? digits;
	switch (settled?.kind) {
		case 'number':
			return {
				kind: 'number',
				text:
					decimals === undefined
						? numberFormat(o.locale, {}).format(n)
						: numberFormat(
								o.locale,
								decimalsOf({ ...hint, decimals }, 6)
							).format(n),
				title: settled.unclear,
				unclear: settled.unclear,
				align: 'right'
			};
		case 'bytes':
			return bytesText(n, raw, o);
		case 'percent':
			return settled.scale
				? percentText(n, settled.scale, raw, o)
				: formatValue(key, n, parent, o, hint);
		default:
			// A total of a money column stays money when the rows share no currency to name:
			// formatMoney takes the column's kind, which the marker already told the reader.
			return settled?.kind === 'money'
				? formatMoney(
						n,
						keyWords(key.replace(/:(sum|count)$/, '')),
						parent,
						o,
						raw,
						hint,
						true
					)
				: formatValue(key, n, parent, o, hint);
	}
}

/** `2:15` under a duration: 2 hours 15 or 2 minutes 15, which the data doesn't say. */
function clockAsWritten(s: string): Formatted {
	const unclear = t('value.clockUnclear');
	return {
		kind: 'plain',
		text: s,
		title: unclear,
		unclear,
		align: 'right'
	};
}

/** A duration written as text; years and months stay as written, having no fixed length. */
function textDuration(
	span: TextDuration,
	raw: string,
	o: FormatOptions
): Formatted {
	return span.calendar
		? {
				kind: 'duration',
				text: span.calendar,
				title: raw,
				align: 'right'
			}
		: {
				kind: 'duration',
				text: formatDuration(span.ms, o.locale),
				title: `${raw} · ${durationTitle(span.ms, o.locale)}`,
				align: 'right'
			};
}

/** `ann@example.com` or `mailto:ann@example.com`, shown as the address. */
function emailText(s: string): Formatted {
	const address = s.replace(/^mailto:/i, '');
	return {
		kind: 'email',
		text: address,
		href: `mailto:${address}`
	};
}

/** A length of time in milliseconds, formatted: for a plugin that knows its data's unit. */
export const durationText = (
	ms: number,
	o: FormatOptions,
	unitMs?: number
): Formatted => ({
	kind: 'duration',
	text: formatDuration(ms, o.locale, unitMs),
	title: durationTitle(ms, o.locale),
	align: 'right'
});

/** Code in a string, in a language it knows, as a block with "CSS · 6 KB" to label it. */
function codeIn(s: string, o: FormatOptions): Formatted | undefined {
	const lang = detectCode(s);
	if (!lang) return undefined;
	return {
		kind: 'code',
		text: s,
		code: {
			lang,
			// Characters, not bytes: code is nearly all ASCII, and counting is free.
			caption: `${CODE_NAMES[lang]} · ${formatBytes(s.length, o.locale)}`
		}
	};
}

/** With the micro sign (U+00B5) and the Greek mu (U+03BC) it is often typed as. */
const EPOCH_MICROS_LAST = new Set([
	'micro',
	'micros',
	'microseconds',
	'usec',
	'µs',
	'μs'
]);
const EPOCH_NANOS_LAST = new Set(['nano', 'nanos', 'nanoseconds', 'nsec']);
/** Before `us` or `ns`, the word that makes them a unit: `time_us`, not `releaseUS` (the market). */
const EPOCH_UNIT_AFTER = new Set([
	'time',
	'ts',
	'timestamp',
	'epoch',
	'start',
	'end',
	'at'
]);

/** Per millisecond: 1000 for a key in microseconds, a million in nanoseconds. */
function epochScale(words: string[]): number | undefined {
	const last = words.at(-1) ?? '';
	const unit = EPOCH_UNIT_AFTER.has(words.at(-2) ?? '');
	if (EPOCH_MICROS_LAST.has(last) || (last === 'us' && unit)) return 1e3;
	if (EPOCH_NANOS_LAST.has(last) || (last === 'ns' && unit)) return 1e6;
	return undefined;
}

/**
 * The moment a number under a date hint names: in the unit sourceUnit or the key states
 * (`startMicros`, `time_ns`), else seconds or milliseconds in the epoch window. Undefined
 * otherwise: `20231114` isn't 1970, nor a microsecond epoch the year 55,800.
 */
function hintedEpoch(n: number, words: string[], hint: Hint): Date | undefined {
	if (isDurationUnit(hint.sourceUnit))
		return new Date(n * UNIT_MS[hint.sourceUnit]);
	const scale = epochScale(words);
	return scale ? new Date(n / scale) : epochToDate(n);
}

/** Formats as the hinted kind, or returns undefined when the value can't be shown that way. */
function formatAs(
	kind: FormatKind,
	value: unknown,
	words: string[],
	parent: unknown,
	o: FormatOptions,
	hint: Hint
): Formatted | undefined {
	const raw = String(value);
	const n = toNumber(value);
	const num = (f: () => Formatted) =>
		n === undefined || !Number.isFinite(n) ? undefined : f();
	switch (kind) {
		case 'markdown':
			return typeof value === 'string'
				? { kind: 'markdown', text: value }
				: undefined;
		case 'text':
			return { kind: 'text', text: raw };
		case 'plain':
			return { kind: 'plain', text: raw };
		case 'code':
			// A language it knows (CSS, SQL…) as a block; anything else, a shell command or an
			// expression, as it is in the code font.
			return (
				(typeof value === 'string' && codeIn(value, o)) || {
					kind: 'code',
					text: raw
				}
			);
		case 'number':
			return num(() => ({
				kind: 'number',
				text: formatNumber(n!, o, hint),
				title: raw,
				align: 'right'
			}));
		case 'money':
			return num(() => formatMoney(n!, words, parent, o, raw, hint, true));
		case 'percent':
			return num(() => percentOf(n!, raw, o, hint, decimalsOf(hint, 2)));
		case 'bytes':
			return num(() => bytesText(n!, raw, o));
		case 'duration': {
			const span =
				n === undefined && typeof value === 'string'
					? parseDuration(value, true, { twoPart: hint.sourceClock })
					: undefined;
			if (!span && typeof value === 'string' && isTwoPartClock(value))
				return clockAsWritten(value);
			if (span) return textDuration(span, raw, o);
			// The hint says duration, not in what: as written until sourceUnit says.
			return num(() =>
				isDurationUnit(hint.sourceUnit)
					? durationText(
							n! * UNIT_MS[hint.sourceUnit],
							o,
							UNIT_MS[hint.sourceUnit]
						)
					: asWritten(n!, t('value.durationUnitUnclear'), o)
			);
		}
		case 'date': {
			if (typeof value === 'string' && ISO_DATE.test(value)) {
				const iso = isoDateIn(value, hint);
				return (
					iso
					&& dateText(
						iso.d,
						value.length > 10,
						raw,
						o,
						hint.dateFormat,
						iso.naive
					)
				);
			}
			// "05/03/2024" is May 3 to Date and March 5 in the UK: not read.
			if (n === undefined || !Number.isFinite(n)) return undefined;
			const d = hintedEpoch(n, words, hint);
			return d
				? dateText(d, true, raw, o, hint.dateFormat)
				: asWritten(n, t('value.dateUnitUnclear'), o);
		}
		case 'chip':
			return {
				kind: 'chip',
				text: raw,
				tone: toneOf(raw)
			};
		case 'bool': {
			return boolText(
				!['false', '0', 'no', 'off', ''].includes(raw.trim().toLowerCase())
			);
		}
		case 'url':
		case 'image':
			if (kind === 'image' && typeof value === 'string') {
				const inline = imageFormatted(value, o);
				if (inline) return inline;
			}
			return typeof value === 'string' && HTTP_URL.test(value)
				? {
						kind,
						text: kind === 'url' ? shortUrl(value) : value,
						title: value,
						href: value
					}
				: undefined;
		case 'email':
			return emailText(raw);
		case 'color':
			return { kind: 'color', text: raw };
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
				?.hinted?.(value, {
					words,
					parent,
					o,
					hint
				});
	}
}

/** Grouped decimals, or scientific notation where fixed digits would show 0 or hundreds of digits. */
function formatNumber(
	n: number,
	o: FormatOptions,
	hint: Hint | undefined
): string {
	const abs = Math.abs(n);
	if (hint?.decimals === undefined && (abs >= 1e21 || (abs > 0 && abs < 1e-6)))
		return numberFormat(o.locale, {
			notation: 'scientific',
			maximumFractionDigits: 4
		}).format(n);
	return numberFormat(o.locale, decimalsOf(hint, 6)).format(n);
}

/** The most fraction digits Intl.NumberFormat takes; more throws a RangeError. */
export const MAX_DECIMALS = 100;

function decimalsOf(
	hint: Hint | undefined,
	max: number
): Intl.NumberFormatOptions {
	if (hint?.decimals === undefined) return { maximumFractionDigits: max };
	// Hosts and sidecars hand hints over without parseHints: held to the range here too.
	const d = Math.min(Math.max(Math.trunc(hint.decimals) || 0, 0), MAX_DECIMALS);
	return { minimumFractionDigits: d, maximumFractionDigits: d };
}

function guess(
	words: string[],
	value: unknown,
	parent: unknown,
	o: FormatOptions,
	hint: Hint | undefined
): Formatted {
	const last = words.at(-1) ?? '';
	const any = (set: Set<string>) => words.some((w) => set.has(w));

	// Shown as written, like "" for an empty string; a missing value (undefined) is a dash.
	if (value === null) return { kind: 'null', text: 'null' };
	if (value === undefined) return { kind: 'null', text: '—' };

	if (typeof value === 'boolean') return boolText(value);

	if (typeof value === 'number' || typeof value === 'bigint') {
		const n = Number(value);
		const raw = String(value);
		if (!Number.isFinite(n))
			return {
				kind: 'number',
				text: raw,
				align: 'right'
			};
		if (PLAIN_LAST.has(last))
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
		if (typeof value === 'bigint')
			return {
				kind: 'number',
				text: numberFormat(o.locale, {}).format(value),
				title: raw,
				align: 'right'
			};
		// Counts first: `rowsUpdated: 150000000` is rows, though it falls in the epoch window.
		if (COUNT_LAST.has(last)) {
			return {
				kind: 'number',
				text: numberFormat(
					o.locale,
					hint?.decimals === undefined ? {} : decimalsOf(hint, 6)
				).format(n),
				align: 'right'
			};
		}
		// A leverage is a multiplier: 4×, 10×.
		if (words.includes('leverage')) {
			return {
				kind: 'number',
				text: `${numberFormat(o.locale, decimalsOf(hint, 2)).format(n)}×`,
				title: raw,
				align: 'right'
			};
		}
		// A volume or a market cap is scanned, not read: 41.7K, 2.70B, 1.31T.
		if (isCompactKey(words) && !unitOf(words)) {
			return {
				kind: 'number',
				text: compactText(n, o),
				title: raw,
				align: 'right'
			};
		}
		if (namesMoment(words) && !any(SPAN_ANY)) {
			// A calendar date as digits, before the epoch window can read it as seconds.
			const digits = isoOfDateLike(raw, DIGIT_DATE);
			if (digits) {
				const at = isoDateIn(digits, hint);
				if (at)
					return dateText(
						at.d,
						digits.includes('T'),
						raw,
						o,
						hint?.dateFormat,
						at.naive
					);
			}
			const scale = epochScale(words);
			const d = epochToDate(scale ? n / scale : n);
			if (d) return dateText(d, true, raw, o, hint?.dateFormat);
		}
		// A bitrate in the unit its key or hint states; a bare `bitrate` may be bps or kbps.
		const bitUnit = isBitrateUnit(hint?.sourceUnit)
			? hint.sourceUnit
			: statedBitrate(words);
		if (bitUnit)
			return {
				kind: 'number',
				text: formatBitrate(n * BIT_SCALE[bitUnit], o.locale),
				title: raw,
				align: 'right'
			};
		if (last === 'bitrate' || (last === 'rate' && any(BIT_ANY))) {
			return asWritten(n, t('value.bitrateUnitUnclear'), o);
		}
		if (isBasisPoint(words, hint))
			return basisPointText(n, raw, o, hint, convertsBasisPoints(words, hint));
		if (any(PERCENT_ANY)) return percentOf(n, raw, o, hint);
		const claimed = claim('number', n, {
			words,
			parent,
			o,
			hint
		});
		if (claimed) return claimed;
		if (
			(FRACTION_LAST.has(last) || (last === 'rate' && any(RATE_OF)))
			&& Math.abs(n) <= 1
		)
			return percentText(n, 'fraction', raw, o);
		if (
			BYTES_LAST.has(last)
			|| (words.length === 2 && words[0] === 'content' && last === 'length')
			|| (last === 'size' && words.length > 1 && STORED_ANY.has(words[0]))
		)
			return bytesText(n, raw, o);
		if (isDurationUnit(hint?.sourceUnit))
			return durationText(
				n * UNIT_MS[hint.sourceUnit],
				o,
				UNIT_MS[hint.sourceUnit]
			);
		const unitMs = statedUnitMs(words);
		if (unitMs !== undefined) return durationText(n * unitMs, o, unitMs);
		if (UNITLESS_DURATION.has(last)) {
			return asWritten(n, t('value.durationUnitUnclear'), o);
		}
		if ((any(MONEY_ANY) && !namesRate(last)) || hint?.currency)
			return formatMoney(n, words, parent, o, raw, hint);
		const unit = any(SPAN_ANY) ? undefined : unitOf(words);
		if (unit)
			return {
				kind: 'number',
				text:
					'intl' in unit
						? numberFormat(o.locale, {
								style: 'unit',
								unit: unit.intl,
								...decimalsOf(hint, 2)
							}).format(n)
						: `${formatNumber(n, o, hint)} ${unit.label}`,
				title: raw,
				align: 'right'
			};
		return {
			kind: 'number',
			text: formatNumber(n, o, hint),
			title: raw,
			align: 'right'
		};
	}

	if (typeof value === 'string') {
		const s = value;
		if (s === '') return { kind: 'null', text: '""' };
		// Named so (`markdown_description`, `bodyMarkdown`): the name is the only sign trusted, not the text.
		if (words.includes('markdown')) return { kind: 'markdown', text: s };
		const inline = imageFormatted(s, o);
		if (inline) return inline;
		const claimed = claim('string', s, {
			words,
			parent,
			o,
			hint
		});
		if (claimed) return claimed;
		// Binance writes prices, volumes, leverages and changes as numeric strings.
		if (NUMERIC_STRING.test(s)) {
			const n = Number(s);
			if (isBasisPoint(words, hint))
				return basisPointText(n, s, o, hint, convertsBasisPoints(words, hint));
			if (any(PERCENT_ANY)) return percentOf(n, s, o, hint);
			if (words.includes('leverage'))
				return {
					kind: 'number',
					text: `${numberFormat(o.locale, decimalsOf(hint, 2)).format(n)}×`,
					title: s,
					align: 'right'
				};
			if (isCompactKey(words) && !unitOf(words))
				return {
					kind: 'number',
					text: compactText(n, o),
					title: s,
					align: 'right'
				};
			if (COUNT_LAST.has(last))
				return {
					kind: 'number',
					text: formatNumber(n, o, { decimals: ownDecimals(n) }),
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
		const percent = PERCENT_STRING.exec(s);
		if (percent) return percentText(Number(percent[1]), 'percent', s, o);
		const period = parsePeriod(s);
		if (period) return periodText(period, s, o);
		// The date Chinese documents write, with or without its time.
		const chinese = isoOfDateLike(s, CHINESE_DATE);
		if (chinese) {
			const at = isoDateIn(chinese, hint);
			if (at)
				return dateText(
					at.d,
					chinese.includes('T'),
					s,
					o,
					hint?.dateFormat,
					at.naive
				);
		}
		const iso = ISO_DATE.test(s) ? isoDateIn(s, hint) : undefined;
		if (iso)
			return dateText(iso.d, s.length > 10, s, o, hint?.dateFormat, iso.naive);
		// A moment as digits, as protobuf JSON writes its int64 fields (OpenTelemetry's
		// startTimeUnixNano, a gRPC gateway's timestamp).
		if (
			s.length <= 21
			&& NUMERIC_STRING.test(s)
			&& namesMoment(words)
			&& !any(SPAN_ANY)
		) {
			// A calendar date as digits, before the epoch window can read it as seconds.
			const digits = isoOfDateLike(s, DIGIT_DATE);
			if (digits) {
				const at = isoDateIn(digits, hint);
				if (at)
					return dateText(
						at.d,
						digits.includes('T'),
						s,
						o,
						hint?.dateFormat,
						at.naive
					);
			}
			const scale = epochScale(words);
			const d = epochToDate(scale ? Number(s) / scale : Number(s));
			if (d) return dateText(d, true, s, o, hint?.dateFormat);
		}
		// A duration as digits, in the unit its key states: durationNanos, elapsedMicros.
		const statedMs = statedUnitMs(words);
		if (statedMs !== undefined && NUMERIC_STRING.test(s))
			return durationText(Number(s) * statedMs, o, statedMs);
		const keyed = any(DURATION_TEXT_ANY);
		const span = parseDuration(s, keyed, {
			go: any(GO_TEXT_ANY),
			twoPart: hint?.sourceClock
		});
		if (span) return textDuration(span, s, o);
		if (keyed && isTwoPartClock(s)) return clockAsWritten(s);
		if (HTTP_URL.test(s)) {
			const image = IMAGE_EXT.test(s) || any(IMAGE_KEY);
			return {
				kind: image ? 'image' : 'url',
				text: shortUrl(s),
				title: s,
				href: s
			};
		}
		const local = localPath(s);
		const stated = asFile(s) ? statedType(parent) : undefined;
		// A stated type wins over the name: a misnamed holiday.mp3 that its document says is a JPEG.
		if (local && (stated ? stated.startsWith('image/') : IMAGE_EXT.test(local)))
			return {
				kind: 'image',
				text: local,
				title: local,
				local
			};
		if (EMAIL_RE.test(s)) return emailText(s);
		const site = siteLink(words, s);
		if (site)
			return {
				kind: 'url',
				text: s,
				title: site,
				href: site
			};
		if (COLOR_RE.test(s) && (!DIGITS_HEX.test(s) || any(COLOR_WORDS)))
			return { kind: 'color', text: s };
		if (!PLAIN_LAST.has(last) && GROUPED_NUMBER.test(s)) {
			const [n] = localNumbers([s]) ?? [];
			if (n !== undefined) {
				if ((any(MONEY_ANY) && !namesRate(last)) || hint?.currency)
					return formatMoney(n, words, parent, o, s, hint);
				return {
					kind: 'number',
					text: formatNumber(n, o, hint),
					title: s,
					align: 'right'
				};
			}
		}
		if (
			(any(MONEY_ANY) || any(PRICE_WORDS))
			&& !namesRate(last)
			&& !PLAIN_LAST.has(last)
			&& NUMERIC_STRING.test(s)
		)
			return formatMoney(Number(s), words, parent, o, s, hint);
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
	}
	// An object or list as text, for a chart label or a copied column: what a table cell shows.
	return { kind: 'text', text: summarize(value, hint?.title, o.locale) };
}

/**
 * An amount as money, when a currency is stated for it (a hint, the key's suffix, a sibling field,
 * a money object) or `stated` says the reader asked for money. Nothing stating one, it is a number:
 * a paginator's `total: 194` is not $194.00, and a stated scale (`price_cents`) still applies.
 */
function formatMoney(
	n: number,
	words: string[],
	parent: unknown,
	o: FormatOptions,
	raw: string,
	hint?: Hint,
	stated = false
): Formatted {
	const currency = hint?.currency?.toUpperCase() ?? currencyFor(words, parent);
	const scale = amountScale(words, parent, currency);
	if (scale) {
		n /= scale.by;
		raw = `${raw} (${scale.as})`;
	}
	if (!currency && !stated)
		return {
			kind: 'number',
			text: formatNumber(n, o, hint),
			title: raw,
			align: 'right'
		};
	// Hinted decimals win; else the currency's own, or cents, but never fewer than the amount has:
	// an LLM call's $0.000135 isn't $0.00.
	const usual = currency && isCurrency(currency) ? minorDigits(currency) : 2;
	let digits: Intl.NumberFormatOptions = {
		minimumFractionDigits: Math.min(usual, 2),
		maximumFractionDigits: Math.max(usual, ownDecimals(n))
	};
	if (hint?.decimals !== undefined) digits = decimalsOf(hint, 2);
	let text: string;
	try {
		if (currency && isCurrency(currency))
			text = numberFormat(o.locale, {
				style: 'currency',
				currency,
				...digits,
				minimumFractionDigits: hint?.decimals ?? usual
			}).format(n);
		// A code the browser has no currency for (BTC): the amount as precise as it is, the code after it.
		else if (currency && /^[A-Z]{3,5}$/.test(currency))
			text = `${numberFormat(o.locale, { maximumFractionDigits: ownDecimals(n) }).format(n)} ${currency}`;
		else text = numberFormat(o.locale, digits).format(n);
	} catch {
		// An invalid currency code from a hint throws; show the number rather than nothing.
		text = numberFormat(
			o.locale,
			decimalsOf({ decimals: hint?.decimals ?? 2 }, 2)
		).format(n);
	}
	return {
		kind: 'money',
		text,
		title: raw,
		align: 'right',
		tone: n < 0 ? 'bad' : undefined
	};
}

/** The address without its scheme and query; the fragment stays, as it can be all that tells two apart (JSON-LD's `/#organization` and `/#website`). */
function shortUrl(s: string): string {
	try {
		const u = new URL(s);
		const path = u.pathname === '/' && !u.hash ? '' : u.pathname;
		const out = u.host + path + (u.search ? '?…' : '') + u.hash;
		return out.length > 60 ? `${out.slice(0, 57)}…` : out;
	} catch {
		return s;
	}
}

/** The first installed plugin's reading of the value, in the order they were installed. */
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
